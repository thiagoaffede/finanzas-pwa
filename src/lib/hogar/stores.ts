import type { ISODate } from "@/types/finance";
import type { Store, StorePrice } from "./types";

/**
 * Lectura de precios de las tiendas online.
 * - La Coope en Casa: API propia, pública y sin usuario (api.lacoopeencasa.coop). No trae código de barras,
 *   pero su buscador encuentra un producto por código de barras.
 * - Vital: tienda online en VTEX (tiendaonline.vital.com.ar), una sola lista de precios para todo el país.
 * Ninguna está documentada: si cambian, las funciones devuelven error y la app usa el último precio guardado.
 *
 * Desde diciembre de 2026 Vital responde 401 a todas las búsquedas sin usuario (buscador, catálogo y GraphQL):
 * cerró el catálogo público. Cuando pasa, se corta Vital por un rato (no se le pega producto por producto)
 * y se avisa una sola vez; los precios de Vital que ya estaban guardados quedan.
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
  /** Código del súper (Coope: código interno; Vital: id del producto). */
  code: string;
  name: string;
  brand: string | null;
  ean: string | null;
  priceCents: number | null;
  promoCents: number | null;
  promoLabel: string | null;
  /** Vital: unidades por bulto. */
  packUnits: number | null;
  /** Foto del producto en el súper. */
  imageUrl?: string | null;
}

