import { describe, expect, it } from "vitest";
import { cheapest, compareCart, itemEstimate, storeQty } from "./compare";
import type { HomeProduct } from "./types";

const base: HomeProduct = {
  id: "p1", name: "Yerba Playadito 1 kg", area: "alimentos", usualQty: 2, monthly: true, ean: "7793704000928",
  coopeCode: "281332", vitalSku: "174988", vitalPackUnits: 5, vitalByPack: false, imageUrl: null, lastPaidCents: null, notes: null, wanted: null,
  prices: {
    coope: { store: "coope", date: "2026-12-14", priceCents: 529000, promoCents: null, promoLabel: null },
    vital: { store: "vital", date: "2026-12-14", priceCents: 412900, promoCents: null, promoLabel: null },
    carrefour: { store: "carrefour", date: "2026-12-13", priceCents: 520000, promoCents: null, promoLabel: null },
  },
};

describe("compras del hogar", () => {
  it("en Vital por bulto redondea al bulto entero", () => {
    expect(storeQty({ ...base, vitalByPack: true }, "vital", 2)).toBe(5);
    expect(storeQty({ ...base, vitalByPack: true }, "vital", 6)).toBe(10);
    expect(storeQty({ ...base, vitalByPack: false }, "vital", 2)).toBe(2);
    expect(storeQty({ ...base, vitalByPack: true }, "coope", 2)).toBe(2);
  });

  it("elige el súper más barato y usa la promo", () => {
    expect(cheapest(base, 2)).toEqual({ store: "vital", units: 2, cents: 825800, promo: false });
    const promo = { ...base, prices: { ...base.prices, coope: { ...base.prices.coope!, promoCents: 329000, promoLabel: "hasta 16/12" } } };
    expect(cheapest(promo, 2)?.store).toBe("coope");
    // Por bulto: aunque la unidad sale menos, el bulto de 5 cuesta más que 2 unidades en otro lado.
    expect(cheapest({ ...base, vitalByPack: true }, 2)?.store).toBe("carrefour");
  });

  it("estimado: manual primero, después el más barato, después el último pagado", () => {
    expect(itemEstimate({ estimateCents: 500000, qty: 2 }, base)).toBe(1000000);
    expect(itemEstimate({ estimateCents: null, qty: 2 }, base)).toBe(825800);
    expect(itemEstimate({ estimateCents: null, qty: 2 }, { ...base, prices: {}, lastPaidCents: 300000 })).toBe(600000);
    expect(itemEstimate({ estimateCents: null, qty: 2 }, null)).toBeNull();
  });

  it("compara el carrito en los tres súper", () => {
    const lavandina: HomeProduct = { ...base, id: "p2", vitalByPack: false, prices: { coope: { store: "coope", date: "2026-12-14", priceCents: 125000, promoCents: null, promoLabel: null } } };
    const r = compareCart([{ qty: 2, product: base }, { qty: 1, product: lavandina }, { qty: 1, product: null }]);
    expect(r.byStore.coope).toEqual({ cents: 1058000 + 125000, missing: 0 });
    expect(r.byStore.vital).toEqual({ cents: 825800, missing: 1 });
    expect(r.split.cents).toBe(825800 + 125000);
    expect(r.split.byStore).toEqual({ coope: 1, vital: 1, carrefour: 0 });
    expect(r.best).toBe("coope");
  });
});
