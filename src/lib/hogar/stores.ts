import type { ISODate } from "@/types/finance";
import type { Store, StorePrice } from "./types";

/**
/**
 * Lectura de precios y fotos de las tiendas online.
 * - La Coope en Casa: API propia, pública y sin usuario (api.lacoopeencasa.coop). No trae código de barras,
 *   pero su buscador encuentra un producto por código de barras.
 * - Carrefour y ChangoMás: el precio de la sucursal de Bahía sale de SEPA (ver sepa.ts), que no trae fotos;
 *   las fotos salen de sus tiendas online (VTEX), por código de barras.
 * - Vital se sacó en dic. 2026: cerró su tienda online al público (todo responde 401 sin usuario).
 * Ninguna está documentada: si cambian, las funciones devuelven error y la app usa el último precio guardado.
 */

const TIMEOUT = 15_000;
const HEADERS = { accept: "application/json", "user-agent": "finanzas-pwa (uso personal)" };

const toCents = (v: unknown): number | null => {
  const n = typeof v === "number" ? v : typeof v === "string" ? Number(v) : NaN;
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) : null;
};

/** Resultado de buscar en un súper, para vincular un producto. */
export interface StoreHit {
  store: Store;
  /** Código del súper (Coope: código interno; Carrefour y ChangoMás: código de barras). */
  code: string;
  name: string;
  brand: string | null;
  ean: string | null;
  priceCents: number | null;
  promoCents: number | null;
  promoLabel: string | null;
  /** Foto del producto en el súper. */
  imageUrl?: string | null;
}

