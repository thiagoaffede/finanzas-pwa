import { randomBytes, timingSafeEqual } from "node:crypto";
import { and, desc, eq } from "drizzle-orm";
import * as s from "@/lib/db/schema";
import type { Db } from "@/lib/data/db-type";
import { createBill, createDocument, listBills, updateBill, updateDocument } from "@/lib/data/repository";
import { parsePhoneBill, phoneDigits, type PhoneBill } from "@/lib/parsers/phone-bill";

/**
 * Facturas que llegan por mail: un script en el Gmail de la persona manda los PDF a
 * /api/inbound/bill. Quedan como originales "por revisar" y recién son vencimiento al confirmar.
 */
const KEY = "bill_mail";
const METHOD = "mail";

export interface BillMailConfig {
  line: string;
  token: string;
  lastSeenAt?: string;
}

export async function getBillMailConfig(db: Db): Promise<BillMailConfig | null> {
  const [row] = await db.select().from(s.integrations).where(eq(s.integrations.key, KEY));
  return (row?.value as BillMailConfig | undefined) ?? null;
}

async function saveConfig(db: Db, value: BillMailConfig) {
  await db
    .insert(s.integrations)
    .values({ key: KEY, value })
    .onConflictDoUpdate({ target: s.integrations.key, set: { value, updatedAt: new Date() } });
}

/** Guarda la línea; la clave del script se crea una sola vez. */
export async function setupBillMail(db: Db, line: string): Promise<BillMailConfig> {
  const prev = await getBillMailConfig(db);
  const config = { ...prev, line: phoneDigits(line), token: prev?.token ?? randomBytes(24).toString("hex") };
  await saveConfig(db, config);
  return config;
}

export function tokenMatches(config: BillMailConfig | null, authorization: string | null): boolean {
  if (!config) return false;
  const got = Buffer.from(authorization ?? "");
  const want = Buffer.from(`Bearer ${config.token}`);
  return got.length === want.length && timingSafeEqual(got, want);
}

async function mailDocuments(db: Db) {
  return db
    .select({ id: s.documents.id, status: s.documents.status, data: s.documents.extractedJson })
    .from(s.documents)
    .where(and(eq(s.documents.method, METHOD), eq(s.documents.kind, "bill")))
    .orderBy(desc(s.documents.createdAt));
}

export type Received = { status: "new"; bill: PhoneBill } | { status: "duplicate" } | { status: "ignored" };

export async function receiveBillPdf(db: Db, config: BillMailConfig, file: { name: string; data: Uint8Array; text: string }): Promise<Received> {
  await saveConfig(db, { ...config, lastSeenAt: new Date().toISOString() });
  const bill = parsePhoneBill(file.text, config.line);
  if (!bill) return { status: "ignored" };
  // Incluye las descartadas: no vuelven a aparecer.
  const known = await mailDocuments(db);
  if (known.some((d) => (d.data as PhoneBill | null)?.invoiceNumber === bill.invoiceNumber)) return { status: "duplicate" };
  const id = await createDocument(db, { kind: "bill", mimeType: "application/pdf", fileName: file.name, data: file.data });
  await updateDocument(db, id, { status: "parsed", method: METHOD, extractedJson: bill });
  return { status: "new", bill };
}

/** El vencimiento de Personal que ya esté cargado para ese mes (a mano o como gasto fijo). */
async function sameMonthBill(db: Db, dueDate: string) {
  const month = dueDate.slice(0, 7);
  const rows = await listBills(db, { from: `${month}-01` });
  return rows.find((b) => b.dueDate.startsWith(month) && (b.provider === "PERSONAL" || /\bpersonal\b/i.test(b.providerLabel ?? ""))) ?? null;
}

export async function pendingMailBills(db: Db) {
  const docs = (await mailDocuments(db)).filter((d) => d.status === "parsed");
  return Promise.all(
    docs.map(async (d) => {
      const bill = d.data as PhoneBill;
      const found = await sameMonthBill(db, bill.dueDate);
      return { id: d.id, ...bill, existing: found ? { amountCents: found.amountCents, paid: found.status === "paid" } : null };
    }),
  );
}

export async function confirmMailBill(db: Db, id: string) {
  const doc = (await mailDocuments(db)).find((d) => d.id === id && d.status === "parsed");
  if (!doc) return null;
  const bill = doc.data as PhoneBill;
  const found = await sameMonthBill(db, bill.dueDate);
  const values = { amountCents: bill.lineCents, dueDate: bill.dueDate, issueDate: bill.issueDate, sourceDocumentId: id };
  if (!found) {
    return createBill(db, { ...values, provider: "PERSONAL", providerLabel: "Personal", billingPeriod: bill.dueDate.slice(0, 7), status: "pending" });
  }
  await updateDocument(db, id, { status: "confirmed" });
  // Lo ya pagado no se toca.
  return found.status === "paid" ? found : updateBill(db, found.id, values);
}

export async function discardMailBill(db: Db, id: string) {
  const doc = (await mailDocuments(db)).find((d) => d.id === id && d.status === "parsed");
  if (!doc) return false;
  await updateDocument(db, id, { status: "failed", error: "Descartada" });
  return true;
}

/** Script de Google Apps Script: cada 6 horas manda los PDF de Personal a la app. */
export function gmailScript(appUrl: string, token: string): string {
  return `const PILA = "${appUrl}/api/inbound/bill";
const CLAVE = "${token}";

function revisarFacturas() {
  const hilos = GmailApp.search("has:attachment filename:pdf newer_than:40d (telecom OR personal)", 0, 20);
  for (const hilo of hilos) {
    for (const mensaje of hilo.getMessages()) {
      for (const pdf of mensaje.getAttachments()) {
        if (!/\\.pdf$/i.test(pdf.getName()) || pdf.getSize() > 4 * 1024 * 1024) continue;
        const r = UrlFetchApp.fetch(PILA, {
          method: "post",
          headers: { Authorization: "Bearer " + CLAVE },
          payload: { file: pdf.copyBlob() },
          muteHttpExceptions: true,
        });
        console.log(pdf.getName() + ": " + r.getResponseCode() + " " + r.getContentText());
      }
    }
  }
}

function instalar() {
  ScriptApp.getProjectTriggers().forEach((t) => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger("revisarFacturas").timeBased().everyHours(6).create();
  revisarFacturas();
}
`;
}
