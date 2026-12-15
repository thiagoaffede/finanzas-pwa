import type { Db } from "@/lib/data/db-type";
import { searchStoreCatalog } from "@/lib/data/home";
import { carrefourImages, coopeSearch, vitalSearch, type StoreHit } from "./stores";

export interface StoreResults {
  coope: StoreHit[];
  vital: StoreHit[];
  carrefour: StoreHit[];
  errors: string[];
}

/** Busca en los tres súper: Coope y Vital en vivo; Carrefour Bahía en el catálogo SEPA del día. */
export async function searchStores(db: Db, q: string, opts: { limit?: number; images?: boolean } = {}): Promise<StoreResults> {
  const limit = opts.limit ?? 10;
  const errors: string[] = [];
  const safe = async (name: string, p: Promise<StoreHit[]>) => {
    try {
      return await p;
    } catch (e) {
      errors.push(`${name}: ${e instanceof Error ? e.message : "no respondió"}`);
      return [];
    }
  };
  const [coope, vital, carrefourRows, carrefourPics] = await Promise.all([
    safe("La Coope", coopeSearch(q, limit)),
    safe("Vital", vitalSearch(q, limit)),
    searchStoreCatalog(db, "carrefour", q, limit).catch(() => (errors.push("Carrefour: no se pudo leer el catálogo"), [])),
    // Fotos de la tienda online de Carrefour (SEPA no trae); si falla, sin foto.
    opts.images === false ? Promise.resolve(new Map<string, string>()) : carrefourImages(q).catch(() => new Map<string, string>()),
  ]);
  const carrefour: StoreHit[] = carrefourRows.map((r) => ({
    store: "carrefour",
    code: r.ean,
    name: r.name,
    brand: r.brand,
    ean: r.ean,
    priceCents: r.priceCents,
    promoCents: r.promoCents,
    promoLabel: r.promoLabel,
    packUnits: null,
    imageUrl: carrefourPics.get(r.ean) ?? null,
  }));
  return { coope, vital, carrefour, errors };
}
