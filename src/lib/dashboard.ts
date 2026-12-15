import type { ISODate, YearMonth } from "@/types/finance";
import {
  addDays,
  addMonths,
  diffDays,
  calculateSafeFromBalance,
  calculateSafeToSpend,
  budgetExpenses,
  computeBudgets,
  daysInMonth,
  detectBillAnomaly,
  groupDueItems,
  monthRange,
  nextRentAdjustment,
  projectCashflow,
  rentAt,
  rentByMonth,
  sacPayment,
  salaryPayment,
  toISODate,
  lastDayOfMonth,
  buildMoneyPlan,
  isMultiCuota,
  fixedTerm,
  monthOf,
  type CashflowInput,
  type DueItem,
} from "@/lib/finance";
import { availableBalance, isSpendableAccount, isVariableSpend, type FinanceContext, type TxView } from "@/lib/data/context";
import { isLoan, monthLabel } from "@/lib/labels";

/** Arma los números del tablero a partir del contexto (base real o datos de ejemplo). */

function dayOfMonth(month: string, day: number) {
  const [y, m] = month.split("-").map(Number);
  return toISODate(y, m, Math.min(day, daysInMonth(month)));
}

export function rentOptions(ctx: FinanceContext) {
  return { projectedMonthlyInflation: ctx.settings.monthlyInflation };
}

export function currentRent(ctx: FinanceContext): number {
  return ctx.rent ? rentAt(ctx.rent, ctx.indices, ctx.today, rentOptions(ctx)) : 0;
}

export function dueItems(ctx: FinanceContext): DueItem[] {
  const items: DueItem[] = ctx.bills.map((b) => ({
    id: b.id,
    label: b.label,
    amountCents: b.amountCents,
    dueDate: b.dueDate,
    paid: b.paid,
    kind: "bill",
  }));
  if (ctx.rent) {
    const due = dayOfMonth(ctx.month, ctx.rent.dueDay);
    // El pago del alquiler no se registra todavía: se asume pagado pasado el día de vencimiento.
    items.push({ id: "rent", label: "Alquiler", amountCents: currentRent(ctx), dueDate: due, paid: ctx.today > due, kind: "rent" });
  }
  const inst = ctx.installments.filter((i) => i.month === ctx.month);
  if (inst.length) {
    items.push({
      id: "installments",
      label: `Cuotas del mes (${inst.length})`,
      amountCents: inst.reduce((s, i) => s + i.amountCents, 0),
      dueDate: inst.reduce((d, i) => (i.dueDate > d ? i.dueDate : d), inst[0].dueDate),
      paid: false,
      kind: "card",
    });
  }
  return items;
}

/** Suma de la última boleta de cada servicio y gasto fijo: base para proyectar servicios. */
function latestBillsTotal(ctx: FinanceContext): number {
  const latest = new Map<string, { period: string; amountCents: number }>();
  for (const [series, hist] of Object.entries(ctx.billHistory)) {
    for (const h of hist) if (!latest.has(series) || h.period > latest.get(series)!.period) latest.set(series, h);
  }
  for (const b of ctx.bills) {
    if (b.provider === "OTRO" && (!b.recurring || b.recurrenceMonths > 1)) continue; // sueltos y no mensuales van aparte
    if (!latest.has(b.series) || b.period > latest.get(b.series)!.period) latest.set(b.series, b);
  }
  return [...latest.values()].reduce((s, b) => s + b.amountCents, 0);
}

/**
 * Gastos fijos mensuales por categoría (la última boleta de cada uno): el piso de cada tope.
 * Los servicios conocidos (luz, gas, internet) sin categoría van a "Servicios".
 */
export function fixedByCategory(ctx: Pick<FinanceContext, "bills">): Record<string, { cents: number; labels: string[] }> {
  const latest = new Map<string, FinanceContext["bills"][number]>();
  for (const b of ctx.bills) {
    const monthly = b.provider === "OTRO" ? b.recurring && b.recurrenceMonths === 1 : b.recurrenceMonths <= 1;
    if (!monthly) continue;
    const cur = latest.get(b.series);
    if (!cur || b.period > cur.period) latest.set(b.series, b);
  }
  const out: Record<string, { cents: number; labels: string[] }> = {};
  for (const b of latest.values()) {
    const cat = b.category ?? "Servicios";
    if (isLoan(cat)) continue;
    const e = (out[cat] ??= { cents: 0, labels: [] });
    e.cents += b.amountCents;
    e.labels.push(b.label);
  }
  return out;
}

