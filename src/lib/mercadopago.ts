/**
 * Movimientos de Mercado Pago por el reporte "Todas las transacciones".
 * No hay una consulta directa: se pide el reporte, Mercado Pago lo arma (tarda un rato) y después se baja.
 * Lo que llega queda "para revisar"; nada entra en las cuentas hasta que se confirma.
 */
import { eq } from "drizzle-orm";
import * as s from "@/lib/db/schema";
import type { Db } from "@/lib/data/db-type";
import { createTransaction, createTransfer, listTransactions } from "@/lib/data/repository";
import { addDays } from "@/lib/finance/dates";

const KEY = "mercadopago";
const BASE = "https://api.mercadopago.com/v1";
const REPORT = "/account/settlement_report";
/** Días que se piden la primera vez y en cada vuelta (con solapamiento: los repetidos se descartan). */
const FIRST_DAYS = 30;
const NEXT_DAYS = 7;
/** Un pedido que no apareció en este tiempo se da por perdido y se pide de nuevo. */
const REQUEST_TTL_MS = 60 * 60 * 1000;

export type MpFetch = typeof fetch;

export interface MpMovement {
  /** SOURCE_ID:tipo:centavos, para no cargar dos veces lo mismo. */
  key: string;
  sourceId: string;
  /** Momento exacto (ISO con zona). */
  at: string;
  date: string;
  /** Con signo: positivo entra plata, negativo sale. */
  cents: number;
  method: string;
  description: string;
}

export interface MpState {
  accountId?: string | null;
  pending: MpMovement[];
  /** Claves ya cargadas o ignoradas. */
  done: string[];
  request?: { at: string; known: string[] } | null;
  lastOkAt?: string | null;
  lastError?: string | null;
}

export async function getMpState(db: Db): Promise<MpState> {
  const [row] = await db.select().from(s.integrations).where(eq(s.integrations.key, KEY));
  return { pending: [], done: [], ...(row?.value as Partial<MpState> | undefined) };
}

async function saveMpState(db: Db, value: MpState): Promise<void> {
  await db
    .insert(s.integrations)
    .values({ key: KEY, value })
    .onConflictDoUpdate({ target: s.integrations.key, set: { value, updatedAt: new Date() } });
}

/** Texto para mostrar cuando el movimiento no trae detalle. */
export function describeMovement(method: string, cents: number): string {
  if (!method) return cents > 0 ? "Rendimiento de Mercado Pago" : "Movimiento de Mercado Pago";
  if (method === "bank_transfer") return cents > 0 ? "Transferencia recibida de un banco" : "Transferencia a un banco";
  if (method === "available_money") return cents > 0 ? "Plata recibida en Mercado Pago" : "Pago o envío con dinero en cuenta";
  if (method === "credit_card") return "Pago con tarjeta de crédito por Mercado Pago";
  if (method === "debit_card") return "Pago con débito por Mercado Pago";
  return cents > 0 ? "Ingreso en Mercado Pago" : "Pago con Mercado Pago";
}

/** Lee el CSV del reporte. Las filas en otra moneda o sin monto se descartan. */
export function parseReport(csv: string): MpMovement[] {
  const lines = csv.replace(/^\uFEFF/, "").split(/\r?\n/).filter((l) => l.trim());
  if (!lines.length) return [];
  const sep = lines[0].split(";").length > lines[0].split(",").length ? ";" : ",";
  const cells = (l: string) => l.split(sep).map((c) => c.trim().replace(/^"(.*)"$/, "$1"));
  const head = cells(lines[0]);
  const col = (name: string) => head.indexOf(name);
  const i = {
    id: col("SOURCE_ID"),
    type: col("TRANSACTION_TYPE"),
    net: col("SETTLEMENT_NET_AMOUNT"),
    currency: col("TRANSACTION_CURRENCY"),
    date: col("TRANSACTION_DATE"),
    method: col("PAYMENT_METHOD_TYPE"),
    description: col("DESCRIPTION"),
  };
  if (i.id < 0 || i.net < 0 || i.date < 0) throw new Error("El reporte no trae las columnas esperadas.");
  return lines.slice(1).flatMap((line) => {
    const v = cells(line);
    const cents = Math.round(Number(v[i.net]) * 100);
    const at = v[i.date] ?? "";
    if (!v[i.id] || !Number.isSafeInteger(cents) || cents === 0 || Number.isNaN(Date.parse(at))) return [];
    if (i.currency >= 0 && v[i.currency] && v[i.currency] !== "ARS") return [];
    const method = i.method >= 0 ? (v[i.method] ?? "") : "";
    return [
      {
        key: `${v[i.id]}:${v[i.type] ?? ""}:${cents}`,
        sourceId: v[i.id],
        at,
        date: at.slice(0, 10),
        cents,
        method,
        description: (i.description >= 0 && v[i.description]) || describeMovement(method, cents),
      },
    ];
  });
}

