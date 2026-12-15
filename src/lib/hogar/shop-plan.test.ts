import { describe, expect, it } from "vitest";
import { applyPlan, DEFAULT_PLAN, itemArea, parsePlan, type PlanLine } from "./shop-plan";
import type { HomeListItem, HomeProduct, Store } from "./types";

const product = (id: string, area: HomeProduct["area"], prices: Partial<Record<Store, number>>): HomeProduct => ({
  id, name: id, area, usualQty: 1, monthly: true, ean: null, coopeCode: null, vitalSku: null, vitalPackUnits: null, vitalByPack: false,
  imageUrl: null, lastPaidCents: null, notes: null, wanted: null,
  prices: Object.fromEntries(Object.entries(prices).map(([s, c]) => [s, { store: s as Store, date: "2026-12-15", priceCents: c, promoCents: null, promoLabel: null }])),
});
const item = (id: string, productId: string | null, name = id): HomeListItem => ({
  id, listId: "l", productId, name, qty: 1, estimateCents: null, status: "pendiente", room: null, priority: null, link: null, notes: null,
  paidCents: null, store: null, purchasedOn: null, transactionId: null, position: 0,
});
const line = (p: HomeProduct | null, name?: string): PlanLine => ({ item: item(p?.id ?? name!, p?.id ?? null, name), product: p, area: itemArea({ name: name ?? p!.name }, p) });

const yerba = product("yerba", "alimentos", { coope: 3000, vital: 2500 });
const fideos = product("fideos", "alimentos", { coope: 1000, vital: 1100, carrefour: 900 });
const lavandina = product("lavandina", "limpieza", { coope: 800, vital: 1200 });
const shampoo = product("shampoo", "higiene", { vital: 4000 });
const lines = [line(yerba), line(fideos), line(lavandina), line(shampoo), line(null, "Detergente")];

describe("plan de compra", () => {
  it("lee el plan guardado y completa lo que falta", () => {
    expect(parsePlan(null)).toEqual(DEFAULT_PLAN);
    expect(parsePlan({ mode: "primeras", strategy: "rubro", areaStores: { limpieza: "coope", foo: "vital", higiene: "x" } })).toEqual({
      mode: "primeras", strategy: "rubro", store: null, areaStores: { limpieza: "coope" },
    });
  });
  it("rubro de renglones sin producto: el de la lista prearmada o por el nombre", () => {
    expect(itemArea({ name: "Detergente" })).toBe("limpieza");
    expect(itemArea({ name: "Jabón para la ropa" })).toBe("limpieza");
    expect(itemArea({ name: "Rollo de cocina" })).toBe("limpieza");
  });
  it("lo más barato: cada cosa donde sale menos", () => {
    const r = applyPlan(lines, DEFAULT_PLAN);
    expect(r.lines.map((l) => l.store)).toEqual(["vital", "carrefour", "coope", "vital", null]);
    expect(r.total).toBe(2500 + 900 + 800 + 4000);
  });
  it("un solo súper: el que tiene más cosas; lo que no tiene va donde sale menos", () => {
    const r = applyPlan(lines, { ...DEFAULT_PLAN, strategy: "un-super" });
    expect(r.oneStore).toBe("vital");
    expect(r.lines.slice(0, 4).map((l) => l.store)).toEqual(["vital", "vital", "vital", "vital"]);
    const c = applyPlan(lines, { ...DEFAULT_PLAN, strategy: "un-super", store: "coope" });
    expect(c.lines.slice(0, 4).map((l) => [l.store, l.moved])).toEqual([["coope", false], ["coope", false], ["coope", false], ["vital", true]]);
  });
  it("por rubro: lo elegido y el resto el más conveniente", () => {
    const r = applyPlan(lines, { ...DEFAULT_PLAN, strategy: "rubro", areaStores: { limpieza: "vital" } });
    expect(r.areaStores).toEqual({ alimentos: "vital", limpieza: "vital", higiene: "vital" });
    expect(r.byStore.vital.count).toBe(4);
  });
});
