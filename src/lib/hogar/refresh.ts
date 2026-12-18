import type { Db } from "@/lib/data/db-type";
import type { ISODate } from "@/types/finance";
import { linkedProducts, replaceStoreCatalog, savePrice, updateProduct } from "@/lib/data/home";
import { getSettings, saveSettings } from "@/lib/data/repository";
import { coopeByEan, coopePrice, hitToPrice, storeImageByEan } from "./stores";
import { SEPA_BRANCH, SEPA_PACKAGE, extractSepaStores, latestResource } from "./sepa";
import { SEPA_STORES, STORE_LABEL, type HomeProduct, type SepaStore } from "./types";

export interface HomePricesSync {
  at: string;
  /** Productos con precio actualizado en la Coope. */
  coope: number;
  /** Fecha de los datos de SEPA y cuántos productos trae la sucursal de Bahía de cada súper. */
  carrefourDate: ISODate | null;
  carrefourCount: number;
  masDate?: ISODate | null;
  masCount?: number;
  /** Archivo de SEPA ya procesado (para no bajarlo dos veces). */
  sepaModified: string | null;
  errors: string[];
}

const msg = (e: unknown) => (e instanceof Error ? e.message : String(e)).slice(0, 160);

/**
 * Busca el precio de hoy de un producto en la Coope. Si el producto tiene código de barras y todavía
 * no está vinculado, lo vincula solo. (Carrefour y ChangoMás salen del catálogo SEPA, por código de barras.)
 */
export async function refreshProduct(db: Db, p: HomeProduct, today: ISODate): Promise<{ coope: boolean; errors: string[] }> {
  const errors: string[] = [];
  let coope = false;
  const link: Partial<{ coopeCode: string; imageUrl: string }> = {};
  let image: string | null = null;
  try {
    const hit = p.coopeCode ? await coopePrice(p.coopeCode) : p.ean ? await coopeByEan(p.ean) : null;
    const price = hit && hitToPrice(hit, today);
    if (hit && !p.coopeCode) link.coopeCode = hit.code;
    image = hit?.imageUrl ?? null;
    if (price) {
      await savePrice(db, p.id, price);
      coope = true;
    }
  } catch (e) {
    errors.push(`Coope (${p.name}): ${msg(e)}`);
  }
  // Foto: la que ya tenía; si no, la de la Coope; si no, la de ChangoMás o Carrefour por código de barras.
  if (!p.imageUrl) {
    let img = image;
    if (!img && p.ean) img = (await storeImageByEan("mas", p.ean).catch(() => null)) ?? (await storeImageByEan("carrefour", p.ean).catch(() => null));
    if (img) link.imageUrl = img;
  }
  if (Object.keys(link).length) await updateProduct(db, p.id, link);
  return { coope, errors };
}

export interface SepaSyncResult {
  skipped: boolean;
  modified: string;
  /** Por súper: fecha de los datos y productos de la sucursal (null si el archivo no la trajo). */
  stores: Partial<Record<SepaStore, { date: ISODate; count: number }>>;
  errors: string[];
}

/** Baja el archivo del día de SEPA y se queda con los precios de Carrefour y ChangoMás de Bahía Blanca. */
export async function syncSepa(db: Db, prev: HomePricesSync | null, opts: { force?: boolean } = {}): Promise<SepaSyncResult> {
  const pkgRes = await fetch(SEPA_PACKAGE, { signal: AbortSignal.timeout(20_000), cache: "no-store" });
  if (!pkgRes.ok) throw new Error(`SEPA respondió ${pkgRes.status}`);
  const latest = latestResource(await pkgRes.json());
  if (!latest) throw new Error("SEPA no publicó archivos.");
  if (!opts.force && prev?.sepaModified === latest.modified && prev.carrefourCount > 0 && (prev.masCount ?? 0) > 0) {
    const stores: SepaSyncResult["stores"] = {};
    if (prev.carrefourDate) stores.carrefour = { date: prev.carrefourDate, count: prev.carrefourCount };
    if (prev.masDate) stores.mas = { date: prev.masDate, count: prev.masCount ?? 0 };
    return { skipped: true, modified: latest.modified, stores, errors: [] };
  }
  const res = await fetch(latest.url, { signal: AbortSignal.timeout(270_000), cache: "no-store" });
  if (!res.ok || !res.body) throw new Error(`El archivo de SEPA respondió ${res.status}`);
  const { date, rows } = await extractSepaStores(res.body, SEPA_STORES.map((st) => SEPA_BRANCH[st]));
  const out: SepaSyncResult = { skipped: false, modified: latest.modified, stores: {}, errors: [] };
  const linked = await linkedProducts(db);
  for (const [i, store] of SEPA_STORES.entries()) {
    const storeRows = rows[i];
    if (!storeRows.length || !date) {
      out.errors.push(`${STORE_LABEL[store]} (SEPA): no trae precios de ${SEPA_BRANCH[store].label} en este archivo.`);
      continue;
    }
    const count = await replaceStoreCatalog(db, store, date, storeRows);
    out.stores[store] = { date, count };
    // Historial: el precio del día de los productos vinculados por código de barras.
    const byEan = new Map(storeRows.map((r) => [r.ean, r]));
    for (const p of linked) {
      const r = p.ean ? byEan.get(p.ean) : undefined;
      if (r) await savePrice(db, p.id, { store, date, priceCents: r.priceCents, promoCents: r.promoCents, promoLabel: r.promoLabel });
    }
  }
  return out;
}

/** Actualiza todo: la Coope de los productos vinculados, y Carrefour y ChangoMás Bahía desde SEPA. */
export async function refreshHomePrices(db: Db, today: ISODate, opts: { sepa?: boolean; forceSepa?: boolean } = {}): Promise<HomePricesSync> {
  const settings = await getSettings(db);
  const prev = settings.homePricesSync;
  const errors: string[] = [];
  let coope = 0;
  const products = await linkedProducts(db);
  // De a 3 para no cargar la tienda.
  for (let i = 0; i < products.length; i += 3) {
    const results = await Promise.all(products.slice(i, i + 3).map((p) => refreshProduct(db, p, today)));
    for (const r of results) {
      if (r.coope) coope++;
      for (const err of r.errors) if (!errors.includes(err)) errors.push(err);
    }
  }
  let carrefourDate = prev?.carrefourDate ?? null;
  let carrefourCount = prev?.carrefourCount ?? 0;
  let masDate = prev?.masDate ?? null;
  let masCount = prev?.masCount ?? 0;
  let sepaModified = prev?.sepaModified ?? null;
  if (opts.sepa !== false) {
    try {
      const r = await syncSepa(db, prev, { force: opts.forceSepa });
      if (r.stores.carrefour) ({ date: carrefourDate, count: carrefourCount } = r.stores.carrefour);
      if (r.stores.mas) ({ date: masDate, count: masCount } = r.stores.mas);
      sepaModified = r.modified;
      errors.push(...r.errors);
    } catch (e) {
      errors.push(`SEPA (Carrefour y ChangoMás): ${msg(e)}`);
    }
  }
  const sync: HomePricesSync = { at: new Date().toISOString(), coope, carrefourDate, carrefourCount, masDate, masCount, sepaModified, errors: errors.slice(0, 10) };
  await saveSettings(db, { homePricesSync: sync });
  return sync;
}
