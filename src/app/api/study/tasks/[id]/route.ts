import { json, parseBody } from "@/lib/api";
import { requireDb } from "@/lib/api-db";
import { deleteTask, updateTask } from "@/lib/data/study";
import { todayAR } from "@/lib/finance";
import { taskPatch } from "@/lib/study/schemas";

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(req: Request, { params }: Ctx) {
  const body = await parseBody(req, taskPatch);
  if (!body.ok) return body.res;
  const { db, res } = requireDb();
  if (!db) return res;
  const row = await updateTask(db, (await params).id, body.data, todayAR());
  return row ? json(row) : json({ error: "Tarea no encontrada" }, { status: 404 });
}

export async function DELETE(_req: Request, { params }: Ctx) {
  const { db, res } = requireDb();
  if (!db) return res;
  return (await deleteTask(db, (await params).id)) ? json({ ok: true }) : json({ error: "Tarea no encontrada" }, { status: 404 });
}
