import { json } from "@/lib/api";
import { getDb, hasDatabase } from "@/lib/db";
import { cronAuthorized } from "@/lib/cron-auth";
import { syncMercadoPago } from "@/lib/mercadopago";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Tarea diaria (vercel.json): pide el reporte y espera un rato a que esté. Si tarda, se lee en la próxima. */
export async function GET(req: Request) {
  if (!cronAuthorized(req)) return json({ error: "No autorizado" }, { status: 401 });
  if (!hasDatabase()) return json({ skipped: "sin base" });
  const token = process.env.MP_ACCESS_TOKEN;
  if (!token) return json({ skipped: "sin clave de Mercado Pago" });
  const db = getDb();
  const deadline = Date.now() + 40_000;
  let run = await syncMercadoPago(db, token);
  while (run.status === "waiting" && Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 8_000));
    run = await syncMercadoPago(db, token);
  }
  return json(run);
}
