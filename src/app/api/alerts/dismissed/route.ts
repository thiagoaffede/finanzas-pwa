import { z } from "zod";
import { json, parseBody } from "@/lib/api";
import { requireDb } from "@/lib/api-db";
import { getSettings, saveSettings } from "@/lib/data/repository";
import { pruneDismissed } from "@/lib/home";
import { todayAR } from "@/lib/finance";

/** Avisos del tablero descartados. Se guardan en la configuración, así valen en todos tus dispositivos y entran en el backup. */

const one = z.object({ key: z.string().trim().min(1).max(200) });

export async function GET() {
  const { db, res } = requireDb();
  if (!db) return res;
  return json((await getSettings(db)).dismissedAlerts);
}

/** Descarta un aviso. */
export async function POST(req: Request) {
  const body = await parseBody(req, one);
  if (!body.ok) return body.res;
  const { db, res } = requireDb();
  if (!db) return res;
  const today = todayAR();
  const current = (await getSettings(db)).dismissedAlerts;
  const next = { ...pruneDismissed(current, today), [body.data.key]: today };
  return json((await saveSettings(db, { dismissedAlerts: next })).dismissedAlerts);
}

/** Vuelve a mostrar un aviso (con `{ key }`) o todos (sin cuerpo). */
export async function DELETE(req: Request) {
  const raw = await req.text();
  let key: string | null = null;
  if (raw.trim()) {
    let data: unknown;
    try {
      data = JSON.parse(raw);
    } catch {
      return json({ error: "JSON inválido" }, { status: 400 });
    }
    const parsed = one.safeParse(data);
    if (!parsed.success) return json({ error: "Datos inválidos" }, { status: 422 });
    key = parsed.data.key;
  }
  const { db, res } = requireDb();
  if (!db) return res;
  const current = (await getSettings(db)).dismissedAlerts;
  const next = key ? Object.fromEntries(Object.entries(current).filter(([k]) => k !== key)) : {};
  return json((await saveSettings(db, { dismissedAlerts: next })).dismissedAlerts);
}
