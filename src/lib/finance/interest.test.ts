import { describe, expect, it } from "vitest";
import { dailyYield, fixedTerm, formatRateBps, parseRatePct, rateInputText } from "./interest";

describe("intereses", () => {
  it("lee y muestra la tasa", () => {
    expect(parseRatePct("32,5")).toBe(3250);
    expect(parseRatePct("32.5")).toBe(3250);
    expect(parseRatePct("29 %")).toBe(2900);
    expect(parseRatePct("abc")).toBeNull();
    expect(parseRatePct("")).toBeNull();
    expect(formatRateBps(3250)).toBe("32,5 %");
    expect(rateInputText(3250)).toBe("32,5");
  });

  it("plazo fijo a 30 días: interés simple sobre 365", () => {
    const r = fixedTerm({ principalCents: 1_000_000_00, annualRateBps: 3650, startDate: "2026-12-04", termDays: 30 }, "2026-12-04");
    expect(r.interestCents).toBe(30_000_00);
    expect(r.totalCents).toBe(1_030_000_00);
    expect(r.maturityDate).toBe("2027-01-03");
    expect(r.daysLeft).toBe(30);
    expect(fixedTerm({ principalCents: 100, annualRateBps: 3650, startDate: "2026-11-01", termDays: 30 }, "2026-12-04").daysLeft).toBeLessThan(0);
  });

  it("cuenta remunerada: rendimiento diario y del mes", () => {
    const y = dailyYield(1_000_000_00, 3650);
    expect(y.dayCents).toBe(1_000_00);
    expect(y.monthCents).toBeGreaterThan(30_000_00); // compuesto: un poco más que 30 días simples
    expect(y.monthCents).toBeLessThan(30_500_00);
    expect(y.tea).toBeCloseTo(0.4403, 3);
  });
});
