import { json, parseBody } from "@/lib/api";
import { requireDb } from "@/lib/api-db";
import { createClass } from "@/lib/data/study";
import { classInput } from "@/lib/study/schemas";

export async function POST(req: Request) {
  const body = await parseBody(req, classInput);
  if (!body.ok) return body.res;
  const { db, res } = requireDb();
  if (!db) return res;
  return json(await createClass(db, body.data), { status: 201 });
}
