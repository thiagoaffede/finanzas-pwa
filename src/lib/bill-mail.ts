import { randomBytes, timingSafeEqual } from "node:crypto";
import { and, desc, eq } from "drizzle-orm";
import * as s from "@/lib/db/schema";
import type { Db } from "@/lib/data/db-type";
import { createBill, createDocument, listBills, updateBill, updateDocument } from "@/lib/data/repository";
import { parseMailBill, type MailBill } from "@/lib/parsers/mail-bill";
import { phoneDigits } from "@/lib/parsers/phone-bill";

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

export type Received = { status: "new"; bill: MailBill } | { status: "duplicate" } | { status: "ignored" };

export async function receiveBillPdf(db: Db, config: BillMailConfig, file: { name: string; data: Uint8Array; text: string }): Promise<Received> {
  await saveConfig(db, { ...config, lastSeenAt: new Date().toISOString() });
  const bill = parseMailBill(file.text, file.name, config.line);
  if (!bill) return { status: "ignored" };
  // Incluye las descartadas: no vuelven a aparecer.
  const known = await mailDocuments(db);
  if (known.some((d) => (d.data as MailBill | null)?.invoiceNumber === bill.invoiceNumber)) return { status: "duplicate" };
  const id = await createDocument(db, { kind: "bill", mimeType: "application/pdf", fileName: file.name, data: file.data });
  await updateDocument(db, id, { status: "parsed", method: METHOD, extractedJson: bill });
  return { status: "new", bill };
}

const NAMES = {
  // Con qué nombres puede estar cargado a mano como gasto fijo.
  PERSONAL: { label: "Personal", match: /\b(personal|celular|l[ií]nea m[oó]vil)(?![a-z])/i },
  BVC: { label: "BVC (internet)", match: /\b(bvc|bvnet|internet)\b/i },
};

/** El vencimiento de esa empresa que ya esté cargado para ese mes (a mano o como gasto fijo). */
async function sameMonthBill(db: Db, { provider, dueDate }: MailBill) {
  const month = dueDate.slice(0, 7);
  const rows = await listBills(db, { from: `${month}-01` });
  const same = rows.filter(
    (b) =>
      b.dueDate.startsWith(month) &&
      (b.provider === provider || (NAMES[provider].match.test(b.providerLabel ?? "") && !/pr[eé]stamo/i.test(`${b.providerLabel} ${b.category}`))),
  );
  // Si hay más de uno, manda el gasto fijo.
  return same.find((b) => b.recurring) ?? same[0] ?? null;
}

export async function pendingMailBills(db: Db) {
  const docs = (await mailDocuments(db)).filter((d) => d.status === "parsed");
  return Promise.all(
    docs.map(async (d) => {
      const bill = d.data as MailBill;
      const found = await sameMonthBill(db, bill);
      return { id: d.id, ...bill, existing: found ? { label: found.providerLabel ?? NAMES[bill.provider].label, amountCents: found.amountCents, paid: found.status === "paid" } : null };
    }),
  );
}

