import { describe, expect, it } from "vitest";
import { projectedVariableSpend } from "./variable-spend";

describe("gasto variable proyectado", () => {
  it("un mes que arrancó a la mitad no cuenta como mes entero", () => {
    // Empezó el 25/11 con poco gasto y en diciembre gasta a otro ritmo.
    const rows = [
      { date: "2026-11-25", cents: 1_000_000 },
      { date: "2026-12-05", cents: 20_000_000 },
      { date: "2026-12-11", cents: 15_000_000 },
    ];
    const v = projectedVariableSpend(rows, "2026-12-14");
    // 360.000 en 20 días ≈ 547.200 por mes (antes daba 10.000: solo noviembre).
    expect(v).toBe(Math.round((36_000_000 / 20) * 30.4));
  });

  it("con meses completos da el promedio mensual", () => {
    const rows = ["2026-09-01", "2026-10-01", "2026-11-01", "2026-12-01"].map((date) => ({ date, cents: 30_400_000 }));
    // 4 cargas de 304.000 en 3 meses y medio.
    const v = projectedVariableSpend(rows, "2026-12-14");
    expect(v).toBeGreaterThan(30_000_000);
    expect(v).toBeLessThan(40_000_000);
  });

  it("con menos de una semana de datos usa el total por mes", () => {
    expect(projectedVariableSpend([{ date: "2026-12-12", cents: 500_000 }], "2026-12-14")).toBe(500_000);
  });

  it("sin datos da cero", () => {
    expect(projectedVariableSpend([], "2026-12-14")).toBe(0);
  });
});
