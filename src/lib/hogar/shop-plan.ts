import { PICK_MODES, type PickMode } from "./autopick";
import { lineCost, cheapest, type LineCost } from "./compare";
import { guessArea } from "./search";
import { BASICS_SOLO } from "./templates";
import { AREAS, STORES, type Area, type HomeListItem, type HomeProduct, type Store } from "./types";

/**
 * Cómo pensás hacer la compra del mes: qué tan "de marca" elegir los productos y en qué súper comprar cada cosa.
 * Se guarda en la lista y la del mes siguiente arranca igual.
 */
export const STRATEGIES = ["barato", "un-super", "rubro"] as const;
export type Strategy = (typeof STRATEGIES)[number];
export const STRATEGY_LABEL: Record<Strategy, string> = { barato: "Lo más barato", "un-super": "Un solo súper", rubro: "Por rubro" };
export const STRATEGY_HINT: Record<Strategy, string> = {
  barato: "Cada cosa en el súper donde sale menos.",
  "un-super": "Todo en el mismo súper, una sola vuelta.",
  rubro: "Por ejemplo, almacén en uno y limpieza en otro.",
};

export interface ShopPlan {
  mode: PickMode;
  strategy: Strategy;
  /** Un solo súper: cuál (null = el más barato de los que tienen todo). */
  store: Store | null;
  /** Por rubro: dónde comprar cada uno (lo que falta, el más conveniente). */
  areaStores: Partial<Record<Area, Store>>;
}

export const DEFAULT_PLAN: ShopPlan = { mode: "equilibrado", strategy: "barato", store: null, areaStores: {} };

const isStore = (v: unknown): v is Store => typeof v === "string" && (STORES as readonly string[]).includes(v);

/** Lee el plan guardado (si falta algo o está mal, va lo de siempre). */
export function parsePlan(raw: unknown): ShopPlan {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const areaStores: Partial<Record<Area, Store>> = {};
  if (r.areaStores && typeof r.areaStores === "object")
    for (const [a, s] of Object.entries(r.areaStores as Record<string, unknown>)) if ((AREAS as readonly string[]).includes(a) && isStore(s)) areaStores[a as Area] = s;
  return {
    mode: (PICK_MODES as readonly string[]).includes(r.mode as string) ? (r.mode as PickMode) : DEFAULT_PLAN.mode,
    strategy: (STRATEGIES as readonly string[]).includes(r.strategy as string) ? (r.strategy as Strategy) : DEFAULT_PLAN.strategy,
    store: isStore(r.store) ? r.store : null,
    areaStores,
  };
}

const PRESET_AREA = new Map<string, Area>(BASICS_SOLO.map((b) => [b.name.trim().toLowerCase(), b.area]));

/** Rubro de un renglón: el del producto; si no tiene, el de la lista prearmada o el que sugiere el nombre. */
export function itemArea(item: Pick<HomeListItem, "name">, product?: HomeProduct | null): Area {
  return product?.area ?? PRESET_AREA.get(item.name.trim().toLowerCase()) ?? guessArea(item.name);
}

export interface PlanLine {
  item: HomeListItem;
  product: HomeProduct | null;
  area: Area;
}

/** Súper más barato para un grupo de renglones: entre los que tienen todo; si ninguno, el que tiene más. */
export function bestStoreFor(lines: PlanLine[]): Store | null {
  const priced = lines.filter((l) => l.product && Object.keys(l.product.prices).length);
  if (!priced.length) return null;
  let best: { store: Store; missing: number; cents: number } | null = null;
  for (const s of STORES) {
    let missing = 0;
    let cents = 0;
    for (const l of priced) {
      const c = lineCost(l.product!, s, l.item.qty);
      if (c) cents += c.cents;
      else missing++;
    }
    if (missing === priced.length) continue;
    if (!best || missing < best.missing || (missing === best.missing && cents < best.cents)) best = { store: s, missing, cents };
  }
  return best?.store ?? null;
}

/** Por rubro: lo que elegiste, y para el resto el súper más conveniente para ese rubro. */
export function suggestAreaStores(lines: PlanLine[], chosen: Partial<Record<Area, Store>> = {}): Partial<Record<Area, Store>> {
  const out: Partial<Record<Area, Store>> = {};
  for (const a of AREAS) {
    const ls = lines.filter((l) => l.area === a);
    if (!ls.length) continue;
    const s = chosen[a] ?? bestStoreFor(ls);
    if (s) out[a] = s;
  }
  return out;
}

/** El súper donde conviene comprar un rubro según el plan (null = cada cosa donde sale menos). */
export function targetStore(plan: ShopPlan, area: Area, ctx: { oneStore: Store | null; areaStores: Partial<Record<Area, Store>> }): Store | null {
  if (plan.strategy === "un-super") return plan.store ?? ctx.oneStore;
  if (plan.strategy === "rubro") return ctx.areaStores[area] ?? null;
  return null;
}

export interface Assigned extends PlanLine {
  /** Dónde se compra (null = todavía sin precio o sin elegir). */
  store: Store | null;
  cost: LineCost | null;
  /** El súper del plan no lo tiene: va donde sale menos. */
  moved: boolean;
}

export interface PlanResult {
  lines: Assigned[];
  oneStore: Store | null;
  areaStores: Partial<Record<Area, Store>>;
  /** Total por súper y cuántos renglones van a cada uno. */
  byStore: Record<Store, { cents: number; count: number }>;
  total: number;
}

/** Reparte la lista entre los súper según el plan. */
export function applyPlan(lines: PlanLine[], plan: ShopPlan): PlanResult {
  const oneStore = plan.store ?? bestStoreFor(lines);
  const areaStores = suggestAreaStores(lines, plan.areaStores);
  const byStore = Object.fromEntries(STORES.map((s) => [s, { cents: 0, count: 0 }])) as PlanResult["byStore"];
  let total = 0;
  const out: Assigned[] = lines.map((l) => {
    if (!l.product) return { ...l, store: null, cost: null, moved: false };
    const target = targetStore(plan, l.area, { oneStore, areaStores });
    const there = target ? lineCost(l.product, target, l.item.qty) : null;
    const cost = there ?? cheapest(l.product, l.item.qty);
    if (cost) {
      byStore[cost.store].cents += cost.cents;
      byStore[cost.store].count += 1;
      total += cost.cents;
    }
    return { ...l, store: cost?.store ?? null, cost, moved: Boolean(target && !there && cost) };
  });
  return { lines: out, oneStore, areaStores, byStore, total };
}
