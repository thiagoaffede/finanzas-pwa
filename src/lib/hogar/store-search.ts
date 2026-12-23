import type { Db } from "@/lib/data/db-type";
import { searchStoreCatalog } from "@/lib/data/home";
import { coopeSearch, coopeSearchAll, storeImages, type StoreHit } from "./stores";
import { STORE_LABEL, type SepaStore } from "./types";

export interface StoreResults {
  coope: StoreHit[];
  mas: StoreHit[];
  carrefour: StoreHit[];
  errors: string[];
}

/** Busca en los tres súper: la Coope en vivo; ChangoMás y Carrefour Bahía en el catálogo SEPA del día. */
export async function searchStores(db: Db, q: string, opts: { limit?: number; images?: boolean; all?: boolean } = {}): Promise<StoreResults> {
  /** `all`: la ventana de búsqueda, que muestra todo lo que hay y filtra en el celu. */
  const limit = opts.all ? 500 : (opts.limit ?? 10);
  const errors: string[] = [];
  const fromSepa = async (store: SepaStore): Promise<StoreHit[]> => {
    const [rows, pics] = await Promise.all([
      searchStoreCatalog(db, store, q, limit).catch(() => (errors.push(`${STORE_LABEL[store]}: no se pudo leer el catálogo`), [])),
      // Fotos de la tienda online (SEPA no trae); si falla, sin foto.
      opts.images === false ? Promise.resolve(new Map<string, string>()) : (opts.all ? storeImages(store, q, 50, 4) : storeImages(store, q)).catch(() => new Map<string, string>()),
    ]);
    return rows.map((r) => ({
      store,
      code: r.ean,
      name: r.name,
      brand: r.brand,
      ean: r.ean,
      priceCents: r.priceCents,
      promoCents: r.promoCents,
      promoLabel: r.promoLabel,
      imageUrl: pics.get(r.ean) ?? null,
    }));
  };
  const [coope, mas, carrefour] = await Promise.all([
    (opts.all ? coopeSearchAll(q) : coopeSearch(q, limit)).catch((e) => (errors.push(`La Coope: ${e instanceof Error ? e.message : "no respondió"}`), [] as StoreHit[])),
    fromSepa("mas"),
    fromSepa("carrefour"),
  ]);
  return { coope, mas, carrefour, errors };
}
