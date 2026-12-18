import type { Db } from "@/lib/data/db-type";
import type { ISODate } from "@/types/finance";
import { linkedProducts, replaceStoreCatalog, savePrice, updateProduct } from "@/lib/data/home";
import { getSettings, saveSettings } from "@/lib/data/repository";
import { carrefourImageByEan, coopeByEan, coopePrice, hitToPrice, StoreLockedError, vitalByEan, vitalPrice } from "./stores";
import { CARREFOUR_BAHIA, SEPA_PACKAGE, extractSepaStore, latestResource } from "./sepa";
import type { HomeProduct } from "./types";

export interface HomePricesSync {
  at: string;
  /** Productos con precio actualizado en la Coope y en Vital. */
  coope: number;
  vital: number;
  /** Fecha de los datos de Carrefour (SEPA) y cuántos productos trae la sucursal. */
  carrefourDate: ISODate | null;
  carrefourCount: number;
  /** Archivo de SEPA ya procesado (para no bajarlo dos veces). */
  sepaModified: string | null;
  errors: string[];
}

const msg = (e: unknown) => (e instanceof Error ? e.message : String(e)).slice(0, 160);

/**
 * Busca el precio de hoy de un producto en la Coope y en Vital. Si el producto tiene código de barras
 * y todavía no está vinculado a alguno de los dos, lo vincula solo.
 */
export async function refreshProduct(db: Db, p: HomeProduct, today: ISODate): Promise<{ coope: boolean; vital: boolean; errors: string[] }> {
  const errors: string[] = [];
  const out = { coope: false, vital: false };
  const link: Partial<{ coopeCode: string; vitalSku: string; vitalPackUnits: number | null; imageUrl: string }> = {};
  const images: string[] = [];
  try {
    const hit = p.coopeCode ? await coopePrice(p.coopeCode) : p.ean ? await coopeByEan(p.ean) : null;
    const price = hit && hitToPrice(hit, today);
    if (hit && !p.coopeCode) link.coopeCode = hit.code;
    if (hit?.imageUrl) images.push(hit.imageUrl);
    if (price) {
      await savePrice(db, p.id, price);
      out.coope = true;
    }
  } catch (e) {
    errors.push(`Coope (${p.name}): ${msg(e)}`);
  }
  try {
    const hit = p.vitalSku ? await vitalPrice(p.vitalSku, p.ean, p.name) : p.ean ? await vitalByEan(p.ean) : null;
    const price = hit && hitToPrice(hit, today);
    if (hit && !p.vitalSku) link.vitalSku = hit.code;
    if (hit?.imageUrl) images.unshift(hit.imageUrl);
    if (hit && hit.packUnits !== p.vitalPackUnits) link.vitalPackUnits = hit.packUnits;
    if (price) {
      await savePrice(db, p.id, price);
      out.vital = true;
    }
  } catch (e) {
    // Si Vital cerró el acceso, un solo aviso general (sin el producto) para que no se repita por cada uno.
    errors.push(e instanceof StoreLockedError ? `Vital: ${e.message}` : `Vital (${p.name}): ${msg(e)}`);
  }
  // Foto: la de Vital (viene chica), si no la de la Coope, si no la de Carrefour por código de barras.
  // Se queda la que ya tenía mientras siga en alguno de los súper.
  if (images.length && !images.includes(p.imageUrl ?? "")) link.imageUrl = images[0];
  else if (!images.length && !p.imageUrl && p.ean) {
    const img = await carrefourImageByEan(p.ean).catch(() => null);
    if (img) link.imageUrl = img;
  }
  if (Object.keys(link).length) await updateProduct(db, p.id, link);
  return { ...out, errors };
}

/** Baja el archivo del día de SEPA y se queda con los precios de Carrefour Bahía Blanca. */
export async function syncCarrefourSepa(db: Db, prev: HomePricesSync | null, opts: { force?: boolean } = {}) {
  const pkgRes = await fetch(SEPA_PACKAGE, { signal: AbortSignal.timeout(20_000), cache: "no-store" });
  if (!pkgRes.ok) throw new Error(`SEPA respondió ${pkgRes.status}`);
  const latest = latestResource(await pkgRes.json());
  if (!latest) throw new Error("SEPA no publicó archivos.");
  if (!opts.force && prev?.sepaModified === latest.modified && prev.carrefourCount > 0) return { skipped: true as const, date: prev.carrefourDate, count: prev.carrefourCount, modified: latest.modified };
  const res = await fetch(latest.url, { signal: AbortSignal.timeout(270_000), cache: "no-store" });
  if (!res.ok || !res.body) throw new Error(`El archivo de SEPA respondió ${res.status}`);
  const { date, rows } = await extractSepaStore(res.body, CARREFOUR_BAHIA);
  if (!rows.length || !date) throw new Error(`SEPA no trae precios de ${CARREFOUR_BAHIA.label} en este archivo.`);
  const count = await replaceStoreCatalog(db, "carrefour", date, rows);
  // Historial: el precio del día de los productos vinculados por código de barras.
  const byEan = new Map(rows.map((r) => [r.ean, r]));
  const linked = (await linkedProducts(db)).filter((p) => p.ean && byEan.has(p.ean));
  for (const p of linked) {
    const r = byEan.get(p.ean!)!;
    await savePrice(db, p.id, { store: "carrefour", date, priceCents: r.priceCents, promoCents: r.promoCents, promoLabel: r.promoLabel });
  }
  return { skipped: false as const, date, count, modified: latest.modified };
}

/** Actualiza todo: Coope y Vital de los productos vinculados, y Carrefour Bahía desde SEPA. */
export async function refreshHomePrices(db: Db, today: ISODate, opts: { sepa?: boolean; forceSepa?: boolean } = {}): Promise<HomePricesSync> {
  const settings = await getSettings(db);
  const prev = settings.homePricesSync;
  const errors: string[] = [];
  let coope = 0;
  let vital = 0;
  const products = await linkedProducts(db);
  // De a 3 para no cargar las tiendas.
  for (let i = 0; i < products.length; i += 3) {
    const results = await Promise.all(products.slice(i, i + 3).map((p) => refreshProduct(db, p, today)));
    for (const r of results) {
      if (r.coope) coope++;
      if (r.vital) vital++;
      for (const err of r.errors) if (!errors.includes(err)) errors.push(err);
    }
  }
  let carrefourDate = prev?.carrefourDate ?? null;
  let carrefourCount = prev?.carrefourCount ?? 0;
  let sepaModified = prev?.sepaModified ?? null;
  if (opts.sepa !== false) {
    try {
      const r = await syncCarrefourSepa(db, prev, { force: opts.forceSepa });
      carrefourDate = r.date;
      carrefourCount = r.count;
      sepaModified = r.modified;
    } catch (e) {
      errors.push(`Carrefour (SEPA): ${msg(e)}`);
    }
  }
  const sync: HomePricesSync = { at: new Date().toISOString(), coope, vital, carrefourDate, carrefourCount, sepaModified, errors: errors.slice(0, 10) };
  await saveSettings(db, { homePricesSync: sync });
  return sync;
}