/** Próximas apariciones (en la ventana, después de este mes) de los gastos fijos que se repiten cada 2 o más meses. */
export function spacedRecurring(ctx: Pick<FinanceContext, "bills" | "month">, window: string[]) {
  const latest = new Map<string, FinanceContext["bills"][number]>();
  for (const b of ctx.bills) {
    if (!b.recurring || b.recurrenceMonths <= 1) continue;
    const cur = latest.get(b.series);
    if (!cur || b.period > cur.period) latest.set(b.series, b);
  }
  const out: { month: string; label: string; amountCents: number }[] = [];
  const last = window[window.length - 1];
  for (const b of latest.values()) {
    let month = !b.paid && b.period > ctx.month ? b.period : addMonths(b.period, b.recurrenceMonths);
    for (; month <= last; month = addMonths(month, b.recurrenceMonths)) if (month > ctx.month) out.push({ month, label: b.label, amountCents: b.amountCents });
  }
  return out;
}

/** Datos para el calendario de cobro (día hábil de pago y fecha de ingreso). */
export function payrollInput(ctx: FinanceContext) {
  return { monthlyNetCents: ctx.netIncomeCents, hireDate: ctx.profile?.hireDate ?? null, paydayBusinessDay: ctx.settings.paydayBusinessDay };
}

/** ¿Ya registraste el cobro del sueldo de ese mes trabajado? */
export function salaryReceived(ctx: Pick<FinanceContext, "salaryHistory">, accrualMonth: string) {
  return ctx.salaryHistory.some((r) => r.period === accrualMonth);
}

/** Sueldo que todavía no cobraste (para precargar el ingreso "Es mi sueldo"). */
export function pendingSalary(ctx: FinanceContext): { period: string; amountCents: number; date: string } | null {
  const pay = payrollInput(ctx);
  for (const month of [ctx.month, addMonths(ctx.month, 1)]) {
    const p = salaryPayment(month, pay);
    if (p.amountCents > 0 && !salaryReceived(ctx, p.accrualMonth)) return { period: p.accrualMonth, amountCents: p.amountCents, date: p.date };
  }
  return null;
}

/**
 * Si ya cargaste el aguinaldo: un ingreso que dice "aguinaldo" o "SAC", desde 20 días antes de la fecha
 * estimada. Así no se cuenta dos veces (lo cargado y lo estimado).
 */
export function sacReceived(ctx: Pick<FinanceContext, "movements">, sacDate: ISODate) {
  const from = addDays(sacDate, -20);
  return ctx.movements.some((t) => t.isIncome && t.date >= from && /aguinaldo|\bsac\b/i.test(`${t.description ?? ""} ${t.category ?? ""}`));
}

/** Próximo cobro de sueldo (y aguinaldo si cae antes del siguiente sueldo). */
export function nextIncome(ctx: FinanceContext) {
  const pay = payrollInput(ctx);
  // El cobro es por la tarde: el mismo día todavía cuenta como pendiente, salvo que ya lo hayas registrado.
  let salary = salaryPayment(ctx.month, pay);
  if (ctx.today > salary.date || salary.amountCents === 0 || salaryReceived(ctx, salary.accrualMonth)) salary = salaryPayment(addMonths(ctx.month, 1), pay);
  const sac = [ctx.month, addMonths(ctx.month, 1)].map((m) => sacPayment(m, pay)).find((x) => x && x.date >= ctx.today && !sacReceived(ctx, x.date)) ?? null;
  return { salary, sac, prorated: salary.days < 30 };
}

/**
 * Entrada del flujo de caja. El saldo inicial es lo que tenés HOY, así que el mes en curso
 * solo suma lo que falta: boletas impagas, el resto del gasto variable, el alquiler si no venció,
 * las cuotas del mes y el sueldo si todavía no lo cobraste. Desde el mes que viene, todo completo.
 */