/** Las fotos de VTEX (Carrefour, ChangoMás) se pueden pedir chicas: /arquivos/ids/123/x.jpg → /arquivos/ids/123-160-160/x.jpg */
export function vtexThumb(url: string | null | undefined, size = 160): string | null {
  if (!url || !/^https:\/\//i.test(url)) return null;
  return url.replace(/\/arquivos\/ids\/(\d+)(?:-\d+-\d+)?\//, `/arquivos/ids/$1-${size}-${size}/`).replace(/\?v=\d+$/, "");
}

async function getJson(url: string, init?: RequestInit): Promise<unknown> {
  const res = await fetch(url, { ...init, headers: { ...HEADERS, ...(init?.headers ?? {}) }, signal: AbortSignal.timeout(TIMEOUT), cache: "no-store" });
  if (!res.ok) throw new Error(`${new URL(url).host} respondió ${res.status}`);
  return res.json();
}

// ─── La Coope en Casa ───────────────────────────────────────────────────────
const COOPE = "https://api.lacoopeencasa.coop/api";

type CoopeEnvelope<T> = { estado?: number; mensaje?: string; datos?: T };
function coopeData<T>(raw: unknown): T {
  const env = raw as CoopeEnvelope<T>;
  if (env?.estado !== 1 || env.datos == null) throw new Error(`La Coope: ${env?.mensaje ?? "respuesta inesperada"}`);
  return env.datos;
}

interface CoopeArticle {
  cod_interno: string;
  descripcion: string;
  marca_desc?: string | null;
  precio?: string | null;
  precio_anterior?: string | null;
  existe_promo?: string | boolean | null;
  vigencia_promo?: string | null;
  imagen?: string | null;
}

const coopePromo = (a: CoopeArticle) => a.existe_promo === true || a.existe_promo === "true" || a.existe_promo === "1";

function coopeHit(a: CoopeArticle): StoreHit {
  const price = toCents(a.precio);
  const regular = toCents(a.precio_anterior) ?? price;
  const promo = coopePromo(a) && price != null && regular != null && price < regular;
  return {
    store: "coope",
    code: String(a.cod_interno),
    name: a.descripcion,
    brand: a.marca_desc ?? null,
    ean: null,
    priceCents: regular,
    promoCents: promo ? price : null,
    promoLabel: promo && a.vigencia_promo ? `hasta ${a.vigencia_promo.slice(8, 10)}/${a.vigencia_promo.slice(5, 7)}` : promo ? "promo" : null,
    imageUrl: a.imagen && /^https:\/\//i.test(a.imagen) ? a.imagen : null,
  };
}

/** Busca por nombre (o código de barras) con precios. */
export async function coopeSearch(term: string, limit = 12): Promise<StoreHit[]> {
  return (await coopePage(term, 0)).slice(0, limit);
}

/** Todos los resultados: la Coope los entrega por tandas. */
export async function coopeSearchAll(term: string, maxPages = 8): Promise<StoreHit[]> {
  const out = new Map<string, StoreHit>();
  for (let page = 0; page < maxPages; page++) {
    let hits: StoreHit[];
    try {
      hits = await coopePage(term, page);
    } catch (e) {
      // Si falla una tanda posterior, sirven las que ya llegaron.
      if (page === 0) throw e;
      break;
    }
    const before = out.size;
    for (const h of hits) out.set(h.code, h);
    if (out.size === before) break;
  }
  return [...out.values()];
}

async function coopePage(term: string, page: number): Promise<StoreHit[]> {
  const body = {
    pagina: page,
    filtros: {
      preciomenor: -1, preciomayor: -1, categoria: [], marca: [], tipo_seleccion: "busqueda", tipo_relacion: "busqueda",
      filtros_gramaje: [], filtros_descuento: [], ofertas: false, modificado: false, primer_filtro: "", termino: term,
    },
    orden: 0,
  };
  const raw = await getJson(`${COOPE}/articulos/pagina_busqueda`, { method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json" } });
  const d = coopeData<{ articulos?: CoopeArticle[] }>(raw);
  return (d.articulos ?? []).map(coopeHit);
}

/** El producto que tiene ese código de barras (el buscador lo encuentra con coincidencia exacta). */
export async function coopeByEan(ean: string): Promise<StoreHit | null> {
  const raw = await getJson(`${COOPE}/buscar?q=${encodeURIComponent(ean)}`);
  const d = coopeData<{ producto?: { cod_interno: string; orden_coincidencia?: string }[] }>(raw);
  const exact = (d.producto ?? []).filter((p) => p.orden_coincidencia === "100");
  if (exact.length !== 1) return null;
  const hit = await coopePrice(exact[0].cod_interno);
  return hit ? { ...hit, ean } : null;
}

/** Precio de hoy de un producto de la Coope. */
export async function coopePrice(code: string): Promise<StoreHit | null> {
  const raw = await getJson(`${COOPE}/articulo/detalle?cod_interno=${encodeURIComponent(code)}`);
  const d = coopeData<CoopeArticle | Record<string, never>>(raw);
  if (!("cod_interno" in d)) return null;
  return coopeHit({ ...(d as CoopeArticle), cod_interno: code });
}

export function hitToPrice(h: StoreHit, date: ISODate): StorePrice | null {
  return h.priceCents == null ? null : { store: h.store, date, priceCents: h.priceCents, promoCents: h.promoCents, promoLabel: h.promoLabel };
}

// ─── Fotos de las tiendas online (VTEX) ─────────────────────────────────────
interface VtexProduct {
  items: { ean?: string; images?: { imageUrl?: string }[] }[];
}

const VTEX_SEARCH: Record<"carrefour" | "mas", string> = {
  carrefour: "https://www.carrefour.com.ar/api/io/_v/api/intelligent-search/product_search/",
  mas: "https://www.masonline.com.ar/api/io/_v/api/intelligent-search/product_search/",
};

/** Dígito verificador de un EAN-13 a partir de sus 12 primeros dígitos. */
export function ean13CheckDigit(first12: string): number {
  let sum = 0;
  for (let i = 0; i < 12; i++) sum += Number(first12[i]) * (i % 2 ? 3 : 1);
  return (10 - (sum % 10)) % 10;
}

/**
 * Más Online a veces tiene otro código de barras en la tienda que en la sucursal, pero el nombre de la foto
 * trae el de la sucursal sin el dígito verificador: ".../Mayonesa-Hellmanns-475-G-0779400000607-1.jpg" → 7794000006072.
 */
export function eanFromImageName(url: string): string | null {
  const m = /-0(\d{12})-\d+\.(?:jpe?g|png|webp)$/i.exec(url.split("?")[0]);
  return m ? m[1] + ean13CheckDigit(m[1]) : null;
}

/** Fotos de una tienda online para una búsqueda, por código de barras. */
export async function storeImages(store: "carrefour" | "mas", term: string, limit = 24, pages = 1): Promise<Map<string, string>> {
  const lists = await Promise.all(
    Array.from({ length: pages }, async (_, i) => {
      const url = `${VTEX_SEARCH[store]}?query=${encodeURIComponent(term)}&count=${limit}&page=${i + 1}&locale=es-AR`;
      const req = getJson(url) as Promise<{ products?: VtexProduct[] }>;
      // Con varias páginas, una que falle no tira las fotos de las otras.
      return ((await (i === 0 ? req : req.catch(() => ({ products: [] })))).products ?? []) as VtexProduct[];
    }),
  );
  const out = new Map<string, string>();
  for (const p of lists.flat()) {
    const it = p.items?.[0];
    const full = it?.images?.[0]?.imageUrl;
    const url = vtexThumb(full);
    if (!url) continue;
    if (it?.ean && !out.has(it.ean)) out.set(it.ean, url);
    const fromName = full ? eanFromImageName(full) : null;
    if (fromName && !out.has(fromName)) out.set(fromName, url);
  }
  return out;
}

export async function storeImageByEan(store: "carrefour" | "mas", ean: string): Promise<string | null> {
  return (await storeImages(store, ean, 3)).get(ean) ?? null;
}
