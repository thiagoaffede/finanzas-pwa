import type { StoreHit } from "./stores";
import { STORES, type Area, type Store } from "./types";

/** Un resultado del buscador: el mismo producto (mismo código de barras) junta el precio de cada súper. */
export interface SearchOption {
  key: string;
  name: string;
  brand: string | null;
  ean: string | null;
  hits: Partial<Record<Store, StoreHit>>;
  /** Foto: la de ChangoMás o Carrefour (vienen chicas), si no la de la Coope. */
  imageUrl: string | null;
  /** El precio más bajo entre los súper que lo tienen (promo incluida). */
  bestCents: number | null;
  bestStore: Store | null;
}

const effective = (h: StoreHit) => h.promoCents ?? h.priceCents;

/** SEPA (Carrefour, ChangoMás) manda los nombres en mayúsculas y la Coope a veces en minúsculas: "YERBA PLAYADITO 1 KG" → "Yerba playadito 1 kg". */
export function tidyName(name: string): string {
  const t = name.trim().replace(/\s+/g, " ");
  const low = t === t.toUpperCase() ? t.toLowerCase() : t;
  return low.charAt(0).toUpperCase() + low.slice(1);
}

/**
 * Junta los resultados de los tres súper. ChangoMás y Carrefour traen código de barras, así que se agrupan por ese
 * código; la Coope no lo trae en la búsqueda y va aparte (al elegirla, los otros se vinculan solos después).
 * Primero los que están en más de un súper; después, intercalados, los que están en uno solo.
 */
export function groupHits(results: Partial<Record<Store, StoreHit[]>>, term: string, limit = 12): SearchOption[] {
  const byKey = new Map<string, SearchOption>();
  for (const store of STORES) {
    for (const h of results[store] ?? []) {
      const key = h.ean ? `ean:${h.ean}` : `${store}:${h.code}`;
      const opt = byKey.get(key) ?? { key, name: tidyName(h.name), brand: h.brand, ean: h.ean, hits: {}, imageUrl: null, bestCents: null, bestStore: null };
      if (opt.hits[store]) continue;
      opt.hits[store] = h;
      if (h.imageUrl && (!opt.imageUrl || opt.hits.coope?.imageUrl === opt.imageUrl)) opt.imageUrl = h.imageUrl;
      const c = effective(h);
      if (c != null && (opt.bestCents == null || c < opt.bestCents)) {
        opt.bestCents = c;
        opt.bestStore = store;
      }
      byKey.set(key, opt);
    }
  }
  const words = term.toLowerCase().split(/\s+/).filter(Boolean);
  const score = (o: SearchOption) => words.filter((w) => o.name.toLowerCase().includes(w)).length;
  const sorted = [...byKey.values()].sort((a, b) => score(b) - score(a) || a.name.localeCompare(b.name));
  const multi = sorted.filter((o) => Object.keys(o.hits).length > 1);
  // Los que están en un solo súper se intercalan, para que ninguno tape a los otros.
  const single = STORES.map((st) => sorted.filter((o) => Object.keys(o.hits).length === 1 && o.hits[st]));
  const mixed: SearchOption[] = [];
  for (let i = 0; single.some((l) => i < l.length); i++) for (const l of single) if (l[i]) mixed.push(l[i]);
  return [...multi, ...mixed].slice(0, limit);
}

const AREA_WORDS: [Area, RegExp][] = [
  ["limpieza", /\b(detergente|lavandina|limpiador|desinfectante|suavizante|jab[oó]n (en polvo|l[ií]quido)? ?para (la )?ropa|rollo de cocina|papel de cocina|esponja|trapo|rejilla|bolsas? de residuos|insecticida|cif|procenex|ayud[ií]n|skip|ariel|ala\b)/i],
  ["higiene", /\b(shampoo|champ[uú]|acondicionador|desodorante|crema dental|dent[ií]frico|cepillo dental|papel higi[eé]nico|jab[oó]n de tocador|toallitas|toallas femeninas|afeitar|algod[oó]n|pañales)/i],
  ["bebidas", /\b(gaseosa|agua|jugo|cerveza|vino|soda|coca|sprite|fernet|aperitivo|bebida|energizante)/i],
  ["mascotas", /\b(perro|gato|alimento balanceado|piedras sanitarias)/i],
];

/** Rubro probable por el nombre, para no tener que elegirlo al agregar desde el buscador. */
export function guessArea(name: string): Area {
  for (const [area, re] of AREA_WORDS) if (re.test(name)) return area;
  return "alimentos";
}
