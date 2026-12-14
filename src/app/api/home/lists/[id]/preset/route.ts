import { z } from "zod";
import { json, parseBody } from "@/lib/api";
import { requireDb } from "@/lib/api-db";
import { addPresetItems } from "@/lib/data/home";

type Ctx = { params: Promise<{ id: string }> };

const body = z.object({
  items: z
    .array(z.object({ name: z.string().trim().min(1).max(120), qty: z.number().positive().max(1000) }))
    .min(1)
    .max(80),
});

/** Suma a la lista los renglones elegidos de una lista prearmada (los que ya están, por nombre, no se repiten). */
export async function POST(req: Request, { params }: Ctx) {
  const b = await parseBody(req, body);
  if (!b.ok) return b.res;
  const { db, res } = requireDb();
  if (!db) return res;
  return json({ added: await addPresetItems(db, (await params).id, b.data.items) }, { status: 201 });
}
