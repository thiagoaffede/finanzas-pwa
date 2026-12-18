import type { SearchOption } from "./search";
import { tidyName } from "./search";
import type { StoreHit } from "./stores";
import { STORES, type HomeProduct, type Store } from "./types";

/**
 * "Elegir por mí": para un renglón de la lista (por ejemplo "Yerba 1 kg") elige qué producto comprar entre
 * lo que hay en los súper. Mira tres cosas: que sea lo que pediste (nombre y tamaño), el precio por kilo,
 * litro o unidad, y la marca según el modo.
 */

export const PICK_MODES = ["equilibrado", "economico", "primeras"] as const;
export type PickMode = (typeof PICK_MODES)[number];
export const PICK_MODE_LABEL: Record<PickMode, string> = { equilibrado: "Equilibrado", economico: "Lo más barato", primeras: "Primeras marcas" };
export const PICK_MODE_HINT: Record<PickMode, string> = {
  equilibrado: "Marcas conocidas al mejor precio por kg o litro.",
  economico: "Lo más barato por kg o litro, de cualquier marca.",
  primeras: "Marcas líderes aunque salgan más caras.",
};

// ─── Texto ──────────────────────────────────────────────────────────────────
export const normText = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();

const STOP = new Set(["de", "del", "la", "las", "el", "los", "en", "para", "con", "sin", "x", "y", "a", "al", "por"]);

/** Singular aproximado, para que "huevos" y "huevo" o "bolsas" y "bolsa" coincidan. */
const stem = (w: string) => (w.length > 3 && w.endsWith("s") ? w.slice(0, -1) : w);

const SIZE_RE = /(\d+(?:[.,]\d+)?)\s*(kgs?|kilos?|grs?|gramos|g|lts?|litros?|l|ml|cc|cm3|cm³|u|un|uni|unid|unidades)(?![a-z])/g;

/** Palabras que importan de un nombre, sin el tamaño. */
export function keywords(name: string): string[] {
  return normText(name)
    .replace(SIZE_RE, " ")
    .replace(/\bx\s*\d+\b/g, " ")
    .split(/[^a-z0-9ñ]+/)
    .filter((w) => w && !STOP.has(w) && !/^\d+$/.test(w))
    .map(stem);
}

export interface Size {
  /** Gramos, mililitros o unidades. */
  amount: number;
  kind: "g" | "ml" | "u";
}

/**
 * Tamaño que dice el nombre: "Yerba 1 kg" → 1000 g, "Aceite 1,5 L" → 1500 ml, "Huevos x12" → 12 u,
 * "Agua 6 x 2 L" → 12000 ml. Null si no dice.
 */
export function parseSize(name: string): Size | null {
  const t = normText(name);
  let last: Size | null = null;
  let lastIdx = -1;
  for (const m of t.matchAll(SIZE_RE)) {
    const n = Number(m[1].replace(",", "."));
    if (!(n > 0)) continue;
    const u = m[2];
    if (/^(kg|kgs|kilo|kilos)$/.test(u)) last = { amount: n * 1000, kind: "g" };
    else if (/^(g|gr|grs|gramos)$/.test(u)) last = { amount: n, kind: "g" };
    else if (/^(l|lt|lts|litro|litros)$/.test(u)) last = { amount: n * 1000, kind: "ml" };
    else if (/^(ml|cc|cm3|cm³)$/.test(u)) last = { amount: n, kind: "ml" };
    else last = { amount: n, kind: "u" };
    lastIdx = m.index ?? -1;
  }
  if (last && last.kind !== "u" && lastIdx >= 0) {
    // "6 x 2 L" o "pack x 6 ... 2 L": se multiplica por la cantidad del pack.
    const before = t.slice(0, lastIdx);
    const pack = /(\d+)\s*x\s*$/.exec(before) ?? /\bx\s*(\d+)\s*(?:u|un|unid|unidades)?\b/.exec(before);
    if (pack && Number(pack[1]) > 1 && Number(pack[1]) <= 48) last = { ...last, amount: last.amount * Number(pack[1]) };
    return last;
  }
  if (last) return last;
  const x = /\bx\s*(\d+)\b/.exec(t);
  return x && Number(x[1]) > 1 ? { amount: Number(x[1]), kind: "u" } : null;
}

