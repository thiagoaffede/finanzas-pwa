import { describe, expect, it } from "vitest";
import { calculateSafeFromBalance, calculateSafeToSpend } from "./safe-to-spend";

const base = {
  today: "2026-11-21",
  netIncomeCents: 100_000_000, // $1.000.000
  obligations: [
    { label: "Alquiler", amountCents: 30_000_000, dueDate: "2026-11-10", paid: true },
    { label: "EDES", amountCents: 5_000_000, dueDate: "2026-11-25" },
    { label: "Camuzzi (diciembre)", amountCents: 9_000_000, dueDate: "2026-12-05" },
  ],
  goalContributionsCents: 10_000_000,
  spentSoFarCents: 40_000_000,
};

describe("safe-to-spend", () => {
  it("aplica la fórmula ingreso − vencimientos del mes − objetivos", () => {
    const r = calculateSafeToSpend(base);
    expect(r.obligationsCents).toBe(35_000_000); // ignora el vencimiento de diciembre
    expect(r.pendingObligationsCents).toBe(5_000_000);
    expect(r.availableMonthCents).toBe(55_000_000);
    expect(r.remainingCents).toBe(15_000_000);
    expect(r.daysLeft).toBe(10); // 21 al 30 de noviembre inclusive
    expect(r.perDayCents).toBe(1_500_000);
    expect(r.perWeekCents).toBe(10_500_000);
    expect(r.status).toBe("ok");
  });

  it("marca 'over' si ya te pasaste y no deja gastar más", () => {
    const r = calculateSafeToSpend({ ...base, spentSoFarCents: 60_000_000 });
    expect(r.remainingCents).toBe(-5_000_000);
    expect(r.perDayCents).toBe(0);
    expect(r.status).toBe("over");
  });

  it("marca 'tight' si vas gastando más rápido que el ritmo ideal", () => {
    const r = calculateSafeToSpend({ ...base, today: "2026-11-05", spentSoFarCents: 30_000_000 });
    expect(r.status).toBe("tight");
  });

  it("descuenta el colchón", () => {
    const r = calculateSafeToSpend({ ...base, bufferCents: 5_000_000 });
    expect(r.availableMonthCents).toBe(50_000_000);
  });
});

describe("calculateSafeFromBalance: solo vencimientos del mes", () => {
  it("no resta lo del mes que viene aunque venza antes del cobro, pero lo avisa", () => {
    const r = calculateSafeFromBalance({
      today: "2026-12-04",
      balanceCents: 391_735_00,
      untilDate: "2027-01-06",
      goalContributionsCents: 0,
      obligations: [
        { label: "Gimnasio", amountCents: 50_000_00, dueDate: "2026-12-10" },
        { label: "Telefonía móvil", amountCents: 14_000_00, dueDate: "2027-01-05" },
        { label: "Luz", amountCents: 30_000_00, dueDate: "2027-01-20" },
        { label: "Atrasado", amountCents: 1_000_00, dueDate: "2026-11-28" },
        { label: "Pagado", amountCents: 9_000_00, dueDate: "2026-12-02", paid: true },
      ],
    });
    expect(r.pendingObligationsCents).toBe(51_000_00);
    expect(r.upcoming?.map((o) => o.label)).toEqual(["Telefonía móvil"]);
  });

  it("si el cobro es antes de fin de mes, corta en el cobro", () => {
    const r = calculateSafeFromBalance({
      today: "2026-12-01",
      balanceCents: 100_000_00,
      untilDate: "2026-12-05",
      goalContributionsCents: 0,
      obligations: [
        { label: "A", amountCents: 10_00, dueDate: "2026-12-04" },
        { label: "B", amountCents: 20_00, dueDate: "2026-12-20" },
      ],
    });
    expect(r.pendingObligationsCents).toBe(10_00);
    expect(r.upcoming).toEqual([]);
  });
});

describe("calculateSafeFromBalance: aguinaldo antes del cobro", () => {
  const base = {
    today: "2026-12-14",
    balanceCents: 0,
    untilDate: "2027-01-06",
    goalContributionsCents: 0,
    obligations: [{ label: "Gimnasio", amountCents: 50_000_00, dueDate: "2026-12-18" }],
  };

  it("lo de hoy se calcula solo con la plata de hoy; lo que vence desde el aguinaldo se paga con él", () => {
    const r = calculateSafeFromBalance({ ...base, incomeBefore: { label: "aguinaldo", date: "2026-12-18", amountCents: 151_416_00 } });
    expect(r.remainingCents).toBe(0);
    expect(r.perDayCents).toBe(0);
    expect(r.daysLeft).toBe(4); // 14 al 17
    expect(r.status).toBe("tight");
    expect(r.incomeBefore).toMatchObject({ coveredCents: 50_000_00, leftCents: 101_416_00, daysLeft: 20 });
    expect(r.incomeBefore!.perDayCents).toBe(Math.floor(101_416_00 / 20));
  });

  it("con plata hoy, se reparte hasta el día antes del aguinaldo", () => {
    const r = calculateSafeFromBalance({ ...base, balanceCents: 40_000_00, incomeBefore: { label: "aguinaldo", date: "2026-12-18", amountCents: 151_416_00 } });
    expect(r.remainingCents).toBe(40_000_00);
    expect(r.perDayCents).toBe(10_000_00);
  });

  it("sin aguinaldo, el gimnasio sale de la plata de hoy", () => {
    expect(calculateSafeFromBalance(base).status).toBe("over");
  });
});
