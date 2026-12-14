import { json } from "@/lib/api";
import { requireDb } from "@/lib/api-db";
import { addItem, addOwned, getMovingList, listOwned } from "@/lib/data/home";
import { MOVING_TEMPLATE, OWNED_TEMPLATE } from "@/lib/hogar/templates";

const norm = (s: string) => s.trim().toLowerCase();

/** Carga la lista de la mudanza que ya habías definido (lo que ya está, no se repite). */
export async function POST() {
  const { db, res } = requireDb();
  if (!db) return res;
  const list = await getMovingList(db);
  const have = new Set(list.items.map((i) => norm(i.name)));
  let items = 0;
  for (const t of MOVING_TEMPLATE) {
    if (have.has(norm(t.name))) continue;
    await addItem(db, list.id, { name: t.name, room: t.room, priority: t.priority, estimateCents: t.estimateCents, notes: t.notes ?? null, status: "idea" });
    items++;
  }
  const owned = new Set((await listOwned(db)).map((o) => norm(o.name)));
  let ownedAdded = 0;
  for (const o of OWNED_TEMPLATE) {
    if (owned.has(norm(o.name))) continue;
    await addOwned(db, o);
    ownedAdded++;
  }
  return json({ items, owned: ownedAdded });
}