export function buildCashflowInput(ctx: FinanceContext, months = 6): CashflowInput {
  const window = monthRange(ctx.month, months);
  const next = addMonths(ctx.month, 1);
  const infl = ctx.settings.monthlyInflation;
  const grow = (c: number) => Math.round(c * (1 + infl));
  const pay = payrollInput(ctx);
  const spentThisMonth = ctx.transactions.filter(isVariableSpend).reduce((s, t) => s + t.amountCents - t.owedCents, 0);
  // El gasto variable se proyecta con el promedio de meses anteriores: un gasto suelto de este mes no se repite.
  // Este mes sigue el ritmo real; desde el mes que viene, lo que planeaste (si lo cargaste).
  const variable = ctx.avgVariableSpendCents;
  const variableNow = ctx.observedVariableSpendCents ?? variable;
  const services = latestBillsTotal(ctx);
  const rent = ctx.rent ? rentByMonth(ctx.rent, ctx.indices, window, rentOptions(ctx)) : new Map<string, number>();
  const goals = ctx.goals.filter((g) => g.monthlyContributionCents > 0 && g.savedCents < g.targetCents);
  const rentDue = ctx.rent ? dayOfMonth(ctx.month, ctx.rent.dueDay) : null;
  const unpaidBills = ctx.bills.filter((b) => !b.paid && b.dueDate.slice(0, 7) <= ctx.month).reduce((s, b) => s + b.amountCents, 0);
  // Vencimientos sueltos de meses que vienen (p. ej. "lo pago el mes que viene"): entran una sola vez.
  const laterOneOffs = ctx.bills.filter((b) => !b.paid && !b.recurring && b.provider === "OTRO" && b.dueDate.slice(0, 7) > ctx.month);
  // Gastos fijos que no son mensuales (trimestral, anual): entran solo en los meses que tocan.
  const spaced = spacedRecurring(ctx, window);
  const out = (kind: "bill" | "expense" | "goal" | "rent" | "installment", label: string, amountCents: number, month = ctx.month) =>
    ({ month, kind, direction: "out" as const, label, amountCents });

  // Mes en curso: solo lo pendiente.
  const thisMonth = [
    ...(unpaidBills ? [out("bill", "Boletas impagas", unpaidBills)] : []),
    ...(variableNow > spentThisMonth ? [out("expense", "Día a día, resto del mes (estimado)", variableNow - spentThisMonth)] : []),
    ...goals.flatMap((g) => {
      const pending = pendingGoalContribution(g, ctx.month);
      return pending > 0 ? [out("goal", g.name, pending)] : [];
    }),
    ...(rentDue && ctx.today <= rentDue && rent.get(ctx.month) ? [out("rent", "Alquiler", rent.get(ctx.month)!)] : []),
  ];

  return {
    startMonth: ctx.month,
    months,
    openingBalanceCents: availableBalance(ctx).cents,
    minBalanceCents: ctx.settings.minBalanceCents,
    recurring: [
      ...(services ? [{ kind: "bill" as const, direction: "out" as const, label: "Servicios", amountCents: grow(services), fromMonth: next, monthlyGrowth: infl, indexed: true }] : []),
      ...(variable ? [{ kind: "expense" as const, direction: "out" as const, label: "Día a día (estimado)", amountCents: grow(variable), fromMonth: next, monthlyGrowth: infl, indexed: true }] : []),
      ...goals.map((g) => ({ kind: "goal" as const, direction: "out" as const, label: g.name, amountCents: g.monthlyContributionCents, fromMonth: next })),
    ],
    installmentPlans: [],
    oneOff: [
      ...thisMonth,
      ...ctx.installments.map((i) => out("installment", i.label, i.amountCents, i.month)),
      ...laterOneOffs.map((b) => out("bill", b.label, b.amountCents, b.dueDate.slice(0, 7))),
      ...spaced.map((x) => out("bill", x.label, x.amountCents, x.month)),
      ...[...rent.entries()].filter(([month]) => month > ctx.month).map(([month, amountCents]) => out("rent", "Alquiler", amountCents, month)),
      // Plazos fijos en pesos: vuelven a estar disponibles (capital + intereses) el mes que vencen.
      ...ctx.accounts
        .filter((a) => a.kind === "plazo_fijo" && (a.currency ?? "ARS") === "ARS" && a.startDate && a.termDays && a.balanceCents > 0)
        .map((a) => ({ a, r: fixedTerm({ principalCents: a.balanceCents, annualRateBps: a.annualRateBps ?? 0, startDate: a.startDate!, termDays: a.termDays! }, ctx.today) }))
        .map(({ a, r }) => ({ month: r.daysLeft > 0 ? monthOf(r.maturityDate) : ctx.month, kind: "income" as const, direction: "in" as const, label: `Vence ${a.name}`, amountCents: r.totalCents }))
        .filter((x) => window.includes(x.month)),
      // Sueldo: entra el N.º día hábil (el del mes anterior, proporcional si entraste a mitad de mes).
      // El del mes en curso cuenta si todavía no se cobró (el día de pago cuenta como pendiente).
      ...window
        .map((month) => ({ month, p: salaryPayment(month, pay) }))
        .filter(({ month, p }) => p.amountCents > 0 && !salaryReceived(ctx, p.accrualMonth) && (month > ctx.month || ctx.today <= p.date))
        .map(({ month, p }) => ({ month, kind: "income" as const, direction: "in" as const, label: p.days < 30 ? `Sueldo (${p.days} días)` : "Sueldo", amountCents: p.amountCents })),
      // Aguinaldo (SAC) estimado: medio sueldo proporcional a los días trabajados del semestre.
      ...window
        .map((month) => ({ month, sac: sacPayment(month, pay) }))
        .filter(({ month, sac }) => sac && (month > ctx.month || (ctx.today <= sac.date && !sacReceived(ctx, sac.date))))
        .map(({ month, sac }) => ({ month, kind: "income" as const, direction: "in" as const, label: "Aguinaldo (SAC)", amountCents: sac!.amountCents })),
    ],
  };
}

