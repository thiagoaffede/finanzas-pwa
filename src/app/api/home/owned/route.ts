import { json, parseBody } from "@/lib/api";
import { requireDb } from "@/lib/api-db";
import { addOwned } from "@/lib/data/home";
import { ownedInput } from "@/lib/hogar/schemas";

export async function POST(req: Request) {
  const body = await parseBody(req, ownedInput);
  if (!body.ok) return body.res;
  const { db, res } = requireDb();
  if (!db) return res;
  return json(await addOwned(db, body.data), { status: 201 });
}
