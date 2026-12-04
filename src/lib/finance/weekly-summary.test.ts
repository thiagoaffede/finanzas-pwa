import { describe, expect, it } from "vitest";
import { isoWeekday, weeklySummary, type WeeklyRow } from "./weekly-summary";

const MONDAY = "2026-12-07";
const row = (date: string, pesos: number, category = "Comida", extra: Partial<WeeklyRow> = {}): WeeklyRow => ({ date, amountCents: pesos * 100, category, ...extra });

describe("resumen semanal", () => {
  it("solo los lunes", () => {
    expect(isoWeekday(MONDAY)).toBe(1);
    expect(isoWeekday("2026-12-06")).toBe(7);
    expect(weeklySummary([row("2026-12-05", 1000)], "2026-12-08")).toBeNull();
  });

  it("suma tu parte, deja afuera servicios e ingresos y compara con el promedio", () => {
    const rows = [
      row("2026-11-30", 10_000),
      row("2026-12-03", 6_000, "Salidas", { owedCents: 2_000_00 }),
      row("2026-12-04", 50_000, "Servicios", { billId: "b" }),
      row("2026-12-05", 99_000, "Sueldo", { isIncome: true }),
      // Semanas anteriores: 10.000 cada una.
      row("2026-11-29", 10_000),
      row("2026-11-18", 10_000),
      row("2026-11-11", 10_000),
    ];
    const s = weeklySummary(rows, MONDAY)!;
    expect(s.body).toBe("Gastaste $14.000, 40 % más que tu promedio. Lo que más: Comida ($10.000).");
  });

  it("sin historia no compara; sin gastos no avisa", () => {
    expect(weeklySummary([row("2026-12-01", 500)], MONDAY)!.body).toBe("Gastaste $500. Lo que más: Comida ($500).");
    expect(weeklySummary([], MONDAY)).toBeNull();
  });
});