/**
 * Cómo se estima el gasto del día a día de lo que queda del mes: tu ritmo real por mes menos lo que
 * ya gastaste este mes (si ya lo pasaste, no se suma nada más).
 */
export function restOfMonthEstimate(ctx: FinanceContext) {
  const spentCents = ctx.transactions.filter(isVariableSpend).reduce((s, t) => s + t.amountCents - t.owedCents, 0);
  const paceCents = ctx.observedVariableSpendCents ?? ctx.avgVariableSpendCents;
  return { spentCents, paceCents, restCents: Math.max(0, paceCents - spentCents) };
}

export interface CashflowSummaryMonth {
  month: YearMonth;
  /** Lo que entra (sueldo, aguinaldo, plazos fijos que vencen). */
  incomeCents: number;
  /** Lo que gastás (alquiler, servicios, cuotas, gastos variables), sin los aportes a objetivos. */
  spendCents: number;
  /** De eso, lo seguro: alquiler, servicios, vencimientos y cuotas. */
  knownSpendCents: number;
  /** De eso, el gasto del día a día estimado (no es seguro). */
  projectedCents: number;
  /** Lo que separás para tus objetivos ese mes. */
  goalCents: number;
  /** Lo que te sobra: entra menos gastás (antes de separar para objetivos). */
  surplusCents: number;
  /** Plata en tus cuentas de uso diario a fin de mes. */
  cashCents: number;
  /** Lo mismo, pero sin contar el gasto del día a día estimado (solo lo seguro). */
  cashKnownCents: number;
  /** Lo ahorrado fuera de esas cuentas: aportes ya hechos, plazos fijos y los aportes proyectados. */
  savedCents: number;
  /** Cuentas + ahorros. */
  totalCents: number;
  bottleneck: boolean;
}

/**
 * El flujo de caja contado como lo piensa una persona: cuánto entra, cuánto gastás, cuánto te sobra,
 * cuánta plata vas a tener en las cuentas y cuánto llevás ahorrado (lo ya aportado a objetivos
 * que no está en tus cuentas de uso diario, los plazos fijos y lo que vas a ir separando).
 */