export async function confirmMailBill(db: Db, id: string) {
  const doc = (await mailDocuments(db)).find((d) => d.id === id && d.status === "parsed");
  if (!doc) return null;
  const bill = doc.data as MailBill;
  const found = await sameMonthBill(db, bill);
  const { amountCents, dueDate, secondDueDate, issueDate, provider } = bill;
  const values = { amountCents, dueDate, secondDueDate, issueDate, sourceDocumentId: id };
  if (!found) {
    return createBill(db, { ...values, provider, providerLabel: NAMES[provider].label, billingPeriod: dueDate.slice(0, 7), status: "pending" });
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

/**
 * El mail de Personal no trae el PDF: trae un botón "Ver factura". Estas funciones (Apps Script) lo
 * siguen solo dentro de personal.com.ar, así un mail trucho no puede mandar el script a otro lado.
 */
const DOWNLOAD_SCRIPT = `const PERSONAL = "facturacion@email.personal.com.ar newer_than:40d";
const BVC = "bvnet@bvconline.com.ar has:attachment newer_than:40d";
let ultimaPagina = "";

function linkFactura(html) {
  const enlaces = /<a\\b[^>]*href="([^"]+)"[^>]*>([\\s\\S]*?)<\\/a>/gi;
  let m;
  while ((m = enlaces.exec(html))) {
    const texto = m[2].replace(/<[^>]+>/g, " ").replace(/&nbsp;|\\s+/g, " ").trim();
    if (/^ver factura$/i.test(texto)) return m[1].replace(/&amp;/g, "&").replace(/\\s/g, "");
  }
  return null;
}

function esDePersonal(url) {
  return /^https:\\/\\/([a-z0-9-]+\\.)*personal\\.com\\.ar([\\/?]|$)/i.test(url);
}

function bajarFactura(url) {
  const cookies = [];
  for (let salto = 0; url && salto < 8; salto++) {
    if (!esDePersonal(url)) {
      console.log("Link fuera de Personal, no se abre");
      return null;
    }
    const r = UrlFetchApp.fetch(url, {
      followRedirects: false,
      muteHttpExceptions: true,
      headers: cookies.length ? { Cookie: cookies.join("; ") } : {},
    });
    const cabeceras = r.getAllHeaders();
    [].concat(cabeceras["Set-Cookie"] || []).forEach((c) => cookies.push(c.split(";")[0]));
    let destino = cabeceras["Location"] || cabeceras["location"];
    if (!destino) {
      const blob = r.getBlob();
      const b = blob.getBytes();
      if (b[0] === 37 && b[1] === 80 && b[2] === 68 && b[3] === 70) return blob.setName("factura-personal.pdf");
      // La página "Descargando..." salta al PDF desde su propio código.
      const pagina = blob.getDataAsString();
      const salta = /location\\.(?:replace|assign)\\(\\s*["']([^"']+)["']/.exec(pagina);
      if (!salta) {
        ultimaPagina = pagina;
        console.log("No llegó un PDF: " + r.getResponseCode() + " " + blob.getContentType() + " en " + url.split("?")[0]);
        return null;
      }
      destino = salta[1].replace(/\\\\\\//g, "/").replace(/&amp;/g, "&");
    }
    if (destino.indexOf("//") === 0) destino = "https:" + destino;
    else if (destino.charAt(0) === "/") destino = url.match(/^https:\\/\\/[^\\/?]+/)[0] + destino;
    else if (!/^[a-z]+:/i.test(destino)) destino = url.split("?")[0].replace(/[^\\/]*$/, "") + destino;
    url = destino;
  }
  return null;
}

function adjuntos(mensaje) {
  return mensaje.getAttachments().filter((a) => /\\.pdf$/i.test(a.getName()) && a.getSize() < 4 * 1024 * 1024);
}

// Personal manda un botón; BVC adjunta el PDF.
function facturasDelMail(yaEnviados) {
  const pdfs = [];
  const fuentes = [
    [PERSONAL, (mensaje) => {
      const link = linkFactura(mensaje.getBody());
      const pdf = link && bajarFactura(link);
      return pdf ? [pdf] : [];
    }],
    [BVC, adjuntos],
  ];
  for (const [busqueda, sacar] of fuentes) {
    for (const hilo of GmailApp.search(busqueda, 0, 5)) {
      for (const mensaje of hilo.getMessages()) {
        if (yaEnviados && yaEnviados.getProperty(mensaje.getId())) continue;
        for (const pdf of sacar(mensaje)) pdfs.push({ pdf, id: mensaje.getId() });
      }
    }
  }
  return pdfs;
}
`;

/** Para comprobar que el PDF se puede bajar, sin mandarlo a ningún lado. */
export function gmailTestScript(): string {
  // "probar" va primero: es la función que Apps Script ejecuta si no se elige otra.
  return `function probar() {
  const pdfs = facturasDelMail();
  console.log(pdfs.length ? "OK: se bajaron " + pdfs.length + " facturas en PDF" : "No se pudo bajar ninguna factura");
  if (!pdfs.length && ultimaPagina) {
    // La página sin estilos y con los códigos largos tapados, para ver dónde está el PDF.
    const pagina = ultimaPagina
      .replace(/<style[\\s\\S]*?<\\/style>|<!--[\\s\\S]*?-->/gi, "")
      .replace(/[A-Za-z0-9%+\\/=]{30,}/g, "[código]")
      .replace(/\\s*\\n\\s*/g, "\\n");
    for (let i = 0; i < pagina.length && i < 21000; i += 7000) console.log(pagina.slice(i, i + 7000));
  }
}

${DOWNLOAD_SCRIPT}`;
}

/** Script de Google Apps Script: cada hora baja las facturas y las manda a la app. */
export function gmailScript(appUrl: string, token: string): string {
  return `const PILA = "${appUrl}/api/inbound/bill";
const CLAVE = "${token}";

// Va primera: es la que Apps Script ejecuta si no se elige otra.
function instalar() {
  ScriptApp.getProjectTriggers().forEach((t) => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger("revisarFacturas").timeBased().everyHours(1).create();
  revisarFacturas();
}

${DOWNLOAD_SCRIPT}
function revisarFacturas() {
  // Los mails ya entregados no se vuelven a bajar.
  const enviados = PropertiesService.getScriptProperties();
  for (const { pdf, id } of facturasDelMail(enviados)) {
    const r = UrlFetchApp.fetch(PILA, {
      method: "post",
      headers: { Authorization: "Bearer " + CLAVE },
      payload: { file: pdf },
      muteHttpExceptions: true,
    });
    console.log(r.getResponseCode() + " " + r.getContentText());
    if (/"status":"(new|duplicate)"/.test(r.getContentText())) enviados.setProperty(id, "1");
  }
}
`;
}
