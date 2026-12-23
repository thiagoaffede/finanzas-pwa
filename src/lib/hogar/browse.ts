import { normText, parseSize, sizeLabel, type Size } from "./autopick";
import type { SearchOption } from "./search";
import { STORES, type Store } from "./types";

/** Filtros y orden de la ventana de búsqueda. Todo se calcula en el celu sobre los resultados ya bajados. */

export const SORTS = ["unit", "price", "name"] as const;
export type Sort = (typeof SORTS)[number];
export const SORT_LABEL: Record<Sort, string> = { unit: "Por kilo o litro", price: "Menor precio", name: "Nombre A-Z" };

export interface Filters {
  /** Súper que no querés ver. */
  hidden: Store[];
  sizes: string[];
  brands: string[];
  offers: boolean;
}
export const NO_FILTERS: Filters = { hidden: [], sizes: [], brands: [], offers: false };

export interface Row {
  opt: SearchOption;
  stores: Store[];
  bestCents: number | null;
  bestStore: Store | null;
  offer: boolean;
  size: Size | null;
  sizeKey: string | null;
  brandKey: string | null;
  /** Precio por kilo, litro o unidad. */
  unitCents: number | null;
}

const NO_BRAND = /^(|sin marca|s\/?m|generico|varios|\d+)$/;

function toRow(opt: SearchOption, hidden: Store[]): Row | null {
  const stores = STORES.filter((s) => opt.hits[s] && !hidden.includes(s));
  if (!stores.length) return null;
  let bestCents: number | null = null;
  let bestStore: Store | null = null;
  let offer = false;
  for (const s of stores) {
    const h = opt.hits[s]!;
    const c = h.promoCents ?? h.priceCents;
    if (h.promoCents != null) offer = true;
    if (c != null && (bestCents == null || c < bestCents)) {
      bestCents = c;
      bestStore = s;
    }
  }
  const size = parseSize(opt.name) ?? STORES.map((s) => opt.hits[s] && parseSize(opt.hits[s]!.name)).find(Boolean) ?? null;
  const brand = normText(STORES.map((s) => opt.hits[s]?.brand?.trim()).find(Boolean) ?? "");
  const unitCents = bestCents != null && size ? Math.round((bestCents * (size.kind === "u" ? 1 : 1000)) / size.amount) : null;
  return { opt, stores, bestCents, bestStore, offer, size, sizeKey: sizeLabel(size), brandKey: NO_BRAND.test(brand) ? null : brand, unitCents };
}

export const unitSuffix = (s: Size) => (s.kind === "g" ? "/kg" : s.kind === "ml" ? "/L" : "c/u");

export interface Facet {
  key: string;
  count: number;
}

/** Cuántos hay de cada súper, tamaño y marca, sobre todos los resultados. */
export function facets(options: SearchOption[]) {
  const rows = options.map((o) => toRow(o, [])!).filter(Boolean);
  const count = (keys: (string | null)[]): Facet[] => {
    const m = new Map<string, number>();
    for (const k of keys) if (k) m.set(k, (m.get(k) ?? 0) + 1);
    return [...m].map(([key, n]) => ({ key, count: n })).sort((a, b) => b.count - a.count || a.key.localeCompare(b.key));
  };
  const amount = new Map(rows.map((r) => [r.sizeKey, r.size ? r.size.amount : 0]));
  return {
    stores: Object.fromEntries(STORES.map((s) => [s, options.filter((o) => o.hits[s]).length])) as Record<Store, number>,
    // Los tamaños más comunes, de chico a grande.
    sizes: count(rows.map((r) => r.sizeKey)).slice(0, 10).sort((a, b) => amount.get(a.key)! - amount.get(b.key)!),
    brands: count(rows.map((r) => r.brandKey)),
  };
}

export function browse(options: SearchOption[], f: Filters, sort: Sort): Row[] {
  const rows = options
    .map((o) => toRow(o, f.hidden))
    .filter((r): r is Row => r != null)
    .filter((r) => (!f.sizes.length || f.sizes.includes(r.sizeKey ?? "")) && (!f.brands.length || f.brands.includes(r.brandKey ?? "")) && (!f.offers || r.offer));
  const last = Number.MAX_SAFE_INTEGER;
  const byName = (a: Row, b: Row) => a.opt.name.localeCompare(b.opt.name, "es");
  if (sort === "name") return rows.sort(byName);
  if (sort === "price") return rows.sort((a, b) => (a.bestCents ?? last) - (b.bestCents ?? last) || byName(a, b));
  // Por kilo y por litro no se comparan entre sí: primero la medida más común en esta búsqueda.
  const kinds = new Map<string, number>();
  for (const r of rows) if (r.size) kinds.set(r.size.kind, (kinds.get(r.size.kind) ?? 0) + 1);
  const rank = (r: Row) => (r.unitCents == null ? last : -kinds.get(r.size!.kind)!);
  return rows.sort((a, b) => rank(a) - rank(b) || (a.unitCents ?? a.bestCents ?? last) - (b.unitCents ?? b.bestCents ?? last) || byName(a, b));
}

/** "Azúcar 1 kg" → "Azúcar": para buscar todos los tamaños (el tamaño se elige con los filtros). */
export function withoutSize(name: string): string {
  const bare = name
    .replace(/(\bx\s*)?\b\d+(?:[.,]\d+)?\s*(kgs?|kilos?|grs?|gramos|g|lts?|litros?|l|ml|cc|unidades|un|u)\b|\bx\s*\d+\b/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
  return bare || name;
}
