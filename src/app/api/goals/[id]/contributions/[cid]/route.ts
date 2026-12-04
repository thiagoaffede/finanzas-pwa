import { json, parseBody } from "@/lib/api";
import { requireDb } from "@/lib/api-db";
import { checkGoalContribution, deleteGoalContribution, updateGoalContribution } from "@/lib/data/repository";
import { goalContributionInput, normalizeContribution } from "@/lib/schemas";
import { todayAR } from "@/lib/finance";

type Ctx = { params: Promise<{ id: string; cid: string }> };

/** Editar un aporte (monto, fecha, de qué cuenta salió y adónde fue). */
export async function PATCH(req: Request, { params }: Ctx) {
  const body = await parseBody(req, goalContributionInput);
  if (!body.ok) return body.res;
  const { db, res } = requireDb();
  if (!db) return res;
  const { id, cid } = await params;
  const c = normalizeContribution(body.data, todayAR());
  const error = await checkGoalContribution(db, id, c);
  if (error) return json({ error }, { status: 400 });
  const row = await updateGoalContribution(db, cid, c);
  return row ? json(row) : json({ error: "Aporte no encontrado" }, { status: 404 });
}

/** Borrar un aporte: la plata vuelve a la cuenta de la que salió. */
export async function DELETE(_req: Request, { params }: Ctx) {
  const { db, res } = requireDb();
  if (!db) return res;
  const row = await deleteGoalContribution(db, (await params).cid);
  return row ? json({ ok: true }) : json({ error: "Aporte no encontrado" }, { status: 404 });
}
