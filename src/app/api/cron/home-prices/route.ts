import { timingSafeEqual } from "node:crypto";
import { json } from "@/lib/api";
import { getDb, hasDatabase } from "@/lib/db";
import { refreshHomePrices } from "@/lib/hogar/refresh";
import { todayAR } from "@/lib/finance";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * Tarea diaria de la sección Hogar: precios de la Coope de tus productos, y Carrefour y ChangoMás Bahía Blanca
 * desde la base oficial SEPA (que se publica a la tarde). Lo llama el cron de Vercel con `Authorization: Bearer $CRON_SECRET`.
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  const got = req.headers.get("authorization") ?? "";
  const want = `Bearer ${secret}`;
  if (!secret || got.length !== want.length || !timingSafeEqual(Buffer.from(got), Buffer.from(want))) {
    return json({ error: "No autorizado" }, { status: 401 });
  }
  if (!hasDatabase()) return json({ skipped: "sin base" });
  return json(await refreshHomePrices(getDb(), todayAR()));
}
