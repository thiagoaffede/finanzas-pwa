import { json, parseBody } from "@/lib/api";
import { requireDb } from "@/lib/api-db";
import { createNote } from "@/lib/data/study";
import { noteInput } from "@/lib/study/schemas";

export async function POST(req: Request) {
  const body = await parseBody(req, noteInput);
  if (!body.ok) return body.res;
  const { db, res } = requireDb();
  if (!db) return res;
  return json(await createNote(db, body.data), { status: 201 });
}
