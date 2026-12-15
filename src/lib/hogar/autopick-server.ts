import type { Db } from "@/lib/data/db-type";
import * as s from "@/lib/db/schema";
import { and, eq, inArray } from "drizzle-orm";
import { createProduct, listProducts, savePrice, updateItem, updateProduct } from "@/lib/data/home";
import { cheaperThan, candidateName, fromOption, fromProduct, keywords, pickFor, relevance, type Candidate, type PickMode } from "./autopick";
import { groupHits } from "./search";
import { searchStores } from "./store-search";
import { itemArea } from "./shop-plan";
import { refreshProduct } from "./refresh";
import { hitToPrice } from "./stores";
import type { HomeProduct, Store } from "./types";
import type { ISODate } from "@/types/finance";

/** Corre `fn` sobre la lista de a `n` a la vez. */
export async function pool<T, R>(items: T[], n: number, fn: (t: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(n, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await fn(items[i]);
      }
    }),
  );
  return out;
}

/** Lo que se pidió de un producto ya elegido: lo guardado, si no su nombre. */
const wantedOf = (p: HomeProduct) => p.wanted ?? p.name;

export interface Proposal {
  itemId: string;
  wanted: string;
  /** Producto que ya tenía el renglón (al revisar si hay algo más barato). */
  current: Candidate | null;
  pick: Candidate | null;
  alternatives: Candidate[];
  reason: string | null;
  errors: string[];
}

/** Candidatos para lo que pediste: tus productos que coinciden y lo que hay en los súper. */
async function candidatesFor(db: Db, wanted: string, products: HomeProduct[]): Promise<{ list: Candidate[]; errors: string[] }> {
  const res = await searchStores(db, wanted, { limit: 20, images: false });
  let options = groupHits(res, wanted, 60);
  let errors = res.errors;
  // Si con el tamaño no encuentra casi nada, busca solo por las palabras ("yerba" en vez de "yerba 1 kg").
  const bare = keywords(wanted).join(" ");
  if (bare && bare !== wanted.toLowerCase() && options.filter((o) => relevance(wanted, o.name) >= 0.5).length < 3) {
    const more = await searchStores(db, bare, { limit: 20, images: false });
    const seen = new Set(options.map((o) => o.key));
    options = [...options, ...groupHits(more, bare, 60).filter((o) => !seen.has(o.key))];
    errors = [...errors, ...more.errors.filter((e) => !errors.includes(e))];
  }
  const byEan = new Map(products.filter((p) => p.ean).map((p) => [p.ean!, p]));
  const list: Candidate[] = [];
  const mineIds = new Set<string>();
  for (const p of products) {
    if (relevance(wanted, p.name) < 0.5 && relevance(wanted, wantedOf(p)) < 1) continue;
    const c = fromProduct(p);
    if (!c) continue;
    list.push(c);
    mineIds.add(p.id);
  }
  for (const o of options) {
    const own = o.ean ? byEan.get(o.ean) : undefined;
    if (own) {
      if (!mineIds.has(own.id)) {
        const c = fromProduct(own);
        if (c) {
          list.push(c);
          mineIds.add(own.id);
        }
      }
      continue;
    }
    const c = fromOption(o);
    if (c) list.push(c);
  }
  return { list, errors };
}