export function cashflowSummary(ctx: FinanceContext, proj: ReturnType<typeof projectCashflow>): { opening: number; months: CashflowSummaryMonth[] } {
  const byId = new Map(ctx.accounts.map((a) => [a.id, a]));
  // Aportes ya hechos que no quedaron en una cuenta de uso diario (efectivo guardado, FCI, otra cuenta de ahorro).
  const inAccounts = (c: { toAccountId: string | null }) => {
    const to = c.toAccountId ? byId.get(c.toAccountId) : null;
    return Boolean(to && (isSpendableAccount(to) || to.kind === "plazo_fijo"));
  };
  const savedOutside = ctx.goals
    .filter((g) => (g.currency ?? "ARS") === "ARS")
    .reduce((s, g) => s + g.savedCents - g.contributions.filter(inAccounts).reduce((t, c) => t + c.amountCents, 0), 0);
  // Plazos fijos en pesos: son ahorro hasta el mes en que vencen (ahí vuelven a la cuenta).
  const fixedTerms = ctx.accounts
    .filter((a) => a.kind === "plazo_fijo" && (a.currency ?? "ARS") === "ARS" && a.balanceCents > 0)
    .map((a) => ({
      cents: a.balanceCents,
      until: a.startDate && a.termDays ? monthOf(fixedTerm({ principalCents: a.balanceCents, annualRateBps: a.annualRateBps ?? 0, startDate: a.startDate, termDays: a.termDays }, ctx.today).maturityDate) : null,
    }));
  let goalsSoFar = 0;
  let projectedSoFar = 0;
  const months = proj.months.map((m) => {
    const goalCents = m.byKind.goal ?? 0;
    goalsSoFar += goalCents;
    const spendCents = m.outflowCents - goalCents;
    const projectedCents = m.byKind.expense ?? 0;
    projectedSoFar += projectedCents;
    const fixed = fixedTerms.filter((f) => !f.until || m.month < f.until).reduce((s, f) => s + f.cents, 0);
    const savedCents = Math.max(0, savedOutside) + fixed + goalsSoFar;
    return {
      month: m.month,
      incomeCents: m.incomeCents,
      spendCents,
      knownSpendCents: spendCents - projectedCents,
      projectedCents,
      goalCents,
      surplusCents: m.incomeCents - spendCents,
      cashCents: m.closingCents,
      cashKnownCents: m.closingCents + projectedSoFar,
      savedCents,
      totalCents: m.closingCents + savedCents,
      bottleneck: m.bottleneck,
    };
  });
  return { opening: proj.months[0]?.openingCents ?? 0, months };
}

/** "Mi plan": reparto del sueldo, presupuesto sugerido, indicadores y tips con los números reales. */
export function moneyPlan(ctx: FinanceContext, netIncomeCents = ctx.netIncomeCents) {
  const spentByCategory: Record<string, number> = {};
  for (const t of ctx.transactions) {
    if (t.isIncome || t.billId || isMultiCuota(t) || isLoan(t.category)) continue;
    spentByCategory[t.category] = (spentByCategory[t.category] ?? 0) + t.amountCents - t.owedCents;
  }
  const ars = ctx.accounts.filter((a) => (a.currency ?? "ARS") === "ARS" && a.kind !== "tarjeta");
  const operating = ars.filter((a) => a.kind !== "reserva").reduce((s, a) => s + Math.max(0, a.balanceCents), 0);
  const reserve = ars.filter((a) => a.kind === "reserva").reduce((s, a) => s + Math.max(0, a.balanceCents), 0);
  const emergencyGoal = ctx.goals.find((g) => (g.currency ?? "ARS") === "ARS" && /emergencia/i.test(g.name)) ?? null;
  const [, , dd] = ctx.today.split("-").map(Number);
  return {
    plan: buildMoneyPlan({
      netIncomeCents,
      split: ctx.settings.planSplit ?? undefined,
      rentCents: currentRent(ctx),
      servicesCents: latestBillsTotal(ctx),
      cuotasCents: ctx.monthCuotas.reduce((s, c) => s + c.amountCents - c.owedCents, 0),
      spentByCategory,
      avgVariableCents: ctx.observedVariableSpendCents ?? ctx.avgVariableSpendCents,
      dayOfMonth: dd,
      daysInMonth: daysInMonth(ctx.month),
      operatingBalanceCents: ars.length ? operating : 0,
      // La reserva y el objetivo suelen ser la misma plata: se toma el mayor para no contarla dos veces.
      emergencySavedCents: Math.max(reserve, emergencyGoal?.savedCents ?? 0),
      hasEmergencyGoal: Boolean(emergencyGoal),
      // La última inflación mensual publicada por el INDEC; si no hay, la estimada de Configuración.
      monthlyInflation: ctx.indices.ipc?.at(-1)?.rate ?? ctx.settings.monthlyInflation,
      hasBudgets: Object.values(ctx.settings.budgets).some((v) => v > 0),
    }),
    emergencyGoal,
    hasAccounts: ars.length > 0,
  };
}