async function call(token: string, fetchImpl: MpFetch, path: string, init?: { method: string; body?: unknown }): Promise<Response> {
  return fetchImpl(`${BASE}${path}`, {
    method: init?.method ?? "GET",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: init?.body ? JSON.stringify(init.body) : undefined,
    signal: AbortSignal.timeout(20_000),
    cache: "no-store",
  });
}

function failure(res: Response): Error {
  if (res.status === 401 || res.status === 403) return new Error("Mercado Pago rechazó la clave. Revisá MP_ACCESS_TOKEN en Vercel.");
  return new Error(`Mercado Pago respondió con error ${res.status}.`);
}

async function listFiles(token: string, fetchImpl: MpFetch): Promise<string[]> {
  const res = await call(token, fetchImpl, `${REPORT}/list`);
  if (!res.ok) throw failure(res);
  const data = (await res.json()) as { file_name?: string }[];
  return (Array.isArray(data) ? data : []).map((r) => r.file_name ?? "").filter((n) => n.endsWith(".csv"));
}

/** La configuración del reporte es obligatoria antes del primer pedido. No toca una que ya exista. */
async function ensureConfig(token: string, fetchImpl: MpFetch): Promise<void> {
  const res = await call(token, fetchImpl, `${REPORT}/config`);
  if (res.status !== 204 && res.status !== 400 && res.status !== 404) return;
  const columns = ["SOURCE_ID", "PAYMENT_METHOD_TYPE", "PAYMENT_METHOD", "TRANSACTION_TYPE", "TRANSACTION_AMOUNT", "TRANSACTION_CURRENCY", "TRANSACTION_DATE", "FEE_AMOUNT", "SETTLEMENT_NET_AMOUNT", "SETTLEMENT_DATE", "REAL_AMOUNT", "DESCRIPTION"];
  const created = await call(token, fetchImpl, `${REPORT}/config`, {
    method: "POST",
    body: { file_name_prefix: "pila-transacciones", display_timezone: "GMT-03", frequency: { hour: 0, type: "monthly", value: 1 }, columns: columns.map((key) => ({ key })) },
  });
  if (!created.ok) throw failure(created);
}

/** El nombre del comercio no viene en el reporte: se consulta pago por pago. Si no se puede, queda el texto genérico. */
async function addNames(token: string, fetchImpl: MpFetch, movements: MpMovement[]): Promise<void> {
  for (const m of movements.filter((x) => x.method && x.cents < 0).slice(0, 25)) {
    const res = await call(token, fetchImpl, `/payments/${encodeURIComponent(m.sourceId)}`).catch(() => null);
    if (!res?.ok) continue;
    const data = (await res.json().catch(() => null)) as { description?: unknown } | null;
    if (typeof data?.description === "string" && data.description.trim()) m.description = data.description.trim().slice(0, 200);
  }
}

export type MpSync = { status: "waiting" } | { status: "done"; added: number } | { status: "error"; error: string };

/**
 * Un paso de la sincronización: si hay un reporte pedido y ya está listo, lo lee; si no hay pedido, pide uno.
 * Se llama varias veces (botón o tarea diaria) hasta que devuelve "done".
 */
