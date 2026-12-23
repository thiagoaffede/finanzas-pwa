import { and, asc, desc, eq, ilike, inArray, isNotNull, ne, or, sql } from "drizzle-orm";
import * as s from "@/lib/db/schema";
import type { Db } from "./db-type";
import type { ISODate } from "@/types/finance";
import { atomic } from "./atomic";
import { addGoalContribution, createTransaction } from "./repository";
import { itemEstimate } from "@/lib/hogar/compare";
import { AREA_CATEGORY, AREAS, ROOMS, STORES, type Area, type HomeList, type HomeListItem, type HomeOwned, type HomeProduct, type Priority, type Room, type SepaStore, type Store, type StorePrice } from "@/lib/hogar/types";
import type { SepaRow } from "@/lib/hogar/sepa";

/** Acceso a datos de la sección Hogar. */

type ProductRow = typeof s.homeProducts.$inferSelect;
type ItemRow = typeof s.homeListItems.$inferSelect;

const num = (v: string | number | null | undefined, d = 0) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : d;
};
const asArea = (v: string): Area => ((AREAS as readonly string[]).includes(v) ? (v as Area) : "otros");
const asRoom = (v: string | null): Room | null => (v && (ROOMS as readonly string[]).includes(v) ? (v as Room) : null);

const toProduct = (p: ProductRow, prices: Partial<Record<Store, StorePrice>> = {}): HomeProduct => ({
  id: p.id,
  name: p.name,
  area: asArea(p.area),
  usualQty: num(p.usualQty, 1),
  monthly: p.monthly,
  ean: p.ean,
  coopeCode: p.coopeCode,
  imageUrl: p.imageUrl,
  lastPaidCents: p.lastPaidCents,
  notes: p.notes,
  wanted: p.wanted,
  prices,
});

const toItem = (i: ItemRow): HomeListItem => ({
  id: i.id,
  listId: i.listId,
  productId: i.productId,
  name: i.name,
  qty: num(i.qty, 1),
  estimateCents: i.estimateCents,
  status: i.status,
  room: asRoom(i.room),
  priority: i.priority === "antes" || i.priority === "despues" ? (i.priority as Priority) : null,
  link: i.link,
  notes: i.notes,
  paidCents: i.paidCents,
  store: i.store,
  purchasedOn: i.purchasedOn,
  transactionId: i.transactionId,
  position: i.position,
});

// ─── Productos y precios ────────────────────────────────────────────────────
/** Catálogo con el último precio de cada súper (Carrefour, del catálogo SEPA del día si es más nuevo). */
export async function listProducts(db: Db): Promise<HomeProduct[]> {
  const rows = await db.select().from(s.homeProducts).where(eq(s.homeProducts.archived, false)).orderBy(asc(s.homeProducts.name));
  if (!rows.length) return [];
  const prices = await db
    .selectDistinctOn([s.homePrices.productId, s.homePrices.store])
    .from(s.homePrices)
    .where(inArray(s.homePrices.productId, rows.map((r) => r.id)))
    .orderBy(s.homePrices.productId, s.homePrices.store, desc(s.homePrices.date));
  const eans = rows.map((r) => r.ean).filter((e): e is string => Boolean(e));
  const catalog = eans.length ? await db.select().from(s.homeStoreCatalog).where(inArray(s.homeStoreCatalog.ean, eans)) : [];
  return rows.map((r) => {
    const map: Partial<Record<Store, StorePrice>> = {};
    for (const p of prices)
      if (p.productId === r.id && (STORES as readonly string[]).includes(p.store))
        map[p.store as Store] = { store: p.store as Store, date: p.date, priceCents: p.priceCents, promoCents: p.promoCents, promoLabel: p.promoLabel };
    for (const c of catalog) {
      if (c.ean !== r.ean || !(STORES as readonly string[]).includes(c.store)) continue;
      const cur = map[c.store as Store];
      if (!cur || cur.date <= c.date) map[c.store as Store] = { store: c.store as Store, date: c.date, priceCents: c.priceCents, promoCents: c.promoCents, promoLabel: c.promoLabel };
    }
    return toProduct(r, map);
  });
}