/**
 * Aviso del día de cobro ("págate primero"): cuánto separar para ahorrar antes de gastar.
 * Solo el día de pago de un sueldo de mes completo (el proporcional del primer mes no cuenta).
 */
export function paydayAlert(ctx: FinanceContext): { title: string; body: string; url: string; tag: string } | null {
  if (ctx.netIncomeCents <= 0) return null;
  const pay = salaryPayment(ctx.month, payrollInput(ctx));
  if (pay.date !== ctx.today || pay.amountCents <= 0 || pay.days < 30 || salaryReceived(ctx, pay.accrualMonth)) return null;
  const { plan } = moneyPlan(ctx);
  const save = plan.blocks.find((b) => b.key === "savings")?.plannedCents ?? 0;
  if (save <= 0) return null;
  const ars = `$${Math.round(save / 100).toLocaleString("es-AR")}`;
  return {
    title: "Hoy cobrás",
    body: `Separá ${ars} para ahorrar antes de gastar (el ${Math.round(plan.split.savings * 100)} % de tu sueldo).`,
    url: "/plan",
    tag: `payday-${ctx.month}`,
  };
}

/** Presupuesto del mes por categoría con lo gastado hasta hoy. */
export function budgetSummary(ctx: FinanceContext) {
  return computeBudgets(ctx.settings.budgets, budgetExpenses(ctx.transactions, ctx.monthCuotas, ctx.month), ctx.today);
}

/**
 * Lo que entra este mes de verdad: los ingresos en pesos que registraste en el mes y, si el sueldo
 * de este mes todavía no llegó, lo que vas a cobrar (el proporcional si entraste a mitad de mes).
 */
export function monthIncome(ctx: FinanceContext): { receivedCents: number; pendingSalary: { date: string; amountCents: number; late: boolean } | null; totalCents: number } {
  const usd = new Set(ctx.accounts.filter((a) => (a.currency ?? "ARS") === "USD").map((a) => a.id));
  const receivedCents = ctx.movements
    .filter((t) => t.isIncome && !isLoan(t.category) && monthOf(t.date) === ctx.month && !(t.accountId && usd.has(t.accountId)))
    .reduce((s, t) => s + t.amountCents, 0);
  const pay = salaryPayment(ctx.month, payrollInput(ctx));
  const pendingSalary = pay.amountCents > 0 && !salaryReceived(ctx, pay.accrualMonth) ? { date: pay.date, amountCents: pay.amountCents, late: pay.date < ctx.today } : null;
  return { receivedCents, pendingSalary, totalCents: receivedCents + (pendingSalary?.amountCents ?? 0) };
}

/**
 * Cuánto te alcanza para los topes por categoría con lo que entra este mes: el mismo reparto de "Mi plan"
 * (alquiler, servicios y cuotas aparte, y el % de ahorro) pero con el ingreso real del mes, no el sueldo completo.
 */
export function incomeBudget(ctx: FinanceContext) {
  const income = monthIncome(ctx);
  const { plan } = moneyPlan(ctx, income.totalCents);
  const availableCents = Object.values(plan.suggestedBudgets).reduce((s, v) => s + v, 0);
  return { ...income, availableCents, savingsPct: plan.split.savings, fixedCents: plan.fixedCents };
}

export function billAnomalies(ctx: FinanceContext) {
  return ctx.bills
    .filter((b) => !b.paid)
    .map((b) => {
      const history = (ctx.billHistory[b.series] ?? []).filter((h) => h.period !== b.period);
      const r = detectBillAnomaly(history, { period: b.period, amountCents: b.amountCents }, { monthlyInflation: ctx.settings.monthlyInflation });
      return { billId: b.id, label: `${b.label} (${monthLabel(b.period)})`, ...r };
    });
}

/**
 * Lo que falta apartar este mes para un objetivo: el aporte mensual menos lo que ya aportaste
 * desde tus cuentas este mes (eso ya bajó el saldo, no se descuenta dos veces).
 * Si marcaste el mes como "ya aporté" o "este mes no", no falta nada.
 */
