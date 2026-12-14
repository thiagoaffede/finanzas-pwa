import { formatARS } from "@/lib/finance/money";
import { itemEstimate } from "./compare";
import { STORE_LABEL, STORES, type HomeList, type HomeProduct } from "./types";

interface Alert {
  id: string;
  tone: "bad" | "warn" | "accent" | "good" | "neutral";
  title: string;
  text: string;
  href?: string;
  dismissKey?: string;
}

/**
 * Avisos de Hogar para el tablero: la compra del mes que se pasa del presupuesto, y productos de tu lista
 * que hoy están en promo en algún súper.
 */
export function homeAlerts(list: HomeList | null, products: HomeProduct[]): Alert[] {
  if (!list) return [];
  const byId = new Map(products.map((p) => [p.id, p]));
  const open = list.items.filter((i) => i.status !== "comprado");
  const out: Alert[] = [];
  if (list.budgetCents != null) {
    const spent = list.items.reduce((a, i) => a + (i.status === "comprado" ? i.paidCents ?? 0 : 0), 0);
    const left = open.reduce((a, i) => a + (itemEstimate(i, i.productId ? byId.get(i.productId) : null) ?? 0), 0);
    const over = spent + left - list.budgetCents;
    if (over > 0)
      out.push({
        id: "hogar-presupuesto",
        dismissKey: `hogar-presupuesto-${list.month}-${Math.round(over / 1_000_000)}`,
        tone: "warn",
        title: "La compra del mes se pasa del presupuesto",
        text: `Entre lo comprado y lo que falta, te pasás por ${formatARS(over)} de ${formatARS(list.budgetCents)}.`,
        href: "/hogar",
      });
  }
  const promos: string[] = [];
  for (const i of open) {
    const p = i.productId ? byId.get(i.productId) : null;
    if (!p) continue;
    const s = STORES.find((st) => p.prices[st]?.promoCents != null);
    if (s) promos.push(`${p.name} (${STORE_LABEL[s]})`);
  }
  if (promos.length)
    out.push({
      id: "hogar-promos",
      dismissKey: `hogar-promos-${list.month}-${promos.join("|")}`.slice(0, 200),
      tone: "accent",
      title: promos.length === 1 ? "Algo de tu lista está en promo" : `${promos.length} cosas de tu lista están en promo`,
      text: promos.slice(0, 4).join(", ") + (promos.length > 4 ? ` y ${promos.length - 4} más.` : "."),
      href: "/hogar",
    });
  return out;
}
