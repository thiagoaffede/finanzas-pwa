import { json } from "@/lib/api";
import { requireDb } from "@/lib/api-db";
import { categoryHistory } from "@/lib/data/repository";
import { buildCategoryHints, guessCategory } from "@/lib/finance/category-guess";
import { addMonthsToDate } from "@/lib/finance/dates";
import { todayAR } from "@/lib/finance";
import { getMpState, pendingWithDuplicates, syncMercadoPago } from "@/lib/mercadopago";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** GET: movimientos para revisar. */
export async function GET() {
  const { db, res } = requireDb();
  if (!db) return res;
  const state = await getMpState(db);
  const [pending, history] = await Promise.all([pendingWithDuplicates(db, state.pending), categoryHistory(db, addMonthsToDate(todayAR(), -12))]);
  const hints = buildCategoryHints(history);
  return json({
    configured: Boolean(process.env.MP_ACCESS_TOKEN),
    accountId: state.accountId ?? null,
    lastOkAt: state.lastOkAt ?? null,
    lastError: state.lastError ?? null,
    waiting: Boolean(state.request),
    pending: pending.map((m) => ({ ...m, category: guessCategory(hints, m.description) ?? "Otros" })),
  });
}

/** POST: un paso de la sincronización (pedir el reporte o leerlo si ya está). */
export async function POST() {
  const { db, res } = requireDb();
  if (!db) return res;
  const token = process.env.MP_ACCESS_TOKEN;
  if (!token) return json({ error: "Falta MP_ACCESS_TOKEN en Vercel." }, { status: 400 });
  const run = await syncMercadoPago(db, token);
  if (run.status === "error") return json({ error: run.error }, { status: 502 });
  return json(run);
}
