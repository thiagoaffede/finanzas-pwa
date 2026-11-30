import { json, parseBody } from "@/lib/api";
import { requireDb } from "@/lib/api-db";
import { createTask } from "@/lib/data/study";
import { taskInput } from "@/lib/study/schemas";

export async function POST(req: Request) {
  const body = await parseBody(req, taskInput);
  if (!body.ok) return body.res;
  const { db, res } = requireDb();
  if (!db) return res;
  return json(await createTask(db, body.data), { status: 201 });
}
