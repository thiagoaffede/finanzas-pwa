import { json, parseBody } from "@/lib/api";
import { requireDb } from "@/lib/api-db";
import { createTasksFromBlocks } from "@/lib/data/study";
import { todayAR } from "@/lib/finance";
import { tasksFromBlocksInput } from "@/lib/study/schemas";

/** Crea tareas con los temas que tenés que tener aprobados hasta `until`. */
export async function POST(req: Request) {
  const body = await parseBody(req, tasksFromBlocksInput);
  if (!body.ok) return body.res;
  const { db, res } = requireDb();
  if (!db) return res;
  return json(await createTasksFromBlocks(db, body.data.until, todayAR()));
}
