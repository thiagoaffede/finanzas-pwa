import { json, parseBody } from "@/lib/api";
import { requireDb } from "@/lib/api-db";
import { saveSubject } from "@/lib/data/study";
import { planSubject } from "@/lib/study/career";
import { subjectPatch } from "@/lib/study/schemas";

type Ctx = { params: Promise<{ code: string }> };

/** Cambia el estado (o la nota) de una materia del plan. */
export async function PUT(req: Request, { params }: Ctx) {
  const code = decodeURIComponent((await params).code);
  if (!planSubject(code)) return json({ error: "Esa materia no está en el plan" }, { status: 404 });
  const body = await parseBody(req, subjectPatch);
  if (!body.ok) return body.res;
  const { db, res } = requireDb();
  if (!db) return res;
  return json(await saveSubject(db, code, body.data));
}