export function sizeLabel(s: Size | null): string | null {
  if (!s) return null;
  if (s.kind === "u") return `${s.amount} u.`;
  const big = s.amount >= 1000;
  const n = big ? s.amount / 1000 : s.amount;
  const num = Number.isInteger(n) ? String(n) : n.toLocaleString("es-AR", { maximumFractionDigits: 2 });
  return `${num} ${s.kind === "g" ? (big ? "kg" : "g") : big ? "L" : "ml"}`;
}

/** Palabras que, adelante de lo que pediste, lo convierten en otro producto. */
const OTHER_THING = new Set(["dulce", "postre", "yogur", "galletita", "alfajor", "helado", "flan", "bizcochuelo", "budin", "torta", "salsa", "sopa", "caldo", "crema", "bebida", "jugo", "barrita", "cereal", "harina", "fideo", "pan", "queso", "aceite", "vinagre"].map(stem));

/**
 * Qué tanto el producto es lo que pediste: 0 si no tiene nada que ver. La primera palabra de lo que pediste
 * ("leche", "yerba") tiene que estar al principio del nombre (así "Dulce de leche" no cuenta como leche).
 */
export function relevance(wanted: string, candidate: string): number {
  const want = keywords(wanted);
  if (!want.length) return 0;
  const have = keywords(candidate);
  const at = have.slice(0, 3).indexOf(want[0]);
  if (at < 0) return 0;
  // "Dulce de leche" o "Galletitas de arroz" son otra cosa.
  if (have.slice(0, at).some((w) => OTHER_THING.has(w))) return 0;
  const set = new Set(have);
  return want.filter((w) => set.has(w)).length / want.length;
}

// ─── Marcas ─────────────────────────────────────────────────────────────────
/** Marcas líderes que se consiguen en Bahía (alimentos, limpieza e higiene). */
const LEADING = [
  "la serenisima", "sancor", "ilolay", "milkaut", "tregar", "danone", "casancrem", "mendicrim", "arcor", "bagley", "terrabusi", "granix",
  "lucchetti", "matarazzo", "don vicente", "gallo", "molinos ala", "natura", "cocinero", "lira", "playadito", "taragui", "rosamonte",
  "amanda", "cruz de malta", "union", "la virginia", "cabrales", "nescafe", "dolca", "ledesma", "chango", "fargo", "bimbo", "la salteña",
  "knorr", "hellmann", "hellmanns", "celusal", "dos anclas", "la campagnola", "gomes da costa", "hileret", "villavicencio",
  "villa del sur", "eco de los andes", "magistral", "skip", "ariel", "ace", "vivere", "comfort", "cif", "mr musculo", "procenex",
  "ayudin", "lysoform", "poett", "scotch brite", "mortimer", "elite", "higienol", "sussex", "colgate", "dove", "rexona", "sedal",
  "pantene", "plusbelle", "gillette", "always", "nivea", "quilmes", "coca cola", "manaos", "baggio", "paty", "swift", "egran", "la paulina",
  "la quesera", "cindor", "bc", "mamá cocina", "molto", "gentleman", "pureza", "blancaflor", "morixe", "favorita", "canale", "noel",
  "la parmesana", "marinero", "arlistan", "la morenita", "virulana", "woolite", "drive", "zorro", "ala", "granby", "seven up",
  "pepsi", "sprite", "fanta", "levite", "aquarius", "cagnoli", "paladini", "fela", "lheritier", "veritas", "suave",
  "kolynos", "oral b", "rexona", "axe", "lady speed stick", "lux", "palmolive", "rexona", "head shoulders", "tresemme", "elvive", "maggi", "bimbo", "fargo",
].map(normText);

/** Marcas propias de los súper y segundas marcas baratas. */
const HOUSE = ["marolio", "great value", "precio lider", "carrefour", "vital", "cooperativa", "changomas", "la coope", "maxi", "dia", "check", "hacendado", "consumo", "economica", "best"].map(normText);

const hasWord = (text: string, brand: string) => new RegExp(`(^|[^a-z0-9])${brand.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^a-z0-9]|$)`).test(text);

export type Tier = "lider" | "conocida" | "propia" | "otra";
export const TIER_LABEL: Record<Tier, string> = { lider: "Marca líder", conocida: "Marca conocida", propia: "Marca propia / económica", otra: "Otra marca" };

