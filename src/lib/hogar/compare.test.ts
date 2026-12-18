import { describe, expect, it } from "vitest";
import { cheapest, compareCart, itemEstimate } from "./compare";
import type { HomeProduct } from "./types";

const base: HomeProduct = {
  id: "p1", name: "Yerba Playadito 1 kg", area: "alimentos", usualQty: 2, monthly: true, ean: "7793704000928",
  coopeCode: "281332", imageUrl: null, lastPaidCents: null, notes: null, wanted: null,
  prices: {
    coope: { store: "coope", date: "2026-12-14", priceCents: 529000, promoCents: null, promoLabel: null },
    mas: { store: "mas", date: "2026-12-14", priceCents: 412900, promoCents: null, promoLabel: null },
    carrefour: { store: "carrefour", date: "2026-12-13", priceCents: 520000, promoCents: null, promoLabel: null },
  },
};

describe("compras del hogar", () => {
  it("elige el súper más barato y usa la promo", () => {
    expect(cheapest(base, 2)).toEqual({ store: "mas", units: 2, cents: 825800, promo: false });
    const promo = { ...base, prices: { ...base.prices, coope: { ...base.prices.coope!, promoCents: 329000, promoLabel: "hasta 16/12" } } };
    expect(cheapest(promo, 2)?.store).toBe("coope");
  });

  it("estimado: manual primero, después el más barato, después el último pagado", () => {
    expect(itemEstimate({ estimateCents: 500000, qty: 2 }, base)).toBe(1000000);
    expect(itemEstimate({ estimateCents: null, qty: 2 }, base)).toBe(825800);
    expect(itemEstimate({ estimateCents: null, qty: 2 }, { ...base, prices: {}, lastPaidCents: 300000 })).toBe(600000);
    expect(itemEstimate({ estimateCents: null, qty: 2 }, null)).toBeNull();
  });

  it("compara el carrito en los tres súper", () => {
    const lavandina: HomeProduct = { ...base, id: "p2", prices: { coope: { store: "coope", date: "2026-12-14", priceCents: 125000, promoCents: null, promoLabel: null } } };
    const r = compareCart([{ qty: 2, product: base }, { qty: 1, product: lavandina }, { qty: 1, product: null }]);
    expect(r.byStore.coope).toEqual({ cents: 1058000 + 125000, missing: 0 });
    expect(r.byStore.mas).toEqual({ cents: 825800, missing: 1 });
    expect(r.split.cents).toBe(825800 + 125000);
    expect(r.split.byStore).toEqual({ coope: 1, mas: 1, carrefour: 0 });
    expect(r.best).toBe("coope");
  });
});
