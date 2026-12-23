import { json } from "@/lib/api";
import { requireDb } from "@/lib/api-db";
import { searchStores } from "@/lib/hogar/store-search";

/** Busca un producto en los tres súper para vincularlo (Coope en vivo; ChangoMás y Carrefour en el catálogo SEPA del día). */
export async function GET(req: Request) {
  const params = new URL(req.url).searchParams;
  const q = params.get("q")?.trim() ?? "";
  if (q.length < 2) return json({ coope: [], mas: [], carrefour: [], errors: [] });
  const { db, res } = requireDb();
  if (!db) return res;
  return json(await searchStores(db, q, { all: params.get("all") === "1" }));
}