export interface ProductInput {
  name: string;
  area?: Area;
  usualQty?: number;
  monthly?: boolean;
  ean?: string | null;
  coopeCode?: string | null;
  imageUrl?: string | null;
  notes?: string | null;
  wanted?: string | null;
}

const productValues = (p: Partial<ProductInput>) => {
  const out: Partial<typeof s.homeProducts.$inferInsert> = {};
  if (p.name !== undefined) out.name = p.name;
  if (p.area !== undefined) out.area = p.area;
  if (p.usualQty !== undefined) out.usualQty = String(p.usualQty);
  if (p.monthly !== undefined) out.monthly = p.monthly;
  if (p.ean !== undefined) out.ean = p.ean || null;
  if (p.coopeCode !== undefined) out.coopeCode = p.coopeCode || null;
  if (p.imageUrl !== undefined) out.imageUrl = p.imageUrl || null;
  if (p.notes !== undefined) out.notes = p.notes || null;
  if (p.wanted !== undefined) out.wanted = p.wanted || null;
  return out;
};

export async function createProduct(db: Db, p: ProductInput) {
  const [row] = await db.insert(s.homeProducts).values({ name: p.name, ...productValues(p) }).returning();
  return row;
}

export async function updateProduct(db: Db, id: string, p: Partial<ProductInput>) {
  const [row] = await db.update(s.homeProducts).set({ ...productValues(p), updatedAt: new Date() }).where(eq(s.homeProducts.id, id)).returning();
  return row ?? null;
}

export async function deleteProduct(db: Db, id: string) {
  const rows = await db.delete(s.homeProducts).where(eq(s.homeProducts.id, id)).returning({ id: s.homeProducts.id });
  return rows.length > 0;
}

/** Guarda el precio del día de un producto en un súper (si ya había uno ese día, lo reemplaza). */
export async function savePrice(db: Db, productId: string, p: StorePrice) {
  await db
    .insert(s.homePrices)
    .values({ productId, store: p.store, date: p.date, priceCents: p.priceCents, promoCents: p.promoCents, promoLabel: p.promoLabel })
    .onConflictDoUpdate({
      target: [s.homePrices.productId, s.homePrices.store, s.homePrices.date],
      set: { priceCents: p.priceCents, promoCents: p.promoCents, promoLabel: p.promoLabel },
    });
}

/** Historial de precios de un producto (para ver cuánto subió). */
export async function priceHistory(db: Db, productId: string) {
  return db.select().from(s.homePrices).where(eq(s.homePrices.productId, productId)).orderBy(asc(s.homePrices.date));
}

// ─── Catálogo SEPA (Carrefour y ChangoMás Bahía) ────────────────────────────────────────
export async function replaceStoreCatalog(db: Db, store: Store, date: ISODate, rows: SepaRow[]) {
  const seen = new Map<string, SepaRow>();
  for (const r of rows) seen.set(r.ean, r);
  const values = [...seen.values()].map((r) => ({ store, date, ean: r.ean, name: r.name, brand: r.brand, priceCents: r.priceCents, promoCents: r.promoCents, promoLabel: r.promoLabel }));
  await db.delete(s.homeStoreCatalog).where(eq(s.homeStoreCatalog.store, store));
  for (let i = 0; i < values.length; i += 500) await db.insert(s.homeStoreCatalog).values(values.slice(i, i + 500));
  return values.length;
}

export async function searchStoreCatalog(db: Db, store: Store, term: string, limit = 12) {
  const t = term.trim();
  if (!t) return [];
  const words = t.split(/\s+/).filter((w) => w.length > 1).slice(0, 5);
  // Nombre y marca, sin importar acentos ni mayúsculas.
  const haystack = sql`translate(lower(${s.homeStoreCatalog.name} || ' ' || coalesce(${s.homeStoreCatalog.brand}, '')), 'áàäéèëíìïóòöúùüñ', 'aaaeeeiiiooouuun')`;
  const plain = (w: string) => w.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const cond = /^\d{8,14}$/.test(t) ? eq(s.homeStoreCatalog.ean, t) : and(...words.map((w) => sql`${haystack} like ${`%${plain(w)}%`}`));
  return db.select().from(s.homeStoreCatalog).where(and(eq(s.homeStoreCatalog.store, store), cond)).orderBy(asc(s.homeStoreCatalog.name)).limit(limit);
}

