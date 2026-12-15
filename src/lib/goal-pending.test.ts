import { describe, expect, it } from "vitest";
import { pendingGoalContribution } from "./dashboard";

describe("aporte pendiente del mes", () => {
  const c = (date: string, amountCents: number, fromAccountId: string | null = "banco") => ({ date, amountCents, fromAccountId });

  it("descuenta lo ya aportado desde una cuenta este mes", () => {
    expect(pendingGoalContribution({ monthlyContributionCents: 100, contributions: [c("2026-12-02", 60)] }, "2026-12")).toBe(40);
    expect(pendingGoalContribution({ monthlyContributionCents: 100, contributions: [c("2026-12-02", 150)] }, "2026-12")).toBe(0);
  });

  it("si marcaste el mes (ya aporté / este mes no), no falta nada", () => {
    expect(pendingGoalContribution({ monthlyContributionCents: 100, monthMarks: { "2026-12": "done" } }, "2026-12")).toBe(0);
    expect(pendingGoalContribution({ monthlyContributionCents: 100, monthMarks: { "2026-12": "skip" } }, "2026-12")).toBe(0);
    expect(pendingGoalContribution({ monthlyContributionCents: 100, monthMarks: { "2026-11": "skip" } }, "2026-12")).toBe(100);
  });

  it("no cuenta aportes de otros meses ni los que no salieron de una cuenta", () => {
    const contributions = [c("2026-11-30", 60), c("2026-12-01", 30, null)];
    expect(pendingGoalContribution({ monthlyContributionCents: 100, contributions }, "2026-12")).toBe(100);
  });
});