export function brandTier(name: string, brand: string | null, stores: number): Tier {
  const text = normText(`${brand ?? ""} ${name}`);
  const b = normText(brand ?? "");
  if (LEADING.some((m) => (b && hasWord(b, m)) || hasWord(text, m))) return "lider";
  if (HOUSE.some((m) => (b && hasWord(b, m)) || hasWord(text, m))) return "propia";
  // Si lo venden dos o tres súper, es una marca que anda.
  return stores >= 2 ? "conocida" : "otra";
}

/** Cuánto "pesa" el precio según la marca en cada modo (más bajo = más conveniente). */
const TIER_FACTOR: Record<PickMode, Record<Tier, number>> = {
  economico: { lider: 1, conocida: 1, propia: 1, otra: 1 },
  equilibrado: { lider: 1, conocida: 1.05, propia: 1.12, otra: 1.35 },
  primeras: { lider: 0.55, conocida: 0.85, propia: 1.4, otra: 1.3 },
};

// ─── Candidatos ─────────────────────────────────────────────────────────────
export interface Candidate {
  key: string;
  /** "mine" = ya está en tus productos. */
  kind: "mine" | "store";
  productId: string | null;
  name: string;
  brand: string | null;
  ean: string | null;
  imageUrl: string | null;
  /** Resultados de cada súper (para crear el producto vinculado). Vacío si es tuyo. */
  hits: Partial<Record<Store, StoreHit>>;
  /** Súper donde está y precio de hoy por unidad (promo incluida). */
  prices: Partial<Record<Store, number>>;
  bestCents: number;
  bestStore: Store;
  size: Size | null;
  /** "$4.500 el kg". */
  perLabel: string | null;
  tier: Tier;
  /** Ya lo compraste antes. */
  bought: boolean;
}

const fmt = (cents: number) => `$${Math.round(cents / 100).toLocaleString("es-AR")}`;

function perUnit(cents: number, size: Size | null): { value: number; label: string | null } {
  if (!size) return { value: cents, label: null };
  if (size.kind === "u") return { value: cents / size.amount, label: size.amount > 1 ? `${fmt(cents / size.amount)} c/u` : null };
  return { value: (cents / size.amount) * 1000, label: `${fmt((cents / size.amount) * 1000)} el ${size.kind === "g" ? "kg" : "litro"}` };
}

const eff = (h: StoreHit) => h.promoCents ?? h.priceCents;

export function fromOption(o: SearchOption): Candidate | null {
  const prices: Partial<Record<Store, number>> = {};
  for (const s of STORES) {
    const h = o.hits[s];
    const c = h ? eff(h) : null;
    if (c != null && c > 0) prices[s] = c;
  }
  const stores = Object.keys(prices) as Store[];
  if (!stores.length) return null;
  const bestStore = stores.reduce((a, b) => (prices[b]! < prices[a]! ? b : a));
  const size = parseSize(o.name);
  return {
    key: o.key,
    kind: "store",
    productId: null,
    name: o.name,
    brand: o.brand,
    ean: o.ean,
    imageUrl: o.imageUrl,
    hits: o.hits,
    prices,
    bestCents: prices[bestStore]!,
    bestStore,
    size,
    perLabel: perUnit(prices[bestStore]!, size).label,
    tier: brandTier(o.name, o.brand, stores.length),
    bought: false,
  };
}

export function fromProduct(p: HomeProduct): Candidate | null {
  const prices: Partial<Record<Store, number>> = {};
  for (const s of STORES) {
    const sp = p.prices[s];
    if (sp) prices[s] = sp.promoCents ?? sp.priceCents;
  }
  const stores = Object.keys(prices) as Store[];
  if (!stores.length) return null;
  const bestStore = stores.reduce((a, b) => (prices[b]! < prices[a]! ? b : a));
  const size = parseSize(p.name);
  return {
    key: `mine:${p.id}`,
    kind: "mine",
    productId: p.id,
    name: p.name,
    brand: null,
    ean: p.ean,
    imageUrl: p.imageUrl,
    hits: {},
    prices,
    bestCents: prices[bestStore]!,
    bestStore,
    size,
    perLabel: perUnit(prices[bestStore]!, size).label,
    tier: brandTier(p.name, null, stores.length),
    bought: p.lastPaidCents != null,
  };
}

