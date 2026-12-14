import { json, parseBody } from "@/lib/api";
import { requireDb } from "@/lib/api-db";
import { deleteClass, updateClass } from "@/lib/data/study";
import { classPatch } from "@/lib/study/schemas";

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(req: Request, { params }: Ctx) {
  const body = await parseBody(req, classPatch);
  if (!body.ok) return body.res;
  if (body.data.startTime && body.data.endTime && body.data.startTime >= body.data.endTime) {
    return json({ error: "La clase tiene que terminar después de empezar" }, { status: 400 });
  }
  const { db, res } = requireDb();
  if (!db) return res;
  const row = await updateClass(db, (await params).id, body.data);
  return row ? json(row) : json({ error: "Clase no encontrada" }, { status: 404 });
}

export async function DELETE(_req: Request, { params }: Ctx) {
  const { db, res } = requireDb();
  if (!db) return res;
  return (await deleteClass(db, (await params).id)) ? json({ ok: true }) : json({ error: "Clase no encontrada" }, { status: 404 });
}
