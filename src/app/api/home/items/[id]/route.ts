import { json, parseBody } from "@/lib/api";
import { requireDb } from "@/lib/api-db";
import { deleteItem, updateItem } from "@/lib/data/home";
import { itemPatch } from "@/lib/hogar/schemas";

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(req: Request, { params }: Ctx) {
  const body = await parseBody(req, itemPatch);
  if (!body.ok) return body.res;
  const { db, res } = requireDb();
  if (!db) return res;
  const row = await updateItem(db, (await params).id, body.data);
  return row ? json(row) : json({ error: "No encontrado" }, { status: 404 });
}

export async function DELETE(_req: Request, { params }: Ctx) {
  const { db, res } = requireDb();
  if (!db) return res;
  return (await deleteItem(db, (await params).id)) ? json({ ok: true }) : json({ error: "No encontrado" }, { status: 404 });
}
