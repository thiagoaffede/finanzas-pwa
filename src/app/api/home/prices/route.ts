import { z } from "zod";
import { json, parseBody } from "@/lib/api";
import { requireDb } from "@/lib/api-db";
import { refreshHomePrices } from "@/lib/hogar/refresh";
import { todayAR } from "@/lib/finance";

export const maxDuration = 300;

/** "Actualizar precios ahora". Con `carrefour`, también baja el archivo del día de SEPA (tarda cerca de un minuto). */
export async function POST(req: Request) {
  const body = await parseBody(req, z.object({ carrefour: z.boolean().default(false) }));
  if (!body.ok) return body.res;
  const { db, res } = requireDb();
  if (!db) return res;
  return json(await refreshHomePrices(db, todayAR(), { sepa: body.data.carrefour }));
}