export async function storeCatalogInfo(db: Db, store: Store) {
  const [r] = await db
    .select({ date: sql<string | null>`max(${s.homeStoreCatalog.date})`, n: sql<number>`count(*)::int` })
    .from(s.homeStoreCatalog)
    .where(eq(s.homeStoreCatalog.store, store));
  return { date: r?.date ?? null, count: Number(r?.n ?? 0) };
}

/** Productos vinculados a algún súper, para actualizar precios. */
export async function linkedProducts(db: Db) {
  const rows = await db
    .select()
    .from(s.homeProducts)
    .where(and(eq(s.homeProducts.archived, false), or(isNotNull(s.homeProducts.coopeCode), isNotNull(s.homeProducts.ean))));
  return rows.map((r) => toProduct(r));
}

// ─── Listas ─────────────────────────────────────────────────────────────────
async function listWithItems(db: Db, list: typeof s.homeLists.$inferSelect): Promise<HomeList> {
  const items = await db.select().from(s.homeListItems).where(eq(s.homeListItems.listId, list.id)).orderBy(asc(s.homeListItems.position), asc(s.homeListItems.createdAt));
  return { id: list.id, kind: list.kind as HomeList["kind"], month: list.month, name: list.name, budgetCents: list.budgetCents, goalId: list.goalId, shopPlan: list.shopPlan ?? null, items: items.map(toItem) };
}

const MONTHS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

/**
 * Lista del súper del mes. Si todavía no existe, se arma sola con los productos marcados "todos los meses"
 * (con su cantidad de siempre) y el presupuesto de la lista del mes anterior.
 */
export async function getMonthList(db: Db, month: string): Promise<HomeList> {
  const [found] = await db.select().from(s.homeLists).where(and(eq(s.homeLists.kind, "mes"), eq(s.homeLists.month, month)));
  if (found) return listWithItems(db, found);
  const [prev] = await db.select().from(s.homeLists).where(eq(s.homeLists.kind, "mes")).orderBy(desc(s.homeLists.month)).limit(1);
  const monthly = await db.select().from(s.homeProducts).where(and(eq(s.homeProducts.monthly, true), eq(s.homeProducts.archived, false))).orderBy(asc(s.homeProducts.area), asc(s.homeProducts.name));
  const name = `Súper de ${MONTHS[Number(month.slice(5, 7)) - 1]}`;
  const [created] = await db
    .insert(s.homeLists)
    .values({ kind: "mes", month, name, budgetCents: prev?.budgetCents ?? null, shopPlan: prev?.shopPlan ?? null })
    .onConflictDoNothing()
    .returning();
  if (!created) {
    const [again] = await db.select().from(s.homeLists).where(and(eq(s.homeLists.kind, "mes"), eq(s.homeLists.month, month)));
    return listWithItems(db, again);
  }
  if (monthly.length)
    await db.insert(s.homeListItems).values(monthly.map((p, i) => ({ listId: created.id, productId: p.id, name: p.name, qty: p.usualQty, position: i })));
  return listWithItems(db, created);
}

/** La lista de la mudanza (una sola). Se crea vinculada al objetivo "Mudanza" si existe. */
export async function getMovingList(db: Db): Promise<HomeList> {
  const [found] = await db.select().from(s.homeLists).where(eq(s.homeLists.kind, "mudanza")).orderBy(asc(s.homeLists.createdAt)).limit(1);
  if (found) return listWithItems(db, found);
  const [goal] = await db.select().from(s.goals).where(and(eq(s.goals.archived, false), ilike(s.goals.name, "%mudanza%"))).orderBy(desc(s.goals.createdAt)).limit(1);
  const [created] = await db.insert(s.homeLists).values({ kind: "mudanza", name: "Mudanza", goalId: goal?.id ?? null }).returning();
  return listWithItems(db, created);
}