export function pendingGoalContribution(
  g: {
    monthlyContributionCents: number;
    contributions?: { date: string; amountCents: number; fromAccountId: string | null }[];
    monthMarks?: Record<string, "done" | "skip">;
  },
  month: string,
) {
  if (g.monthMarks?.[month]) return 0;
  const paid = (g.contributions ?? [])
    .filter((c) => c.fromAccountId && c.date.startsWith(month))
    .reduce((s, c) => s + c.amountCents, 0);
  return Math.max(0, g.monthlyContributionCents - paid);
}

export type GoalSource = { from: "hoy" } | { from: "aguinaldo" | "sueldo"; date: ISODate };

export function buildDashboard(ctx: FinanceContext) {
  const items = dueItems(ctx);
  const goalContributionsCents = ctx.goals
    .filter((g) => g.savedCents < g.targetCents)
    .reduce((s, g) => s + pendingGoalContribution(g, ctx.month), 0);
  // Lo que ya separaste este mes desde tus cuentas (ya no está en el saldo: se muestra, no se resta otra vez).
  const goalContributedCents = ctx.goals
    .filter((g) => (g.currency ?? "ARS") === "ARS")
    .flatMap((g) => g.contributions ?? [])
    .filter((c) => c.fromAccountId && c.date.startsWith(ctx.month))
    .reduce((s, c) => s + c.amountCents, 0);
  const spentSoFarCents = ctx.transactions
    .filter(isVariableSpend)
    .reduce((s, t) => s + t.amountCents - t.owedCents, 0);

  const obligations = items.map((d) => ({ label: d.label, amountCents: d.amountCents, dueDate: d.dueDate, paid: d.paid }));
  const paidThisMonth = salaryPayment(ctx.month, payrollInput(ctx)).amountCents;
  const cashAccounts = ctx.accounts.filter(isSpendableAccount);
  const next = ctx.netIncomeCents > 0 ? nextIncome(ctx) : null;

  // Base del cálculo:
  // - "saldo": si cargaste cuentas, la plata que tenés hoy repartida hasta el próximo cobro.
  // - "sin-saldo": todavía no cobraste este mes y no hay cuentas: no hay con qué calcular.
  // - "sueldo": el sueldo del mes menos vencimientos, objetivos y lo ya gastado.
  const basis: "saldo" | "sin-saldo" | "sueldo" = cashAccounts.length ? "saldo" : !ctx.demo && paidThisMonth === 0 ? "sin-saldo" : "sueldo";
  // De dónde sale lo que falta aportar este mes: si antes de fin de mes entra plata (aguinaldo o sueldo),
  // se separa de ese cobro; si no, de la plata que tenés hoy.
  const monthEnd = lastDayOfMonth(ctx.month);
  const sacFirst = next?.sac && next.sac.date <= next.salary.date ? next.sac : null;
  const goalSource: GoalSource =
    basis !== "saldo" || goalContributionsCents === 0
      ? { from: "hoy" }
      : sacFirst && sacFirst.date <= monthEnd
        ? { from: "aguinaldo", date: sacFirst.date }
        : next && next.salary.date <= monthEnd
          ? { from: "sueldo", date: next.salary.date }
          : { from: "hoy" };
  const safe =
    basis === "sueldo"
      ? calculateSafeToSpend({
          today: ctx.today,
          netIncomeCents: paidThisMonth > 0 ? paidThisMonth : ctx.netIncomeCents,
          obligations,
          goalContributionsCents,
          spentSoFarCents,
          bufferCents: ctx.settings.bufferCents,
        })
      : calculateSafeFromBalance({
          today: ctx.today,
          balanceCents: basis === "saldo" ? availableBalance(ctx).cents : 0,
          untilDate: next?.salary.date ?? lastDayOfMonth(ctx.month),
          obligations,
          goalContributionsCents: basis === "saldo" && goalSource.from === "hoy" ? goalContributionsCents : 0,
          goalsFromIncomeCents: goalSource.from === "aguinaldo" ? goalContributionsCents : 0,
          bufferCents: ctx.settings.bufferCents,
          // El aguinaldo que cae antes del sueldo también es plata para llegar al cobro.
          incomeBefore: basis === "saldo" && next?.sac && next.sac.date <= next.salary.date ? { label: "aguinaldo", date: next.sac.date, amountCents: next.sac.amountCents } : undefined,
        });

  return {
    today: ctx.today,
    month: ctx.month,
    safe,
    due: groupDueItems(items, ctx.today),
    cashflow: projectCashflow(buildCashflowInput(ctx)),
    nextRent: ctx.rent ? nextRentAdjustment(ctx.rent, ctx.indices, ctx.today, rentOptions(ctx)) : null,
    rentNow: currentRent(ctx),
    anomalies: billAnomalies(ctx).filter((a) => a.isAnomaly),
    goals: ctx.goals,
    previousMonth: addMonths(ctx.month, -1),
    netIncomeSource: ctx.netIncomeSource,
    nextIncome: next,
    basis,
    budget: budgetSummary(ctx),
    goalContributedCents,
    /** Lo que falta aportar este mes a objetivos (sin los marcados) y de qué plata sale. */
    goalPendingCents: goalContributionsCents,
    goalSource,
  };
}

