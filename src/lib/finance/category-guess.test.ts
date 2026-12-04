import { describe, expect, it } from "vitest";
import { buildCategoryHints, guessCategory } from "./category-guess";

describe("categoría automática", () => {
  const hints = buildCategoryHints([
    { description: "Coto", category: "Comida" },
    { description: "Coto", category: "Comida" },
    { description: "coto", category: "Hogar" },
    { description: "Farmacia del centro", category: "Salud" },
    { description: "Mercado Pago", category: "Otros" },
    { description: "Mercado libre", category: "Hogar" },
    { description: "Comida", category: "Comida" },
  ]);

  it("aprende de lo que ya cargaste (la más usada)", () => {
    expect(guessCategory(hints, "COTO")).toBe("Comida");
    expect(guessCategory(hints, "  cotó ")).toBe("Comida");
  });

  it("usa la primera palabra solo si no es ambigua", () => {
    expect(guessCategory(hints, "Farmacia Lopez")).toBe("Salud");
    expect(guessCategory(hints, "Mercado algo")).toBeNull();
  });

  it("sin historia, palabras conocidas", () => {
    expect(guessCategory({}, "Netflix")).toBe("Suscripciones");
    expect(guessCategory({}, "Carga YPF")).toBe("Traslados");
    expect(guessCategory({}, "xy")).toBeNull();
    expect(guessCategory({}, "Algo raro")).toBeNull();
  });
});