/** Las fotos de VTEX (Vital, Carrefour) se pueden pedir chicas: /arquivos/ids/123/x.jpg → /arquivos/ids/123-160-160/x.jpg */
export function vtexThumb(url: string | null | undefined, size = 160): string | null {
  if (!url || !/^https:\/\//i.test(url)) return null;
  return url.replace(/\/arquivos\/ids\/(\d+)(?:-\d+-\d+)?\//, `/arquivos/ids/$1-${size}-${size}/`).replace(/\?v=\d+$/, "");
}

/** El súper pide iniciar sesión para ver precios (401/403): no tiene sentido reintentar producto por producto. */
export class StoreLockedError extends Error {
  readonly store: Store;
  constructor(store: Store, message: string) {
    super(message);
    this.store = store;
    this.name = "StoreLockedError";
  }
}

async function getJson(url: string, init?: RequestInit): Promise<unknown> {
  const res = await fetch(url, { ...init, headers: { ...HEADERS, ...(init?.headers ?? {}) }, signal: AbortSignal.timeout(TIMEOUT), cache: "no-store" });
  if (res.status === 401 || res.status === 403) throw new HttpAuthError(new URL(url).host, res.status);
  if (!res.ok) throw new Error(`${new URL(url).host} respondió ${res.status}`);
  return res.json();
}

class HttpAuthError extends Error {
  readonly status: number;
  constructor(host: string, status: number) {
    super(`${host} respondió ${status}`);
    this.status = status;
  }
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
    packUnits: null,
    imageUrl: a.imagen && /^https:\/\//i.test(a.imagen) ? a.imagen : null,
  };
}

/** Busca por nombre (o código de barras) con precios. */
export async function coopeSearch(term: string, limit = 12): Promise<StoreHit[]> {
  const body = {
    pagina: 0,
    filtros: {
      preciomenor: -1, preciomayor: -1, categoria: [], marca: [], tipo_seleccion: "busqueda", tipo_relacion: "busqueda",
      filtros_gramaje: [], filtros_descuento: [], ofertas: false, modificado: false, primer_filtro: "", termino: term,
    },
    orden: 0,
  };
  const raw = await getJson(`${COOPE}/articulos/pagina_busqueda`, { method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json" } });
  const d = coopeData<{ articulos?: CoopeArticle[] }>(raw);
  return (d.articulos ?? []).slice(0, limit).map(coopeHit);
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

// ─── Vital (VTEX) ───────────────────────────────────────────────────────────
const VITAL = "https://tiendaonline.vital.com.ar/api/io/_v/api/intelligent-search/product_search/";

interface VtexProduct {
  productId: string;
  productName: string;
  brand?: string;
  items: {
    itemId: string;
    ean?: string;
    unitMultiplier?: number;
    images?: { imageUrl?: string }[];
    sellers: { commertialOffer: { Price: number; ListPrice: number; PriceWithoutDiscount?: number; AvailableQuantity?: number } }[];
  }[];
  specificationGroups?: { specifications?: { name: string; values: string[] }[] }[];
}

function packUnits(p: VtexProduct): number | null {
  for (const g of p.specificationGroups ?? [])
    for (const s of g.specifications ?? [])
      if (s.name === "UxB") {
        const n = Number(/(\d+)/.exec(s.values[0] ?? "")?.[1]);
        if (n > 0) return n;
      }
  const m = p.items[0]?.unitMultiplier;
  return m && m > 1 ? m : null;
}

function vitalHit(p: VtexProduct): StoreHit | null {
  const item = p.items[0];
  const offer = item?.sellers[0]?.commertialOffer;
  if (!item || !offer) return null;
  const price = toCents(offer.Price);
  const regular = toCents(offer.PriceWithoutDiscount) ?? toCents(offer.ListPrice) ?? price;
  const promo = price != null && regular != null && price < regular;
  return {
    store: "vital",
    code: item.itemId,
    name: p.productName.replace(/\s+/g, " ").trim(),
    brand: p.brand ?? null,
    ean: item.ean || null,
    priceCents: regular,
    promoCents: promo ? price : null,
    promoLabel: promo ? "promo" : null,
    packUnits: packUnits(p),
    imageUrl: vtexThumb(item.images?.[0]?.imageUrl),
  };
}

export const VITAL_LOCKED_MESSAGE = "Vital ahora pide iniciar sesión para ver precios; quedan los últimos que había guardados";
/** Cuánto se deja de consultar a Vital después de un 401, para no pegarle con cada producto. */
const VITAL_LOCK_MS = 6 * 60 * 60 * 1000;
let vitalLockedUntil = 0;

/** Para las pruebas. */
export function resetVitalLock() {
  vitalLockedUntil = 0;
}

/** Busca por nombre o por código de barras. */
export async function vitalSearch(term: string, limit = 12): Promise<StoreHit[]> {
  if (Date.now() < vitalLockedUntil) throw new StoreLockedError("vital", VITAL_LOCKED_MESSAGE);
  let raw: { products?: VtexProduct[] };
  try {
    raw = (await getJson(`${VITAL}?query=${encodeURIComponent(term)}&count=${limit}&locale=es-AR`)) as { products?: VtexProduct[] };
  } catch (e) {
    if (e instanceof HttpAuthError) {
      vitalLockedUntil = Date.now() + VITAL_LOCK_MS;
      throw new StoreLockedError("vital", VITAL_LOCKED_MESSAGE);
    }
    throw e;
  }
  return (raw.products ?? []).map(vitalHit).filter((h): h is StoreHit => h != null);
}

export async function vitalByEan(ean: string): Promise<StoreHit | null> {
  return (await vitalSearch(ean, 5)).find((h) => h.ean === ean) ?? null;
}

/** Precio de hoy de un producto de Vital: por código de barras, o por nombre buscando su id. */
export async function vitalPrice(sku: string, ean: string | null, name: string): Promise<StoreHit | null> {
  if (ean) {
    const hit = await vitalByEan(ean);
    if (hit) return hit;
  }
  return (await vitalSearch(name, 20)).find((h) => h.code === sku) ?? null;
}

export function hitToPrice(h: StoreHit, date: ISODate): StorePrice | null {
  return h.priceCents == null ? null : { store: h.store, date, priceCents: h.priceCents, promoCents: h.promoCents, promoLabel: h.promoLabel };
}

// ─── Carrefour (solo fotos) ─────────────────────────────────────────────────
// El precio de Carrefour Bahía sale de SEPA, que no trae fotos; la tienda online sí (con precio nacional, que no se usa).
const CARREFOUR = "https://www.carrefour.com.ar/api/io/_v/api/intelligent-search/product_search/";

/** Fotos de Carrefour para una búsqueda, por código de barras. */
export async function carrefourImages(term: string, limit = 24): Promise<Map<string, string>> {
  const raw = (await getJson(`${CARREFOUR}?query=${encodeURIComponent(term)}&count=${limit}&locale=es-AR`)) as { products?: VtexProduct[] };
  const out = new Map<string, string>();
  for (const p of raw.products ?? []) {
    const it = p.items[0];
    const url = vtexThumb(it?.images?.[0]?.imageUrl);
    if (it?.ean && url) out.set(it.ean, url);
  }
  return out;
}

export async function carrefourImageByEan(ean: string): Promise<string | null> {
  return (await carrefourImages(ean, 3)).get(ean) ?? null;
}
