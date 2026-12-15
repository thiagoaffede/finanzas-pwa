import { z } from "zod";
import { json, parseBody } from "@/lib/api";
import { requireDb } from "@/lib/api-db";
import { getGoal, updateGoal } from "@/lib/data/repository";

const patch = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  targetCents: z.number().int().positive().optional(),
  targetDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  monthlyContributionCents: z.number().int().min(0).nullable().optional(),
  currency: z.enum(["ARS", "USD"]).optional(),
  /** Marca el aporte de un mes: "done" ya aporté, "skip" este mes no, null lo voy a aportar. */
  markMonth: z.object({ month: z.string().regex(/^\d{4}-\d{2}$/), mark: z.enum(["done", "skip"]).nullable() }).optional(),
});

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const body = await parseBody(req, patch);
  if (!body.ok) return body.res;
  const { db, res } = requireDb();
  if (!db) return res;
  const id = (await params).id;
  const { markMonth, ...rest } = body.data;
  if (markMonth) {
    const current = await getGoal(db, id);
    if (!current) return json({ error: "Objetivo no encontrado" }, { status: 404 });
    const marks = { ...(current.monthMarks ?? {}) };
    if (markMonth.mark) marks[markMonth.month] = markMonth.mark;
    else delete marks[markMonth.month];
    const row = await updateGoal(db, id, { ...rest, monthMarks: marks });
    return row ? json(row) : json({ error: "Objetivo no encontrado" }, { status: 404 });
  }
  const row = await updateGoal(db, id, rest);
  return row ? json(row) : json({ error: "Objetivo no encontrado" }, { status: 404 });
}

/** Elimina el objetivo de la lista (queda archivado con sus aportes). */
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { db, res } = requireDb();
  if (!db) return res;
  const row = await updateGoal(db, (await params).id, { archived: true });
  return row ? json({ ok: true }) : json({ error: "Objetivo no encontrado" }, { status: 404 });
}