/** Lo que te deben, agrupado por persona (lo más grande primero). */
export function owedByPerson(rows: Pick<TxView, "id" | "date" | "description" | "owedByName" | "owedCents" | "reimbursedCents">[]) {
  const by = new Map<string, { name: string; pendingCents: number; items: { id: string; date: string; description: string; pendingCents: number }[] }>();
  for (const r of rows) {
    const pending = r.owedCents - r.reimbursedCents;
    if (pending <= 0) continue;
    const name = r.owedByName?.trim() || "Alguien";
    const key = name.toLowerCase();
    const p = by.get(key) ?? by.set(key, { name, pendingCents: 0, items: [] }).get(key)!;
    p.pendingCents += pending;
    p.items.push({ id: r.id, date: r.date, description: r.description, pendingCents: pending });
  }
  return [...by.values()].sort((a, b) => b.pendingCents - a.pendingCents);
}

/** Cobros que faltan (sueldos y aguinaldos estimados) desde hoy hasta una fecha, inclusive. */
export function incomesUntil(ctx: FinanceContext, until: ISODate) {
  const pay = payrollInput(ctx);
  const out: { date: ISODate; label: string; amountCents: number }[] = [];
  if (ctx.netIncomeCents <= 0) return out;
  for (let m = ctx.month; `${m}-01` <= until; m = addMonths(m, 1)) {
    const p = salaryPayment(m, pay);
    if (p.amountCents > 0 && p.date >= ctx.today && p.date <= until && !salaryReceived(ctx, p.accrualMonth)) out.push({ date: p.date, label: "Sueldo", amountCents: p.amountCents });
    const sac = sacPayment(m, pay);
    if (sac && sac.amountCents > 0 && sac.date >= ctx.today && sac.date <= until && !sacReceived(ctx, sac.date)) out.push({ date: sac.date, label: "Aguinaldo", amountCents: sac.amountCents });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * Para un objetivo con fecha: cuánto separar de cada cobro que falta hasta esa fecha, y qué parte de
 * lo que vas a cobrar representa. Más del 70 % es muy difícil (queda poco para vivir).
 */
export function goalPerPayday(ctx: FinanceContext, goal: { targetCents: number; savedCents: number; targetDate: ISODate | null; currency?: string | null }) {
  if (!goal.targetDate || (goal.currency ?? "ARS") !== "ARS") return null;
  const remainingCents = Math.max(0, goal.targetCents - goal.savedCents);
  if (remainingCents === 0) return null;
  const incomes = incomesUntil(ctx, goal.targetDate);
  if (!incomes.length) return null;
  const totalIncomeCents = incomes.reduce((s, i) => s + i.amountCents, 0);
  const share = remainingCents / totalIncomeCents;
  return {
    remainingCents,
    incomes,
    share,
    /** Lo que habría que separar de cada cobro, en proporción a lo que cobrás. */
    perIncome: incomes.map((i) => ({ ...i, saveCents: Math.ceil(i.amountCents * Math.min(1, share)) })),
    /** Para vivir por mes con lo que queda, hasta la fecha. */
    leftPerMonthCents: Math.round(((totalIncomeCents - remainingCents) / Math.max(1, diffDays(ctx.today, goal.targetDate))) * 30.4),
    /** Lo que queda para vivir de esos cobros si separás todo lo del objetivo. */
    leftCents: totalIncomeCents - remainingCents,
    tone: share > 0.7 ? ("bad" as const) : share > 0.5 ? ("warn" as const) : ("good" as const),
  };
}