export async function updateList(db: Db, id: string, patch: { budgetCents?: number | null; goalId?: string | null; name?: string; shopPlan?: unknown }) {
  const [row] = await db.update(s.homeLists).set({ ...patch, updatedAt: new Date() }).where(eq(s.homeLists.id, id)).returning();
  return row ?? null;
}

export interface ItemInput {
  productId?: string | null;
  name: string;
  qty?: number;
  estimateCents?: number | null;
  status?: string;
  room?: Room | null;
  priority?: Priority | null;
  link?: string | null;
  notes?: string | null;
}

const itemValues = (p: Partial<ItemInput>) => {
  const out: Partial<typeof s.homeListItems.$inferInsert> = {};
  if (p.productId !== undefined) out.productId = p.productId;
  if (p.name !== undefined) out.name = p.name;
  if (p.qty !== undefined) out.qty = String(p.qty);
  if (p.estimateCents !== undefined) out.estimateCents = p.estimateCents;
  if (p.status !== undefined) out.status = p.status;
  if (p.room !== undefined) out.room = p.room;
  if (p.priority !== undefined) out.priority = p.priority;
  if (p.link !== undefined) out.link = p.link || null;
  if (p.notes !== undefined) out.notes = p.notes || null;
  return out;
};

export async function addItem(db: Db, listId: string, it: ItemInput) {
  const [{ pos }] = await db.select({ pos: sql<number>`coalesce(max(${s.homeListItems.position}), -1)::int` }).from(s.homeListItems).where(eq(s.homeListItems.listId, listId));
  const [row] = await db.insert(s.homeListItems).values({ listId, name: it.name, ...itemValues(it), position: Number(pos) + 1 }).returning();
  return row;
}

/** Renglones sueltos (solo nombre y cantidad), sin repetir los que ya están pendientes con el mismo nombre. */
export async function addPresetItems(db: Db, listId: string, items: { name: string; qty: number }[]) {
  const key = (n: string) => n.trim().toLowerCase();
  const rows = await db.select({ name: s.homeListItems.name, status: s.homeListItems.status }).from(s.homeListItems).where(eq(s.homeListItems.listId, listId));
  const have = new Set(rows.filter((r) => r.status !== "comprado").map((r) => key(r.name)));
  let added = 0;
  for (const it of items) {
    if (have.has(key(it.name))) continue;
    have.add(key(it.name));
    await addItem(db, listId, { name: it.name, qty: it.qty, status: "pendiente" });
    added++;
  }
  return added;
}

export async function updateItem(db: Db, id: string, patch: Partial<ItemInput>) {
  const [row] = await db.update(s.homeListItems).set({ ...itemValues(patch), updatedAt: new Date() }).where(eq(s.homeListItems.id, id)).returning();
  return row ?? null;
}

/** Saca de la lista todo lo que no se compró; lo comprado queda con su movimiento. */
export async function clearOpenItems(db: Db, listId: string) {
  const rows = await db
    .delete(s.homeListItems)
    .where(and(eq(s.homeListItems.listId, listId), ne(s.homeListItems.status, "comprado")))
    .returning({ id: s.homeListItems.id });
  return rows.length;
}

export async function deleteItem(db: Db, id: string) {
  const rows = await db.delete(s.homeListItems).where(eq(s.homeListItems.id, id)).returning({ id: s.homeListItems.id });
  return rows.length > 0;
}

// ─── Comprar ────────────────────────────────────────────────────────────────
export interface CheckoutInput {
  itemIds: string[];
  totalCents: number;
  accountId: string;
  date: ISODate;
  store?: string | null;
  /** Si no se pasa, sale del rubro que más pesa en la compra (Comida u Hogar). */
  category?: string | null;
  paymentMethod?: "contado" | "debito" | "tarjeta" | "transferencia";
}

/** Reparte el total pagado entre los renglones, según lo estimado de cada uno (lo que sobra va al último). */
export function splitPaid(totalCents: number, weights: number[]): number[] {
  const sum = weights.reduce((a, b) => a + Math.max(0, b), 0);
  const base = sum > 0 ? weights.map((w) => Math.max(0, w) / sum) : weights.map(() => 1 / weights.length);
  const out = base.map((f) => Math.floor(totalCents * f));
  out[out.length - 1] += totalCents - out.reduce((a, b) => a + b, 0);
  return out;
}

