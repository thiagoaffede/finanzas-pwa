import { z } from "zod";
import { json, parseBody } from "@/lib/api";
import { requireDb } from "@/lib/api-db";
import { PICK_MODES } from "@/lib/hogar/autopick";
import { proposeFor } from "@/lib/hogar/autopick-server";
import { STORES } from "@/lib/hogar/types";

export const maxDuration = 60;

type Ctx = { params: Promise<{ id: string }> };

const body = z.object({
  mode: z.enum(PICK_MODES),
  items: z
    .array(z.object({ itemId: z.string().uuid(), store: z.enum(STORES).nullable() }))
    .min(1)
    .max(8),
});

/** "Elegir por mí": propone un producto para cada renglón (no guarda nada). Se llama de a pocos renglones. */
export async function POST(req: Request, { params }: Ctx) {
  const b = await parseBody(req, body);
  if (!b.ok) return b.res;
  const { db, res } = requireDb();
  if (!db) return res;
  return json({ proposals: await proposeFor(db, (await params).id, b.data.items, b.data.mode) });
}
