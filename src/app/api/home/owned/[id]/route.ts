import { json } from "@/lib/api";
import { requireDb } from "@/lib/api-db";
import { deleteOwned } from "@/lib/data/home";

type Ctx = { params: Promise<{ id: string }> };

export async function DELETE(_req: Request, { params }: Ctx) {
  const { db, res } = requireDb();
  if (!db) return res;
  return (await deleteOwned(db, (await params).id)) ? json({ ok: true }) : json({ error: "No encontrado" }, { status: 404 });
}
