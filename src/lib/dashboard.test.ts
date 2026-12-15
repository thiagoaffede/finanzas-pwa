import { describe, expect, it } from "vitest";
import { loadDemo, type FinanceContext } from "@/lib/data/context";
import { buildCashflowInput, buildDashboard, cashflowSummary, nextIncome, owedByPerson, fixedByCategory, goalPerPayday, restOfMonthEstimate } from "./dashboard";
import { projectCashflow } from "@/lib/finance";

/** Caso real: entró a trabajar el 18/11, cobra el 3.er día hábil. */
function ctxFor(today: string) {
  const ctx = loadDemo(today);
  return {
    ...ctx,
    netIncomeCents: 1_000_000_00,
    profile: { ...ctx.profile!, hireDate: "2026-11-18" },
    settings: { ...ctx.settings, paydayBusinessDay: 3 },
  };
}

const incomeIn = (ctx: ReturnType<typeof ctxFor>, month: string) =>
  projectCashflow(buildCashflowInput(ctx)).months.find((m) => m.month === month)!.incomeCents;

describe("sueldo y aguinaldo en el flujo de caja", () => {
  it("noviembre sin cobro, diciembre proporcional + aguinaldo proporcional, enero completo", () => {
    const ctx = ctxFor("2026-11-24");
    expect(incomeIn(ctx, "2026-11")).toBe(0);
    expect(incomeIn(ctx, "2026-12")).toBe(433_333_33 + Math.round((500_000_00 * 44) / 184));
    expect(incomeIn(ctx, "2027-01")).toBe(1_000_000_00);
  });

  it("el día de cobro todavía cuenta como pendiente; al día siguiente ya no", () => {
    expect(incomeIn(ctxFor("2026-12-03"), "2026-12")).toBe(433_333_33 + Math.round((500_000_00 * 44) / 184));
    expect(incomeIn(ctxFor("2026-12-04"), "2026-12")).toBe(Math.round((500_000_00 * 44) / 184));
    expect(incomeIn(ctxFor("2026-12-19"), "2026-12")).toBe(0);
  });

  it("próximo cobro en el tablero", () => {
    const n = nextIncome(ctxFor("2026-11-24"));
    expect(n.salary).toMatchObject({ date: "2026-12-03", amountCents: 433_333_33, days: 13 });
    expect(n.prorated).toBe(true);
    expect(n.sac?.date).toBe("2026-12-18");
    expect(buildDashboard(ctxFor("2026-12-10")).safe.netIncomeCents).toBe(433_333_33);
  });
});

describe("cuánto puedo gastar sin cobro este mes", () => {
  const base = () => {
    const c = ctxFor("2026-11-24");
    return { ...c, demo: false, bills: [], installments: [], goals: [], rent: null, transactions: [], settings: { ...c.settings, bufferCents: 0 } };
  };

  it("sin cuentas cargadas no inventa un monto", () => {
    const d = buildDashboard(base());
    expect(d.basis).toBe("sin-saldo");
    expect(d.safe.perDayCents).toBe(0);
  });

  it("con cuentas reparte la plata hasta el cobro del 3/12", () => {
    const account = { id: "a", name: "Banco", kind: "banco" as const, openingBalanceCents: 0, balanceSetAt: "", balanceCents: 300_000_00, currency: "ARS" as const, closingDay: null, dueDay: null };
    const card = { ...account, id: "t", kind: "tarjeta" as const, balanceCents: -50_000_00 };
    const ctx = { ...base(), accounts: [account, card], bills: [{ id: "b", provider: "EDES" as const, period: "2026-11", dueDate: "2026-11-28", amountCents: 50_000_00, paid: false, label: "EDES (luz)", recurring: false, series: "EDES", recurrenceMonths: 1, category: null }] };
    const d = buildDashboard(ctx);
    expect(d.basis).toBe("saldo");
    expect(d.safe.daysLeft).toBe(10); // 24/11 al 3/12 inclusive
    expect(d.safe.remainingCents).toBe(250_000_00);
    expect(d.safe.perDayCents).toBe(25_000_00);
  });
});