/** Propone qué comprar para cada renglón. Con `review`, en los ya elegidos busca si hay algo bastante más barato. */
export async function proposeFor(db: Db, listId: string, req: { itemId: string; store: Store | null }[], mode: PickMode): Promise<Proposal[]> {
  const ids = req.map((r) => r.itemId);
  const rows = await db.select().from(s.homeListItems).where(and(eq(s.homeListItems.listId, listId), inArray(s.homeListItems.id, ids)));
  const products = await listProducts(db);
  const byId = new Map(products.map((p) => [p.id, p]));
  return pool(req, 3, async (r): Promise<Proposal> => {
    const row = rows.find((x) => x.id === r.itemId);
    if (!row) return { itemId: r.itemId, wanted: "", current: null, pick: null, alternatives: [], reason: null, errors: ["Renglón no encontrado"] };
    const product = row.productId ? byId.get(row.productId) ?? null : null;
    const wanted = product ? wantedOf(product) : row.name;
    try {
      const { list, errors } = await candidatesFor(db, wanted, product ? products.filter((p) => p.id !== product.id) : products);
      if (product) {
        const current = fromProduct(product);
        const better = current ? cheaperThan(current, wanted, list.filter((c) => c.kind === "store"), mode) : null;
        return { itemId: row.id, wanted, current, pick: better, alternatives: [], reason: better ? "Sale bastante menos que el que comprás" : null, errors };
      }
      const res = pickFor(wanted, list, mode, r.store);
      return { itemId: row.id, wanted, current: null, ...res, errors };
    } catch (e) {
      return { itemId: row.id, wanted, current: null, pick: null, alternatives: [], reason: null, errors: [e instanceof Error ? e.message : "No se pudo buscar"] };
    }
  });
}

/**
 * Guarda lo elegido: vincula cada renglón a su producto (creándolo, ya vinculado a los súper y marcado
 * "todos los meses", si es nuevo) y trae los precios de hoy.
 */
export async function applyPicks(db: Db, listId: string, picks: { itemId: string; candidate: Candidate }[], today: ISODate) {
  const started = Date.now();
  const rows = await db.select().from(s.homeListItems).where(and(eq(s.homeListItems.listId, listId), inArray(s.homeListItems.id, picks.map((p) => p.itemId))));
  const products = await listProducts(db);
  const byId = new Map(products.map((p) => [p.id, p]));
  const byEan = new Map(products.filter((p) => p.ean).map((p) => [p.ean!, p]));
  const created: string[] = [];
  let linked = 0;
  for (const { itemId, candidate: c } of picks) {
    const row = rows.find((r) => r.id === itemId);
    if (!row) continue;
    const old = row.productId ? byId.get(row.productId) ?? null : null;
    const wanted = old ? wantedOf(old) : row.name;
    let productId = c.kind === "mine" && c.productId && byId.has(c.productId) ? c.productId : c.ean ? byEan.get(c.ean)?.id ?? null : null;
    let name = productId ? byId.get(productId)!.name : candidateName(c).slice(0, 120);
    if (!productId) {
      const vital = c.hits.vital;
      const p = await createProduct(db, {
        name,
        area: old?.area ?? itemArea({ name: row.name }),
        usualQty: Number(row.qty) || 1,
        monthly: true,
        ean: c.ean,
        coopeCode: c.hits.coope?.code ?? null,
        vitalSku: vital?.code ?? null,
        vitalPackUnits: vital?.packUnits ?? null,
        imageUrl: c.imageUrl,
        wanted,
      });
      productId = p.id;
      name = p.name;
      created.push(p.id);
      // Precios de lo que ya trajo la búsqueda (Carrefour sale del catálogo SEPA por código de barras).
      for (const st of ["coope", "vital"] as const) {
        const h = c.hits[st];
        const price = h && hitToPrice(h, today);
        if (price) await savePrice(db, p.id, price);
      }
    } else if (!byId.get(productId)!.wanted) {
      await updateProduct(db, productId, { wanted, monthly: true });
    }
    // Si reemplaza a otro que venía todos los meses, ese deja de venir.
    if (old && old.id !== productId && old.monthly) await updateProduct(db, old.id, { monthly: false });
    await updateItem(db, row.id, { productId, name });
    linked++;
  }
  // Vincula los nuevos con los otros súper por código de barras (sin pasarse de tiempo; el resto lo hace la actualización diaria).
  if (created.length) {
    const fresh = (await listProducts(db)).filter((p) => created.includes(p.id));
    await pool(fresh, 3, async (p) => {
      if (Date.now() - started > 35_000) return;
      await refreshProduct(db, p, today).catch(() => null);
    });
  }
  return { linked, created: created.length };
}

