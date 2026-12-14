import { json } from "@/lib/api";
import { requireDb } from "@/lib/api-db";
import { searchStoreCatalog } from "@/lib/data/home";
import { carrefourImages, coopeSearch, vitalSearch, type StoreHit } from "@/lib/hogar/stores";

/** Busca un producto en los tres súper para vincularlo (Coope y Vital en vivo; Carrefour en el catálogo SEPA del día). */
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams.get("q")?.trim() ?? "";
  if (q.length < 2) return json({ coope: [], vital: [], carrefour: [], errors: [] });
  const { db, res } = requireDb();
  if (!db) return res;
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
    safe("La Coope", coopeSearch(q, 10)),
    safe("Vital", vitalSearch(q, 10)),
    searchStoreCatalog(db, "carrefour", q, 10),
    // Fotos de la tienda online de Carrefour (SEPA no trae); si falla, sin foto.
    carrefourImages(q).catch(() => new Map<string, string>()),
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
  return json({ coope, vital, carrefour, errors });
}
