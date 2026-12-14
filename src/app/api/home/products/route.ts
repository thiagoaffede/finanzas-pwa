import { json, parseBody } from "@/lib/api";
import { requireDb } from "@/lib/api-db";
import { addItem, createProduct, getMonthList, listProducts } from "@/lib/data/home";
import { refreshProduct } from "@/lib/hogar/refresh";
import { productInput } from "@/lib/hogar/schemas";
import { todayAR } from "@/lib/finance";

export const maxDuration = 60;

export async function POST(req: Request) {
  const body = await parseBody(req, productInput);
  if (!body.ok) return body.res;
  const { db, res } = requireDb();
  if (!db) return res;
  const { addToMonth, ...p } = body.data;
  const row = await createProduct(db, p);
  const today = todayAR();
  // Trae el precio de hoy (y se vincula solo por código de barras) para que la lista ya lo muestre.
  const product = (await listProducts(db)).find((x) => x.id === row.id);
  const refreshed = product ? await refreshProduct(db, product, today) : null;
  if (addToMonth) {
    // Si es "todos los meses" y la lista se armó recién, ya lo trae.
    const list = await getMonthList(db, today.slice(0, 7));
    if (!list.items.some((i) => i.productId === row.id)) await addItem(db, list.id, { productId: row.id, name: row.name, qty: p.usualQty });
  }
  return json({ ...row, refreshed }, { status: 201 });
}