describe("gastos sueltos, vencimientos para más adelante y sueldo cobrado", () => {
  const base = () => {
    const c = ctxFor("2026-11-24");
    return { ...c, demo: false, billHistory: {}, installments: [], goals: [], rent: null, avgVariableSpendCents: 0 } as FinanceContext;
  };
  const months = (ctx: FinanceContext) => projectCashflow(buildCashflowInput(ctx)).months;
  const tx = { id: "t", date: "2026-11-20", description: "Gimnasio", category: "Deporte", amountCents: 40_000_00, paymentMethod: "debito" as const, installments: 1, owedCents: 0, reimbursedCents: 0 };

  it("un gasto suelto de este mes no se repite en los meses siguientes", () => {
    const m = months({ ...base(), bills: [], transactions: [tx] });
    expect(m.find((x) => x.month === "2027-01")!.byKind.expense ?? 0).toBe(0);
  });

  it("un vencimiento 'lo pago más adelante' entra una sola vez, en su mes", () => {
    const later = { id: "b", provider: "OTRO" as const, period: "2026-12", dueDate: "2026-12-03", amountCents: 40_000_00, paid: false, label: "Gimnasio", recurring: false, series: "OTRO:gimnasio", recurrenceMonths: 1, category: "Deporte" };
    const m = months({ ...base(), transactions: [], bills: [later] });
    expect(m.find((x) => x.month === "2026-12")!.byKind.bill).toBe(40_000_00);
    expect(m.find((x) => x.month === "2027-01")!.byKind.bill ?? 0).toBe(0);
  });

  it("un gasto fijo se proyecta todos los meses", () => {
    const gym = { id: "b", provider: "OTRO" as const, period: "2026-12", dueDate: "2026-12-10", amountCents: 40_000_00, paid: false, label: "Gimnasio", recurring: true, series: "OTRO:gimnasio", recurrenceMonths: 1, category: "Deporte" };
    const m = months({ ...base(), transactions: [], bills: [gym] });
    expect(m.find((x) => x.month === "2027-02")!.byKind.bill).toBeGreaterThan(40_000_00);
  });

  it("si ya registraste el sueldo, no se cuenta otra vez y el próximo cobro pasa al mes siguiente", () => {
    const ctx = { ...ctxFor("2026-12-03"), salaryHistory: [{ id: "s", period: "2026-11", date: "2026-12-03", amountCents: 430_000_00, accountName: "Banco" }] };
    expect(incomeIn(ctx, "2026-12")).toBe(Math.round((500_000_00 * 44) / 184));
    expect(nextIncome(ctx).salary.date).toBe("2027-01-06");
  });
});

describe("gastos fijos no mensuales", () => {
  it("un gasto trimestral entra solo en los meses que toca", () => {
    const c = ctxFor("2026-11-24");
    const seguro = { id: "s", provider: "OTRO" as const, period: "2026-11", dueDate: "2026-11-10", amountCents: 120_000_00, paid: true, label: "Seguro", recurring: true, series: "OTRO:seguro", recurrenceMonths: 3, category: "Hogar" };
    const ctx = { ...c, demo: false, bills: [seguro], billHistory: {}, installments: [], goals: [], rent: null, transactions: [], avgVariableSpendCents: 0 } as FinanceContext;
    const m = projectCashflow(buildCashflowInput(ctx)).months;
    expect(m.filter((x) => (x.byKind.bill ?? 0) > 0).map((x) => x.month)).toEqual(["2027-02"]);
  });
});

