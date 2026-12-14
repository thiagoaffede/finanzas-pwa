import { describe, expect, it } from "vitest";
import { groupHits, guessArea, tidyName } from "./search";
import { vtexThumb, type StoreHit } from "./stores";

const hit = (p: Partial<StoreHit> & Pick<StoreHit, "store" | "code" | "name">): StoreHit => ({ brand: null, ean: null, priceCents: 100000, promoCents: null, promoLabel: null, packUnits: null, ...p });

describe("groupHits", () => {
  it("junta por código de barras y toma el más barato", () => {
    const opts = groupHits(
      {
        coope: [hit({ store: "coope", code: "1", name: "Yerba Playadito 1 kg", priceCents: 529000 })],
        vital: [hit({ store: "vital", code: "9", name: "Yerba Playadito 1kg", ean: "7790", priceCents: 450000, promoCents: 412900 })],
        carrefour: [hit({ store: "carrefour", code: "7790", name: "YERBA PLAYADITO 1 KG", ean: "7790", priceCents: 520000 })],
      },
      "yerba playadito",
    );
    expect(opts).toHaveLength(2);
    expect(opts[0].key).toBe("ean:7790");
    expect(Object.keys(opts[0].hits).sort()).toEqual(["carrefour", "vital"]);
    expect(opts[0].bestCents).toBe(412900);
    expect(opts[0].bestStore).toBe("vital");
    expect(opts[1].hits.coope?.code).toBe("1");
  });
  it("prefiere la foto de Vital o Carrefour a la de la Coope", () => {
    const opts = groupHits(
      {
        coope: [hit({ store: "coope", code: "1", name: "Yerba", ean: "7790", imageUrl: "https://coope/x" })],
        carrefour: [hit({ store: "carrefour", code: "7790", name: "YERBA", ean: "7790", imageUrl: "https://carrefour/y" })],
      },
      "yerba",
    );
    expect(opts[0].imageUrl).toBe("https://carrefour/y");
  });
  it("intercala los que están en un solo súper", () => {
    const vital = Array.from({ length: 10 }, (_, i) => hit({ store: "vital", code: `v${i}`, name: `Arroz V${i}`, ean: `77${i}` }));
    const coope = Array.from({ length: 3 }, (_, i) => hit({ store: "coope", code: `c${i}`, name: `Arroz C${i}` }));
    const opts = groupHits({ vital, coope }, "arroz", 6);
    expect(opts.filter((o) => o.hits.coope)).toHaveLength(3);
  });
  it("respeta el límite", () => {
    const vital = Array.from({ length: 20 }, (_, i) => hit({ store: "vital", code: String(i), name: `Arroz ${i}`, ean: `77${i}` }));
    expect(groupHits({ vital }, "arroz", 5)).toHaveLength(5);
  });
});

describe("guessArea", () => {
  it("adivina el rubro por el nombre", () => {
    expect(guessArea("Detergente Magistral 500 ml")).toBe("limpieza");
    expect(guessArea("Papel higiénico Higienol x4")).toBe("higiene");
    expect(guessArea("Gaseosa Coca-Cola 2,25 L")).toBe("bebidas");
    expect(guessArea("Fideos Matarazzo 500 g")).toBe("alimentos");
  });
});

describe("tidyName", () => {
  it("baja las mayúsculas de SEPA y deja el resto igual", () => {
    expect(tidyName("YERBA PLAYADITO 1 KG")).toBe("Yerba playadito 1 kg");
    expect(tidyName("Yerba Playadito 1kg")).toBe("Yerba Playadito 1kg");
    expect(tidyName("detergente héroe limón")).toBe("Detergente héroe limón");
  });
});

describe("vtexThumb", () => {
  it("pide la foto chica a VTEX", () => {
    expect(vtexThumb("https://arvital.vtexassets.com/arquivos/ids/333074/174988.jpg?v=637977606083900000")).toBe("https://arvital.vtexassets.com/arquivos/ids/333074-160-160/174988.jpg");
    expect(vtexThumb("http://x")).toBeNull();
  });
});
