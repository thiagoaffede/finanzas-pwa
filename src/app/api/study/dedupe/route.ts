import { json } from "@/lib/api";
import { requireDb } from "@/lib/api-db";
import { dedupeStudy } from "@/lib/data/study";

/** Junta los cursos, temas, fechas, notas y tareas repetidos de Estudio. */
export async function POST() {
  const { db, res } = requireDb();
  if (!db) return res;
  return json(await dedupeStudy(db));
}