describe("flujo de caja: cuánto te sobra y lo ahorrado", () => {
  it("separa gastos de aportes y suma lo ya aportado fuera de tus cuentas", () => {
    const base = ctxFor("2026-12-10");
    const contribution = (amountCents: number, toAccountId: string | null) =>
      ({ id: String(amountCents), goalId: "g", date: "2026-11-30", amountCents, fromAccountId: null, fromAccountName: null, fromAmountCents: null, toAccountId, toAccountName: null, destination: null, note: null }) as FinanceContext["goals"][number]["contributions"][number];
    const ctx: FinanceContext = {
      ...base,
      accounts: [{ id: "banco", name: "Banco", kind: "banco", currency: "ARS", balanceCents: 300_000_00 } as FinanceContext["accounts"][number]],
      goals: [
        {
          id: "g",
          name: "Viaje",
          targetCents: 2_000_000_00,
          // 150.000 guardados en efectivo + 50.000 que quedaron en el banco (ya están en "cuentas").
          savedCents: 200_000_00,
          monthlyContributionCents: 100_000_00,
          targetDate: null,
          currency: "ARS",
          contributions: [contribution(150_000_00, null), contribution(50_000_00, "banco")],
        },
      ],
    };
    const proj = projectCashflow(buildCashflowInput(ctx));
    const { opening, months } = cashflowSummary(ctx, proj);
    expect(opening).toBe(300_000_00);
    const jan = months.find((m) => m.month === "2027-01")!;
    const janRaw = proj.months.find((m) => m.month === "2027-01")!;
    expect(jan.goalCents).toBe(100_000_00);
    expect(jan.spendCents).toBe(janRaw.outflowCents - 100_000_00);
    expect(jan.surplusCents).toBe(jan.incomeCents - jan.spendCents);
    expect(jan.cashCents).toBe(janRaw.closingCents);
    // Ahorrado = efectivo guardado + aportes proyectados de dic (lo que falta) y ene.
    const goalsUntilJan = months.filter((m) => m.month <= "2027-01").reduce((s, m) => s + m.goalCents, 0);
    expect(jan.savedCents).toBe(150_000_00 + goalsUntilJan);
    expect(jan.totalCents).toBe(jan.cashCents + jan.savedCents);
  });
});

describe("tablero: lo que ya separaste para objetivos", () => {
  it("muestra el aporte del mes desde una cuenta y no lo vuelve a restar", () => {
    const base = ctxFor("2026-12-04");
    const contribution = { id: "c", goalId: "g", date: "2026-12-04", amountCents: 200_000_00, fromAccountId: "a", fromAccountName: "BBVA", toAccountId: null, toAccountName: null, fromAmountCents: null, destination: "FCI", note: null };
    const goal = { id: "g", name: "Mudanza", targetCents: 3_000_000_00, savedCents: 200_000_00, monthlyContributionCents: 0, targetDate: null, currency: "ARS" as const, contributions: [contribution] };
    const old = { ...contribution, id: "old", date: "2026-11-20" };
    const d = buildDashboard({ ...base, goals: [{ ...goal, contributions: [contribution, old] }] } as unknown as FinanceContext);
    expect(d.goalContributedCents).toBe(200_000_00);
    expect(d.safe.goalContributionsCents).toBe(0);
  });
});

describe("aguinaldo antes del sueldo", () => {
  const account = { id: "a", name: "Banco", kind: "banco" as const, openingBalanceCents: 0, balanceSetAt: "", balanceCents: 0, currency: "ARS" as const, closingDay: null, dueDay: null };
  const base = () => {
    const c = ctxFor("2026-12-14");
    return { ...c, demo: false, bills: [], installments: [], goals: [], rent: null, transactions: [], movements: [], accounts: [account], settings: { ...c.settings, bufferCents: 0 } };
  };
  const sac = Math.round((500_000_00 * 44) / 184);

  it("se muestra aparte: lo de hoy sale solo de la plata que tenés", () => {
    const d = buildDashboard(base());
    expect(d.basis).toBe("saldo");
    expect(d.safe.remainingCents).toBe(0);
    expect(d.safe.incomeBefore).toMatchObject({ date: "2026-12-18", amountCents: sac, leftCents: sac });
  });

  it("cuando cargás el aguinaldo, deja de sumarse (no se cuenta dos veces)", () => {
    const got = { id: "s", date: "2026-12-18", description: "Aguinaldo", category: "Ingresos", amountCents: sac, isIncome: true, paymentMethod: "transferencia" as const, installments: 1, owedCents: 0, reimbursedCents: 0 };
    const ctx = { ...base(), today: "2026-12-18", movements: [got] } as unknown as FinanceContext;
    expect(nextIncome(ctx).sac).toBeNull();
    expect(buildDashboard(ctx).safe.incomeBefore).toBeUndefined();
    expect(projectCashflow(buildCashflowInput(ctx)).months[0].incomeCents).toBe(0);
  });
});

