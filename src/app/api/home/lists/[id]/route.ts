import { json, parseBody } from "@/lib/api";
import { requireDb } from "@/lib/api-db";
import { updateList } from "@/lib/data/home";
import { listPatch } from "@/lib/hogar/schemas";

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(req: Request, { params }: Ctx) {
  const body = await parseBody(req, listPatch);
  if (!body.ok) return body.res;
  const { db, res } = requireDb();
  if (!db) return res;
  const row = await updateList(db, (await params).id, body.data);
  return row ? json(row) : json({ error: "Lista no encontrada" }, { status: 404 });
}
