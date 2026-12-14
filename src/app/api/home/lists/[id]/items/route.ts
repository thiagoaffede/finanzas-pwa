import { json, parseBody } from "@/lib/api";
import { requireDb } from "@/lib/api-db";
import { addItem } from "@/lib/data/home";
import { itemInput } from "@/lib/hogar/schemas";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(req: Request, { params }: Ctx) {
  const body = await parseBody(req, itemInput);
  if (!body.ok) return body.res;
  const { db, res } = requireDb();
  if (!db) return res;
  return json(await addItem(db, (await params).id, body.data), { status: 201 });
}
