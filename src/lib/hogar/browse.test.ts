import { describe, expect, it } from "vitest";
import { browse, facets, NO_FILTERS, withoutSize } from "./browse";
import { groupHits } from "./search";
import type { StoreHit } from "./stores";

const hit = (store: StoreHit["store"], code: string, name: string, priceCents: number, extra: Partial<StoreHit> = {}): StoreHit => ({ store, code, name, priceCents, brand: null, ean: null, promoCents: null, promoLabel: null, ...extra });

const options = groupHits(
  {
    coope: [hit("coope", "1", "Yerba Amanda 500 g", 250000, { brand: "AMANDA" }), hit("coope", "2", "Yerba Playadito 1 kg", 450000, { brand: "Playadito" })],
    mas: [hit("mas", "77", "YERBA TARAGUI 1 KG", 480000, { ean: "77", brand: "TARAGUI", promoCents: 420000 })],
    carrefour: [hit("carrefour", "77", "YERBA TARAGUI 1 KG", 400000, { ean: "77" })],
  },
  "yerba",
  Infinity,
);
const names = (rows: ReturnType<typeof browse>) => rows.map((r) => r.opt.name);

describe("browse", () => {
  it("ordena por precio por kilo y por precio", () => {
    expect(names(browse(options, NO_FILTERS, "unit"))).toEqual(["Yerba taragui 1 kg", "Yerba Playadito 1 kg", "Yerba Amanda 500 g"]);
    expect(names(browse(options, NO_FILTERS, "price"))[0]).toBe("Yerba Amanda 500 g");
  });
  it("filtra por tamaño, marca y ofertas", () => {
    expect(browse(options, { ...NO_FILTERS, sizes: ["500 g"] }, "unit")).toHaveLength(1);
    expect(names(browse(options, { ...NO_FILTERS, brands: ["playadito"] }, "unit"))).toEqual(["Yerba Playadito 1 kg"]);
    expect(names(browse(options, { ...NO_FILTERS, offers: true }, "unit"))).toEqual(["Yerba taragui 1 kg"]);
  });
  it("sin un súper, el mejor precio sale de los que quedan", () => {
    const [r] = browse(options, { ...NO_FILTERS, hidden: ["carrefour", "coope"] }, "unit");
    expect([r.bestStore, r.bestCents]).toEqual(["mas", 420000]);
  });
  it("cuenta por súper, tamaño y marca", () => {
    const f = facets(options);
    expect(f.stores).toEqual({ coope: 2, mas: 1, carrefour: 1 });
    expect(f.sizes.map((s) => [s.key, s.count])).toEqual([["500 g", 1], ["1 kg", 2]]);
    expect(f.brands.map((b) => b.key)).toEqual(["amanda", "playadito", "taragui"]);
  });
});

describe("withoutSize", () => {
  it("saca el tamaño para buscar todos", () => {
    expect(withoutSize("Azúcar 1 kg")).toBe("Azúcar");
    expect(withoutSize("Huevos x12")).toBe("Huevos");
    expect(withoutSize("Gaseosa 2,25 L")).toBe("Gaseosa");
    expect(withoutSize("Lavandina")).toBe("Lavandina");
  });
});
