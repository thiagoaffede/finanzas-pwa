import { json, parseBody } from "@/lib/api";
import { requireDb } from "@/lib/api-db";
import { buyMovingItem } from "@/lib/data/home";
import { buyInput } from "@/lib/hogar/schemas";

type Ctx = { params: Promise<{ id: string }> };

/** Comprar algo de la mudanza: gasto, lo que sale del objetivo y "Lo que tengo". */
export async function POST(req: Request, { params }: Ctx) {
  const body = await parseBody(req, buyInput);
  if (!body.ok) return body.res;
  const { db, res } = requireDb();
  if (!db) return res;
  const r = await buyMovingItem(db, (await params).id, body.data);
  return r ? json(r, { status: 201 }) : json({ error: "No encontrado" }, { status: 404 });
}