/** Categoría de una compra: la del rubro con más plata. */
export function checkoutCategory(lines: { area: Area | null; cents: number }[]): string {
  const by = new Map<string, number>();
  for (const l of lines) {
    const c = AREA_CATEGORY[l.area ?? "otros"];
    by.set(c, (by.get(c) ?? 0) + l.cents);
  }
  return [...by.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "Comida";
}

/**
 * "Cerrar compra": un solo movimiento con el total (como el ticket), los renglones quedan comprados
 * con su parte del total, y cada producto guarda el último precio que pagaste.
 */
export async function checkout(db: Db, listId: string, c: CheckoutInput) {
  const rows = await db.select().from(s.homeListItems).where(and(eq(s.homeListItems.listId, listId), inArray(s.homeListItems.id, c.itemIds)));
  if (!rows.length) throw new Error("No hay nada marcado para comprar.");
  const products = await listProducts(db);
  const byId = new Map(products.map((p) => [p.id, p]));
  const items = rows.map(toItem);
  const est = items.map((i) => itemEstimate(i, i.productId ? byId.get(i.productId) : null) ?? 0);
  const paid = splitPaid(c.totalCents, est);
  const category = c.category || checkoutCategory(items.map((i, k) => ({ area: i.productId ? byId.get(i.productId)?.area ?? null : null, cents: paid[k] })));
  const names = items.map((i) => i.name);
  const description = `Compra${c.store ? ` en ${c.store}` : ""}: ${names.slice(0, 4).join(", ")}${names.length > 4 ? ` y ${names.length - 4} más` : ""}`.slice(0, 200);
  const tx = await createTransaction(db, {
    date: c.date,
    amountCents: c.totalCents,
    isIncome: false,
    category,
    accountId: c.accountId,
    paymentMethod: c.paymentMethod ?? "debito",
    installmentsCount: 1,
    description,
    notes: items.map((i, k) => `${i.qty} × ${i.name}: $${(paid[k] / 100).toFixed(2)}`).join("\n").slice(0, 1000),
    owedCents: 0,
  });
  if (!tx) throw new Error("No se pudo crear el movimiento.");
  await atomic(db, (q) => [
    ...items.map((i, k) =>
      q
        .update(s.homeListItems)
        .set({ status: "comprado", paidCents: paid[k], store: c.store ?? null, purchasedOn: c.date, transactionId: tx.id, updatedAt: new Date() })
        .where(eq(s.homeListItems.id, i.id)),
    ),
    ...items
      .filter((i) => i.productId && i.qty > 0)
      .map((i) => q.update(s.homeProducts).set({ lastPaidCents: Math.round(paid[items.indexOf(i)] / i.qty), updatedAt: new Date() }).where(eq(s.homeProducts.id, i.productId!))),
  ]);
  return { transactionId: tx.id, category, paid };
}

export interface BuyMovingInput {
  paidCents: number;
  accountId: string;
  date: ISODate;
  store?: string | null;
  /** Sale de lo ahorrado en el objetivo de la mudanza ("Sacar plata" a la cuenta con la que pagás). */
  fromGoal?: boolean;
  paymentMethod?: "contado" | "debito" | "tarjeta" | "cuotas" | "transferencia";
  installmentsCount?: number;
  /** Pasa a "Lo que tengo". */
  addToOwned?: boolean;
}

/** Comprar algo de la mudanza: el gasto (en cuotas si corresponde), lo que sale del objetivo y "Lo que tengo". */
export async function buyMovingItem(db: Db, itemId: string, b: BuyMovingInput) {
  const [row] = await db.select().from(s.homeListItems).where(eq(s.homeListItems.id, itemId));
  if (!row) return null;
  const [list] = await db.select().from(s.homeLists).where(eq(s.homeLists.id, row.listId));
  if (b.fromGoal && list?.goalId)
    await addGoalContribution(db, list.goalId, { date: b.date, amountCents: -b.paidCents, fromAccountId: b.accountId, note: `Mudanza: ${row.name}`.slice(0, 200) });
  const cuotas = b.paymentMethod === "cuotas" ? Math.max(2, b.installmentsCount ?? 3) : 1;
  const tx = await createTransaction(db, {
    date: b.date,
    amountCents: b.paidCents,
    isIncome: false,
    category: "Hogar",
    accountId: b.accountId,
    paymentMethod: b.paymentMethod ?? "debito",
    installmentsCount: cuotas,
    description: `Mudanza: ${row.name}${b.store ? ` (${b.store})` : ""}`.slice(0, 200),
    owedCents: 0,
  });
  await atomic(db, (q) => [
    q
      .update(s.homeListItems)
      .set({ status: "comprado", paidCents: b.paidCents, store: b.store ?? null, purchasedOn: b.date, transactionId: tx?.id ?? null, updatedAt: new Date() })
      .where(eq(s.homeListItems.id, itemId)),
    ...(b.addToOwned !== false ? [q.insert(s.homeOwned).values({ name: row.name, room: row.room, acquiredOn: b.date, itemId })] : []),
  ]);
  return { transactionId: tx?.id ?? null };
}

// ─── Lo que tengo ───────────────────────────────────────────────────────────
export async function listOwned(db: Db): Promise<HomeOwned[]> {
  const rows = await db.select().from(s.homeOwned).orderBy(asc(s.homeOwned.room), asc(s.homeOwned.name));
  return rows.map((r) => ({ id: r.id, name: r.name, room: asRoom(r.room), acquiredOn: r.acquiredOn, itemId: r.itemId, notes: r.notes }));
}

export async function addOwned(db: Db, o: { name: string; room?: Room | null; acquiredOn?: ISODate | null; notes?: string | null }) {
  const [row] = await db.insert(s.homeOwned).values({ name: o.name, room: o.room ?? null, acquiredOn: o.acquiredOn ?? null, notes: o.notes || null }).returning();
  return row;
}

export async function deleteOwned(db: Db, id: string) {
  const rows = await db.delete(s.homeOwned).where(eq(s.homeOwned.id, id)).returning({ id: s.homeOwned.id });
  return rows.length > 0;
}

// ─── Todo junto ─────────────────────────────────────────────────────────────
export interface HomeData {
  products: HomeProduct[];
  month: HomeList;
  moving: HomeList;
  owned: HomeOwned[];
  goal: { id: string; name: string; targetCents: number; savedCents: number } | null;
  /** Catálogo SEPA de la sucursal de Bahía de cada súper: fecha de los datos y cuántos productos. */
  sepa: Record<SepaStore, { date: string | null; count: number }>;
}

export async function loadHome(db: Db, month: string): Promise<HomeData> {
  const [monthList, moving] = await Promise.all([getMonthList(db, month), getMovingList(db)]);
  const [products, owned, carrefour, mas] = await Promise.all([listProducts(db), listOwned(db), storeCatalogInfo(db, "carrefour"), storeCatalogInfo(db, "mas")]);
  let goal: HomeData["goal"] = null;
  if (moving.goalId) {
    const [g] = await db.select().from(s.goals).where(eq(s.goals.id, moving.goalId));
    if (g) {
      const [sum] = await db.select({ t: sql<string>`coalesce(sum(${s.goalContributions.amountCents}), 0)` }).from(s.goalContributions).where(eq(s.goalContributions.goalId, g.id));
      goal = { id: g.id, name: g.name, targetCents: g.targetCents, savedCents: Number(sum?.t ?? 0) };
    }
  }
  return { products, month: monthList, moving, owned, goal, sepa: { carrefour, mas } };
}

/** Para el tablero: la lista del mes si existe (sin crearla) y el catálogo. */
export async function loadHomeAlertsData(db: Db, month: string): Promise<{ list: HomeList | null; products: HomeProduct[] }> {
  const [found] = await db.select().from(s.homeLists).where(and(eq(s.homeLists.kind, "mes"), eq(s.homeLists.month, month)));
  if (!found) return { list: null, products: [] };
  return { list: await listWithItems(db, found), products: await listProducts(db) };
}
