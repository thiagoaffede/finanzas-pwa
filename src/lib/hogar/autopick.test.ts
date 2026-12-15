import { describe, expect, it } from "vitest";
import { brandTier, cheaperThan, fromOption, fromProduct, keywords, parseSize, pickFor, relevance, sizeLabel } from "./autopick";
import { groupHits } from "./search";
import type { StoreHit } from "./stores";
import type { HomeProduct } from "./types";

const hit = (p: Partial<StoreHit> & Pick<StoreHit, "store" | "code" | "name">): StoreHit => ({ brand: null, ean: null, priceCents: 100000, promoCents: null, promoLabel: null, packUnits: null, ...p });
const cands = (hits: StoreHit[], term: string) =>
  groupHits({ coope: hits.filter((h) => h.store === "coope"), vital: hits.filter((h) => h.store === "vital"), carrefour: hits.filter((h) => h.store === "carrefour") }, term, 50)
    .map(fromOption)
    .filter((c) => c != null);

describe("tamaños", () => {
  it("lee kilos, litros, gramos y unidades", () => {
    expect(parseSize("Yerba Amanda 1 kg")).toEqual({ amount: 1000, kind: "g" });
    expect(parseSize("Aceite de girasol 1,5 L")).toEqual({ amount: 1500, kind: "ml" });
    expect(parseSize("Aceite cocinero 1500cm3")).toEqual({ amount: 1500, kind: "ml" });
    expect(parseSize("Manteca cooperativa 100grs")).toEqual({ amount: 100, kind: "g" });
    expect(parseSize("Huevos x12")).toEqual({ amount: 12, kind: "u" });
    expect(parseSize("Huevos blancos 6uni")).toEqual({ amount: 6, kind: "u" });
    expect(parseSize("Agua mineral 6 x 2 L")).toEqual({ amount: 12000, kind: "ml" });
    expect(parseSize("Detergente")).toBeNull();
    expect(sizeLabel({ amount: 1500, kind: "ml" })).toBe("1,5 L");
  });
});

describe("coincidencia", () => {
  it("saca el tamaño y las palabras de relleno", () => {
    expect(keywords("Puré de tomate 520 g")).toEqual(["pure", "tomate"]);
    expect(keywords("Huevos x12")).toEqual(["huevo"]);
  });
  it("la primera palabra tiene que estar al principio", () => {
    expect(relevance("Leche 1 L", "Leche entera La Serenísima 1 L")).toBe(1);
    expect(relevance("Leche 1 L", "Dulce de leche Sancor 400 g")).toBe(0);
    expect(relevance("Café", "Cafetera italiana")).toBe(0);
    expect(relevance("Bolsas de residuos", "Bolsa residuos Glow 20u")).toBe(1);
  });
});

describe("marcas", () => {
  it("distingue líderes, propias y otras", () => {
    expect(brandTier("Yerba Playadito 1 kg", null, 1)).toBe("lider");
    expect(brandTier("Leche cooperativa 1 L", null, 1)).toBe("propia");
    expect(brandTier("Fideos Raros 500 g", "Raros", 2)).toBe("conocida");
    expect(brandTier("Fideos Raros 500 g", "Raros", 1)).toBe("otra");
  });
});

describe("pickFor", () => {
  const yerbas = [
    hit({ store: "coope", code: "1", name: "Yerba mate cooperativa 1000grs", priceCents: 309000 }),
    hit({ store: "vital", code: "2", name: "Yerba Amanda tradicional 1 kg", ean: "77", priceCents: 329900 }),
    hit({ store: "vital", code: "3", name: "Yerba Desconocida 1 kg", ean: "78", priceCents: 280000 }),
    hit({ store: "vital", code: "4", name: "Yerba Amanda tradicional 500 g", ean: "79", priceCents: 150000 }),
    hit({ store: "vital", code: "5", name: "Mate cocido Amanda x25", ean: "80", priceCents: 90000 }),
  ];

  it("equilibrado: marca conocida al mejor precio, del tamaño pedido", () => {
    const r = pickFor("Yerba 1 kg", cands(yerbas, "yerba"), "equilibrado");
    expect(r.pick?.name).toBe("Yerba Amanda tradicional 1 kg");
    expect(r.alternatives.map((c) => c.name)).not.toContain("Yerba Amanda tradicional 500 g");
    expect(r.alternatives.map((c) => c.name)).not.toContain("Mate cocido Amanda x25");
  });
  it("lo más barato: cualquier marca", () => {
    expect(pickFor("Yerba 1 kg", cands(yerbas, "yerba"), "economico").pick?.name).toBe("Yerba Desconocida 1 kg");
  });
  it("con un súper fijo elige entre lo que hay ahí", () => {
    expect(pickFor("Yerba 1 kg", cands(yerbas, "yerba"), "equilibrado", "coope").pick?.name).toBe("Yerba mate cooperativa 1000grs");
  });
  it("compara por kilo cuando no pediste tamaño", () => {
    const r = pickFor("Yerba", cands(yerbas.slice(1, 4).concat(hit({ store: "vital", code: "6", name: "Yerba Amanda 2 kg", ean: "81", priceCents: 600000 })), "yerba"), "equilibrado");
    expect(r.pick?.name).toBe("Yerba Amanda 2 kg");
    expect(r.pick?.perLabel).toBe("$3.000 el kg");
  });
  it("mantiene lo que ya comprás salvo que otro salga mucho menos", () => {
    const mine: HomeProduct = {
      id: "p1", name: "Yerba Playadito 1 kg", area: "alimentos", usualQty: 1, monthly: true, ean: "90", coopeCode: null, vitalSku: null,
      vitalPackUnits: null, vitalByPack: false, imageUrl: null, lastPaidCents: 340000, notes: null, wanted: "Yerba 1 kg",
      prices: { vital: { store: "vital", date: "2026-12-15", priceCents: 340000, promoCents: null, promoLabel: null } },
    };
    const list = [fromProduct(mine)!, ...cands(yerbas, "yerba")];
    expect(pickFor("Yerba 1 kg", list, "equilibrado").pick?.kind).toBe("mine");
    const cheap = cands([hit({ store: "vital", code: "9", name: "Yerba Rosamonte 1 kg", ean: "91", priceCents: 250000 })], "yerba");
    expect(cheaperThan(fromProduct(mine)!, "Yerba 1 kg", cheap, "equilibrado")?.name).toBe("Yerba Rosamonte 1 kg");
    expect(cheaperThan(fromProduct(mine)!, "Yerba 1 kg", cands(yerbas.slice(1, 2), "yerba"), "equilibrado")).toBeNull();
  });
  it("sin nada parecido no elige", () => {
    expect(pickFor("Lentejas", cands(yerbas, "yerba"), "equilibrado").pick).toBeNull();
  });
});