describe("aporte del mes a un objetivo (voy a aportar / ya aporté / este mes no)", () => {
  const account = { id: "a", name: "Banco", kind: "banco" as const, openingBalanceCents: 0, balanceSetAt: "", balanceCents: 0, currency: "ARS" as const, closingDay: null, dueDay: null };
  const goal = (monthMarks: Record<string, "done" | "skip"> = {}) => ({
    id: "g", name: "Mudanza", targetCents: 2_800_000_00, savedCents: 0, monthlyContributionCents: 900_000_00, targetDate: "2027-03-03", currency: "ARS" as const, contributions: [], monthMarks,
  });
  const ctx = (today: string, marks?: Record<string, "done" | "skip">) => {
    const c = ctxFor(today);
    return { ...c, demo: false, bills: [], installments: [], goals: [goal(marks)], rent: null, transactions: [], movements: [], accounts: [account], avgVariableSpendCents: 0, observedVariableSpendCents: 0, settings: { ...c.settings, bufferCents: 0 } } as unknown as FinanceContext;
  };
  const sac = Math.round((500_000_00 * 44) / 184);
  const decGoal = (c: FinanceContext) => projectCashflow(buildCashflowInput(c)).months[0].byKind.goal ?? 0;

  it("pendiente con el aguinaldo por cobrar: sale del aguinaldo, no de la plata de hoy", () => {
    const d = buildDashboard(ctx("2026-12-15"));
    expect(d.goalSource).toEqual({ from: "aguinaldo", date: "2026-12-18" });
    expect(d.goalPendingCents).toBe(900_000_00);
    expect(d.safe.remainingCents).toBe(0);
    expect(d.safe.incomeBefore).toMatchObject({ goalsCents: 900_000_00, leftCents: sac - 900_000_00 });
  });

  it("antes del cobro del mes, sale del sueldo", () => {
    const d = buildDashboard(ctx("2026-12-01"));
    expect(d.goalSource).toEqual({ from: "sueldo", date: "2026-12-03" });
    expect(d.safe.goalContributionsCents).toBe(0);
  });

  it("sin cobros que falten en el mes, sale de la plata de hoy", () => {
    const d = buildDashboard(ctx("2026-12-20"));
    expect(d.goalSource).toEqual({ from: "hoy" });
    expect(d.safe.goalContributionsCents).toBe(900_000_00);
    expect(d.safe.remainingCents).toBe(-900_000_00);
  });

  it("'ya aporté' y 'este mes no' sacan el aporte del mes de todos lados; el mes que viene vuelve a contar", () => {
    expect(decGoal(ctx("2026-12-15"))).toBe(900_000_00);
    for (const mark of ["done", "skip"] as const) {
      const c = ctx("2026-12-20", { "2026-12": mark });
      const d = buildDashboard(c);
      expect(d.goalPendingCents).toBe(0);
      expect(d.safe.remainingCents).toBe(0);
      expect(decGoal(c)).toBe(0);
      expect(projectCashflow(buildCashflowInput(c)).months[1].byKind.goal).toBe(900_000_00);
    }
  });
});

describe("flujo de caja: el día a día estimado va aparte", () => {
  it("separa lo seguro de lo estimado y calcula las cuentas solo con lo seguro", () => {
    const c = ctxFor("2026-12-15");
    const ctx = { ...c, demo: false, installments: [], goals: [], rent: null, accounts: [], avgVariableSpendCents: 300_000_00, observedVariableSpendCents: 300_000_00 } as unknown as FinanceContext;
    const est = restOfMonthEstimate(ctx);
    const { months } = cashflowSummary(ctx, projectCashflow(buildCashflowInput(ctx)));
    expect(months[0].projectedCents).toBe(est.restCents);
    expect(months[0].knownSpendCents + months[0].projectedCents).toBe(months[0].spendCents);
    expect(months[1].projectedCents).toBeGreaterThan(0);
    expect(months[1].cashKnownCents).toBe(months[1].cashCents + months[0].projectedCents + months[1].projectedCents);
  });
});

describe("te deben", () => {
  it("agrupa por persona lo que falta devolver, de cualquier mes", () => {
    const r = owedByPerson([
      { id: "1", date: "2026-12-04", description: "Comida Maluco", owedByName: "Valentino", owedCents: 49_200_00, reimbursedCents: 0 },
      { id: "2", date: "2026-12-11", description: "Desfile comida", owedByName: "Agus", owedCents: 11_000_00, reimbursedCents: 11_000_00 },
      { id: "3", date: "2026-11-20", description: "Pizza", owedByName: "valentino ", owedCents: 5_000_00, reimbursedCents: 1_000_00 },
    ]);
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ name: "Valentino", pendingCents: 53_200_00 });
    expect(r[0].items.map((i) => i.id)).toEqual(["1", "3"]);
  });
});

