import { json, parseBody } from "@/lib/api";
import { requireDb } from "@/lib/api-db";
import { deleteProduct, listProducts, updateProduct } from "@/lib/data/home";
import { refreshProduct } from "@/lib/hogar/refresh";
import { productPatch } from "@/lib/hogar/schemas";
import { todayAR } from "@/lib/finance";

type Ctx = { params: Promise<{ id: string }> };
export const maxDuration = 60;

export async function PATCH(req: Request, { params }: Ctx) {
  const body = await parseBody(req, productPatch);
  if (!body.ok) return body.res;
  const { db, res } = requireDb();
  if (!db) return res;
  const id = (await params).id;
  const row = await updateProduct(db, id, body.data);
  if (!row) return json({ error: "Producto no encontrado" }, { status: 404 });
  // Si cambió el vínculo con algún súper, trae el precio de nuevo.
  if (body.data.ean !== undefined || body.data.coopeCode !== undefined || body.data.vitalSku !== undefined) {
    const product = (await listProducts(db)).find((x) => x.id === id);
    if (product) await refreshProduct(db, product, todayAR());
  }
  return json(row);
}

export async function DELETE(_req: Request, { params }: Ctx) {
  const { db, res } = requireDb();
  if (!db) return res;
  return (await deleteProduct(db, (await params).id)) ? json({ ok: true }) : json({ error: "Producto no encontrado" }, { status: 404 });
}