export interface PickResult {
  pick: Candidate | null;
  /** Otras opciones razonables, de la más conveniente a la menos. */
  alternatives: Candidate[];
  /** Por qué eligió esa, en una línea. */
  reason: string | null;
}

/**
 * Elige el producto para un renglón.
 * - `wanted`: lo que dice la lista ("Yerba 1 kg").
 * - `store`: si vas a comprar eso en un súper fijo (todo en un súper o por rubro), se queda con lo que hay ahí.
 * - Si ya compraste algo que coincide, lo mantiene (salvo que otro salga mucho más barato, ver `cheaperThan`).
 */
export function pickFor(wanted: string, candidates: Candidate[], mode: PickMode, store: Store | null = null): PickResult {
  const target = parseSize(wanted);
  let pool = candidates.filter((c) => relevance(wanted, c.name) >= 0.5);
  // Mejor coincidencia de nombre primero: si hay de las que coinciden en todo, solo esas.
  const best = Math.max(0, ...pool.map((c) => relevance(wanted, c.name)));
  pool = pool.filter((c) => relevance(wanted, c.name) >= best - 0.01);
  if (target) {
    const fits = pool.filter((c) => c.size && c.size.kind === target.kind && c.size.amount / target.amount >= 0.85 && c.size.amount / target.amount <= 1.2);
    if (fits.length) pool = fits;
  }
  if (store) {
    const there = pool.filter((c) => c.prices[store] != null);
    if (there.length) pool = there;
  }
  if (!pool.length) return { pick: null, alternatives: [], reason: null };

  const price = (c: Candidate) => (store && c.prices[store] != null ? c.prices[store]! : c.bestCents);
  // El precio por kg/L/unidad solo se compara si todos dicen su tamaño en la misma medida.
  const kinds = new Set(pool.map((c) => c.size?.kind ?? "none"));
  const comparable = kinds.size === 1 && !kinds.has("none");
  const value = (c: Candidate) => (comparable ? perUnit(price(c), c.size).value : price(c));
  const score = (c: Candidate) => {
    let s = value(c) * TIER_FACTOR[mode][c.tier];
    // Un poco a favor de lo que está en más súper (se puede comprar en cualquiera).
    s *= 1 - 0.03 * (Object.keys(c.prices).length - 1);
    return s;
  };
  const ranked = [...pool].sort((a, b) => score(a) - score(b));
  // Lo que ya compraste gana, salvo que la mejor opción nueva salga 20% menos (en ese caso se sugiere cambiar).
  const mine = ranked.find((c) => c.kind === "mine" && c.bought) ?? ranked.find((c) => c.kind === "mine");
  const top = ranked[0];
  const pick = mine && score(top) >= score(mine) * 0.8 ? mine : top;
  const alternatives = ranked.filter((c) => c !== pick).slice(0, 5);
  const cheapest = ranked.reduce((a, b) => (value(b) < value(a) ? b : a));
  let reason: string;
  if (pick.kind === "mine") reason = pick.bought ? "Es lo que ya comprás" : "Ya lo tenés en tus productos";
  else if (pick === cheapest) reason = comparable ? "El más barato por " + (pick.size!.kind === "u" ? "unidad" : pick.size!.kind === "g" ? "kilo" : "litro") : "El más barato";
  else reason = `${TIER_LABEL[pick.tier]}, buen precio`;
  return { pick, alternatives, reason };
}

/** Para un producto que ya usás: otra opción que sale al menos 15% menos por kg/L/unidad, si hay. */
export function cheaperThan(current: Candidate, wanted: string, candidates: Candidate[], mode: PickMode): Candidate | null {
  const r = pickFor(wanted, candidates.filter((c) => c.key !== current.key && (!c.ean || c.ean !== current.ean)), mode);
  if (!r.pick) return null;
  const v = (c: Candidate) => perUnit(c.bestCents, c.size?.kind === current.size?.kind ? c.size : null).value;
  const sameKind = r.pick.size && current.size && r.pick.size.kind === current.size.kind;
  const a = sameKind ? v(r.pick) : r.pick.bestCents;
  const b = sameKind ? v(current) : current.bestCents;
  return a <= b * 0.85 ? r.pick : null;
}

/** Nombre prolijo para el producto nuevo. */
export const candidateName = (c: Candidate) => tidyName(c.name);
