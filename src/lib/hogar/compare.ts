import { STORES, type HomeListItem, type HomeProduct, type Store, type StorePrice } from "./types";

/** Precio que pagarías hoy por unidad: el de la promo si hay, si no el normal. */
export const unitPrice = (p: StorePrice) => p.promoCents ?? p.priceCents;

/**
 * Cuántas unidades te llevás en ese súper: en Vital, si lo comprás por bulto,
 * se redondea para arriba al bulto entero.
 */
export function storeQty(product: Pick<HomeProduct, "vitalByPack" | "vitalPackUnits">, store: Store, qty: number): number {
  if (store === "vital" && product.vitalByPack && product.vitalPackUnits && product.vitalPackUnits > 1) {
    return Math.max(1, Math.ceil(qty / product.vitalPackUnits)) * product.vitalPackUnits;
  }
  return qty;
}

export interface LineCost {
  store: Store;
  units: number;
  cents: number;
  promo: boolean;
}

/** Lo que sale un renglón en un súper (null si ese súper no tiene precio para el producto). */
export function lineCost(product: HomeProduct, store: Store, qty: number): LineCost | null {
  const p = product.prices[store];
  if (!p) return null;
  const units = storeQty(product, store, qty);
  return { store, units, cents: Math.round(unitPrice(p) * units), promo: p.promoCents != null };
}

/**
 * El súper más barato para un renglón: el que te cobra menos por lo que necesitás. En Vital por bulto
 * cuenta el bulto entero (aunque te lleves de más), porque es lo que pagás ese mes.
 */
export function cheapest(product: HomeProduct, qty: number): LineCost | null {
  let best: LineCost | null = null;
  for (const store of STORES) {
    const c = lineCost(product, store, qty);
    if (c && (!best || c.cents < best.cents)) best = c;
  }
  return best;
}

/** Precio estimado por unidad de un renglón: el que pusiste a mano, si no el más barato de los súper, si no el último que pagaste. */
export function itemUnitEstimate(item: Pick<HomeListItem, "estimateCents" | "qty">, product?: HomeProduct | null): number | null {
  if (item.estimateCents != null) return item.estimateCents;
  if (!product) return null;
  const c = cheapest(product, item.qty);
  if (c) return Math.round(c.cents / c.units);
  return product.lastPaidCents;
}

export const itemEstimate = (item: Pick<HomeListItem, "estimateCents" | "qty">, product?: HomeProduct | null) => {
  const u = itemUnitEstimate(item, product);
  return u == null ? null : Math.round(u * item.qty);
};

export interface CartComparison {
  /** Total por súper con los productos que tiene; `missing` = renglones sin precio ahí. */
  byStore: Record<Store, { cents: number; missing: number }>;
  /** Cada cosa en el súper donde está más barata. */
  split: { cents: number; byStore: Record<Store, number>; missing: number };
  /** Súper más barato entre los que tienen todo (null si ninguno tiene todo). */
  best: Store | null;
}

/** Compara la lista en los tres súper. Solo cuenta los renglones vinculados a un producto del catálogo. */
export function compareCart(lines: { qty: number; product: HomeProduct | null }[]): CartComparison {
  const byStore = Object.fromEntries(STORES.map((s) => [s, { cents: 0, missing: 0 }])) as CartComparison["byStore"];
  const split = { cents: 0, byStore: Object.fromEntries(STORES.map((s) => [s, 0])) as Record<Store, number>, missing: 0 };
  for (const { qty, product } of lines) {
    if (!product) continue;
    for (const s of STORES) {
      const c = lineCost(product, s, qty);
      if (c) byStore[s].cents += c.cents;
      else byStore[s].missing += 1;
    }
    const c = cheapest(product, qty);
    if (c) {
      split.cents += c.cents;
      split.byStore[c.store] += 1;
    } else split.missing += 1;
  }
  const complete = STORES.filter((s) => byStore[s].missing === 0 && byStore[s].cents > 0);
  const best = complete.length ? complete.reduce((a, b) => (byStore[b].cents < byStore[a].cents ? b : a)) : null;
  return { byStore, split, best };
}