export async function syncMercadoPago(db: Db, token: string, opts: { fetchImpl?: MpFetch; now?: Date } = {}): Promise<MpSync> {
  const fetchImpl = opts.fetchImpl ?? fetch;
  const now = opts.now ?? new Date();
  const state = await getMpState(db);
  try {
    const files = await listFiles(token, fetchImpl);
    const request = state.request && now.getTime() - Date.parse(state.request.at) < REQUEST_TTL_MS ? state.request : null;
    // Un reporte pedido antes que llegó tarde sirve igual.
    const file = state.request ? files.filter((f) => !state.request!.known.includes(f)).sort().at(-1) : undefined;

    if (!file) {
      if (request) return { status: "waiting" };
      await ensureConfig(token, fetchImpl);
      const days = state.lastOkAt ? NEXT_DAYS : FIRST_DAYS;
      const since = state.lastOkAt && now.getTime() - Date.parse(state.lastOkAt) > NEXT_DAYS * 86_400_000 ? new Date(Date.parse(state.lastOkAt) - 2 * 86_400_000) : new Date(now.getTime() - days * 86_400_000);
      const iso = (d: Date) => d.toISOString().replace(/\.\d{3}Z$/, "Z");
      const res = await call(token, fetchImpl, REPORT, { method: "POST", body: { begin_date: iso(since), end_date: iso(now) } });
      // 203 = no se pudo crear.
      if (!res.ok || res.status === 203) throw failure(res);
      await saveMpState(db, { ...state, request: { at: now.toISOString(), known: files }, lastError: null });
      return { status: "waiting" };
    }

    const res = await call(token, fetchImpl, `${REPORT}/${encodeURIComponent(file)}`);
    if (!res.ok) throw failure(res);
    const seen = new Set([...state.done, ...state.pending.map((m) => m.key)]);
    const fresh = parseReport(await res.text()).filter((m) => !seen.has(m.key) && seen.add(m.key));
    await addNames(token, fetchImpl, fresh);
    // Se relee por si se confirmó algo mientras tanto.
    const latest = await getMpState(db);
    const known = new Set([...latest.done, ...latest.pending.map((m) => m.key)]);
    const added = fresh.filter((m) => !known.has(m.key));
    await saveMpState(db, {
      ...latest,
      pending: [...latest.pending, ...added].sort((a, b) => b.at.localeCompare(a.at)),
      request: null,
      lastOkAt: now.toISOString(),
      lastError: null,
    });
    return { status: "done", added: added.length };
  } catch (e) {
    const error = e instanceof Error ? e.message : String(e);
    await saveMpState(db, { ...(await getMpState(db)), lastError: error });
    return { status: "error", error };
  }
}

/** Marca los pendientes que parecen estar ya cargados a mano (mismo monto y sentido, hasta 3 días de diferencia). */
export async function pendingWithDuplicates(db: Db, pending: MpMovement[]): Promise<(MpMovement & { duplicate: boolean })[]> {
  if (!pending.length) return [];
  const dates = pending.map((m) => m.date).sort();
  const existing = await listTransactions(db, { from: addDays(dates[0], -3), to: addDays(dates[dates.length - 1], 3), limit: 5000 });
  const used = new Set<string>();
  return pending.map((m) => {
    const match = existing.find(
      (t) => !used.has(t.id) && t.amountCents === Math.abs(m.cents) && t.isIncome === m.cents > 0 && Math.abs(Date.parse(t.date) - Date.parse(m.date)) <= 3 * 86_400_000,
    );
    if (match) used.add(match.id);
    return { ...m, duplicate: Boolean(match) };
  });
}

export type MpDecision =
  | { key: string; action: "ignore" }
  | { key: string; action: "move"; category: string; description: string }
  | { key: string; action: "transfer"; otherAccountId: string };

/** Carga lo que se confirmó. La fecha de creación es la del movimiento, así lo anterior al saldo fijado no lo cambia. */
export async function confirmMovements(db: Db, accountId: string, decisions: MpDecision[]): Promise<{ created: number; ignored: number }> {
  let created = 0;
  let ignored = 0;
  for (const d of decisions) {
    const state = await getMpState(db);
    const m = state.pending.find((x) => x.key === d.key);
    if (!m) continue;
    const createdAt = new Date(m.at);
    const amountCents = Math.abs(m.cents);
    if (d.action === "move") {
      const isIncome = m.cents > 0;
      const tx = await createTransaction(db, {
        date: m.date,
        amountCents,
        isIncome,
        category: isIncome ? "Ingresos" : d.category,
        description: d.description,
        accountId,
        paymentMethod: isIncome ? "transferencia" : "debito",
        installmentsCount: 1,
        owedCents: 0,
        clientId: `mp-${m.key}`,
      });
      if (tx) {
        await db.update(s.transactions).set({ createdAt }).where(eq(s.transactions.id, tx.id));
        created++;
      }
    } else if (d.action === "transfer") {
      if (d.otherAccountId === accountId) continue;
      const [fromAccountId, toAccountId] = m.cents > 0 ? [d.otherAccountId, accountId] : [accountId, d.otherAccountId];
      const row = await createTransfer(db, { date: m.date, amountCents, fromAccountId, toAccountId, note: m.description });
      await db.update(s.transfers).set({ createdAt }).where(eq(s.transfers.id, row.id));
      created++;
    } else ignored++;
    await saveMpState(db, { ...state, accountId, pending: state.pending.filter((x) => x.key !== d.key), done: [...state.done, d.key].slice(-3000) });
  }
  return { created, ignored };
}
