import { describe, expect, it } from "vitest";
import { budgetExpenses, computeBudgets, pendingBudgetAlerts } from "./budget";
import { cardInstallmentDue } from "./card";

describe("presupuesto por categoría", () => {
  const limits = { Comida: 200_000_00, Salidas: 50_000_00, Ropa: 0 };
  const expenses = [
    { category: "Comida", amountCents: 150_000_00 },
    { category: "Comida", amountCents: 20_000_00, owedCents: 5_000_00 },
    { category: "Salidas", amountCents: 60_000_00 },
    { category: "Ropa", amountCents: 30_000_00 },
  ];

  it("suma por categoría, descuenta lo que te deben y marca el estado", () => {
    const b = computeBudgets(limits, expenses, "2026-11-15");
    const comida = b.rows.find((r) => r.category === "Comida")!;
    expect(comida.spentCents).toBe(165_000_00);
    expect(comida.status).toBe("warn"); // 82,5 %
    expect(comida.perDayCents).toBe(Math.floor(35_000_00 / 16));
    expect(comida.projectedCents).toBe(330_000_00);
    expect(b.rows[0].category).toBe("Salidas"); // la más pasada primero
    expect(b.rows[0].status).toBe("over");
    expect(b.unbudgeted).toEqual([{ category: "Ropa", spentCents: 30_000_00 }]);
    expect(b.totalLimitCents).toBe(250_000_00);
  });

  it("avisa una sola vez por nivel y por mes", () => {
    const { rows } = computeBudgets(limits, expenses, "2026-11-15");
    const first = pendingBudgetAlerts(rows, "2026-11", {});
    expect(first.map((a) => [a.row.category, a.level])).toEqual([["Salidas", 100], ["Comida", 80]]);
    const sent = Object.fromEntries(first.map((a) => [a.key, a.level]));
    expect(pendingBudgetAlerts(rows, "2026-11", sent)).toEqual([]);
    expect(pendingBudgetAlerts(rows, "2026-11", { "2026-11:Salidas": 80 }).map((a) => a.row.category)).toEqual(["Salidas", "Comida"]);
  });
});

describe("vencimiento de cuotas de tarjeta", () => {
  const visa = { closingDay: 20, dueDay: 5 };
  it("antes del cierre entra en el resumen del mes siguiente; después, en el otro", () => {
    expect(cardInstallmentDue("2026-11-18", 1, visa)).toBe("2026-12-05");
    expect(cardInstallmentDue("2026-11-24", 1, visa)).toBe("2027-01-05");
    expect(cardInstallmentDue("2026-11-24", 3, visa)).toBe("2027-03-05");
  });
  it("sin datos de la tarjeta, mismo día del mes siguiente", () => {
    expect(cardInstallmentDue("2026-01-31", 1)).toBe("2026-02-28");
    expect(cardInstallmentDue("2026-11-24", 2, null)).toBe("2027-01-24");
  });
});

describe("presupuesto con compras en cuotas", () => {
  it("cuenta la cuota del mes, no la compra entera; el pago único sí cuenta entero", () => {
    const e = budgetExpenses(
      [
        { category: "Ropa", amountCents: 240_000_00, paymentMethod: "cuotas", installments: 6 },
        { category: "Salidas", amountCents: 25_000_00, paymentMethod: "tarjeta", installments: 1 },
        { category: "Sueldo", amountCents: 1_000_000_00, isIncome: true },
      ],
      [{ category: "Ropa", amountCents: 40_000_00 }, { category: "Hogar", amountCents: 45_000_00 }],
    );
    const r = computeBudgets({ Ropa: 100_000_00, Hogar: 50_000_00, Salidas: 30_000_00 }, e, "2026-11-25");
    const by = Object.fromEntries(r.rows.map((x) => [x.category, x.spentCents]));
    expect(by).toEqual({ Ropa: 40_000_00, Hogar: 45_000_00, Salidas: 25_000_00 });
  });
});

describe("ajustar topes al ingreso", () => {
  it("lleva los topes al total respetando la proporción", async () => {
    const { scaleBudgets } = await import("./budget");
    const out = scaleBudgets({ Comida: 600_000_00, Salidas: 300_000_00, Ropa: 103_000_00, Nada: 0 }, 500_000_00);
    expect(Object.values(out).reduce((s, v) => s + v, 0)).toBe(500_000_00);
    expect(out.Comida).toBe(299_000_00);
    expect(out.Salidas).toBe(150_000_00);
    expect(out.Ropa).toBe(51_000_00);
    expect(out.Nada).toBeUndefined();
  });

  it("sin ingreso deja los topes como estaban", async () => {
    const { scaleBudgets } = await import("./budget");
    expect(scaleBudgets({ Comida: 100_000_00 }, 0)).toEqual({ Comida: 100_000_00 });
  });
});

describe("presupuesto: préstamos", () => {
  it("devolver un préstamo no cuenta como gasto del presupuesto", () => {
    const e = budgetExpenses(
      [
        { category: "Préstamos", amountCents: 36_000_00 },
        { category: "Otros", amountCents: 2_000_00 },
      ],
      [],
    );
    expect(e.map((x) => x.category)).toEqual(["Otros"]);
  });
});

describe("presupuesto: boletas pagadas tarde", () => {
  it("una boleta que vencía el mes pasado no suma a este mes", () => {
    const e = budgetExpenses(
      [
        { category: "Servicios", amountCents: 35_000_00, billDueMonth: "2026-11" },
        { category: "Servicios", amountCents: 35_180_00, billDueMonth: "2026-12" },
        { category: "Servicios", amountCents: 14_000_00 },
      ],
      [],
      "2026-12",
    );
    expect(e.reduce((s, x) => s + x.amountCents, 0)).toBe(49_180_00);
  });
});
