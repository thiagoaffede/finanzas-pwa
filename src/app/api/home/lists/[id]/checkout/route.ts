import { json, parseBody } from "@/lib/api";
import { requireDb } from "@/lib/api-db";
import { checkout } from "@/lib/data/home";
import { checkoutInput } from "@/lib/hogar/schemas";

type Ctx = { params: Promise<{ id: string }> };

/** "Cerrar compra": crea el movimiento con el total y marca lo comprado. */
export async function POST(req: Request, { params }: Ctx) {
  const body = await parseBody(req, checkoutInput);
  if (!body.ok) return body.res;
  const { db, res } = requireDb();
  if (!db) return res;
  try {
    return json(await checkout(db, (await params).id, body.data), { status: 201 });
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : "No se pudo cerrar la compra" }, { status: 400 });
  }
}