describe("gastos fijos por categoría", () => {
  const bill = (id: string, label: string, period: string, amountCents: number, category: string | null, extra: object = {}) => ({
    id, provider: "OTRO" as const, period, dueDate: `${period}-10`, amountCents, paid: false, label, recurring: true, series: `OTRO:${label.toLowerCase()}`, recurrenceMonths: 1, category, ...extra,
  });
  it("toma la última boleta de cada gasto fijo mensual y deja afuera sueltos y préstamos", () => {
    const f = fixedByCategory({
      bills: [
        bill("1", "Gimnasio", "2026-12", 50_000_00, "Deporte"),
        bill("2", "Internet", "2026-12", 35_000_00, "Servicios"),
        bill("3", "Internet", "2027-01", 35_180_00, "Servicios"),
        bill("4", "Linea Movil", "2027-01", 14_000_00, "Servicios"),
        bill("5", "Nafta", "2026-12", 6_000_00, "Traslados", { recurring: false }),
        bill("6", "Prestamo", "2026-12", 55_000_00, "Préstamos"),
        { ...bill("7", "EDES (luz)", "2026-12", 20_000_00, null), provider: "EDES" as const, series: "EDES", recurring: false },
      ],
    });
    expect(f.Deporte).toEqual({ cents: 50_000_00, labels: ["Gimnasio"] });
    expect(f.Servicios.cents).toBe(35_180_00 + 14_000_00 + 20_000_00);
    expect(f.Traslados).toBeUndefined();
    expect(f["Préstamos"]).toBeUndefined();
  });
});

describe("objetivo con fecha: cuánto separar de cada cobro", () => {
  it("reparte lo que falta en proporción a los cobros hasta la fecha (aguinaldo incluido)", () => {
    const c = ctxFor("2026-12-14");
    const ctx = { ...c, demo: false, movements: [] } as FinanceContext;
    const pp = goalPerPayday(ctx, { targetCents: 2_000_000_00, savedCents: 0, targetDate: "2027-03-03", currency: "ARS" })!;
    expect(pp.incomes.map((i) => `${i.date} ${i.label}`)).toEqual(["2026-12-18 Aguinaldo", "2027-01-06 Sueldo", "2027-02-03 Sueldo", "2027-03-03 Sueldo"]);
    const total = pp.incomes.reduce((s, i) => s + i.amountCents, 0);
    expect(pp.share).toBeCloseTo(2_000_000_00 / total);
    expect(pp.leftCents).toBe(total - 2_000_000_00);
    expect(pp.tone).toBe("warn"); // 65 % de lo que entra
  });

  it("sin fecha o ya cumplido no dice nada", () => {
    const ctx = { ...ctxFor("2026-12-14"), movements: [] } as FinanceContext;
    expect(goalPerPayday(ctx, { targetCents: 100, savedCents: 0, targetDate: null })).toBeNull();
    expect(goalPerPayday(ctx, { targetCents: 100, savedCents: 100, targetDate: "2027-03-03" })).toBeNull();
  });
});

describe("gasto previsto por mes", () => {
  it("este mes sigue el ritmo real; desde el que viene, lo que planeaste", () => {
    const c = ctxFor("2026-12-14");
    const ctx = { ...c, demo: false, bills: [], billHistory: {}, installments: [], goals: [], rent: null, transactions: [], movements: [], avgVariableSpendCents: 100_000_00, observedVariableSpendCents: 600_000_00 } as FinanceContext;
    const input = buildCashflowInput(ctx);
    const rest = input.oneOff.find((x) => x.label === "Día a día, resto del mes (estimado)");
    expect(rest?.amountCents).toBe(600_000_00);
    const rec = input.recurring.find((x) => x.label === "Día a día (estimado)");
    expect(rec?.amountCents).toBe(Math.round(100_000_00 * (1 + ctx.settings.monthlyInflation)));
  });
});
