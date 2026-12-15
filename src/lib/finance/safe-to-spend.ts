import type { Cents, ISODate } from "@/types/finance";
import { daysInMonth, diffDays, lastDayOfMonth, monthOf, parseISODate } from "./dates";

/**
 * Cuánto puedo gastar (safe-to-spend).
 *
 *   Disponible del mes = Ingreso neto − Vencimientos y cuotas del mes − Aporte a objetivos
 *   Restante           = Disponible del mes − Gastado en el mes
 *   Por día            = Restante / días que quedan (incluye hoy)
 */

export interface Obligation {
  label: string;
  amountCents: Cents;
  dueDate: ISODate;
  paid?: boolean;
}

export interface SafeToSpendInput {
  /** Fecha de cálculo; define el mes. */
  today: ISODate;
  /** Ingreso neto del mes (liquidado si lo hay, si no el estimado). */
  netIncomeCents: Cents;
  /** Vencimientos, cuotas y alquiler del mes (pagados o no). */
  obligations: Obligation[];
  /** Total a separar este mes para objetivos de ahorro. */
  goalContributionsCents: Cents;
  /** Gasto variable ya hecho en el mes (no incluye las obligaciones). */
  spentSoFarCents: Cents;
  /** Margen mínimo que no se considera disponible (colchón). */
  bufferCents?: Cents;
}

export type SafeToSpendStatus = "ok" | "tight" | "over";

export interface SafeToSpendResult {
  month: string;
  netIncomeCents: Cents;
  obligationsCents: Cents;
  pendingObligationsCents: Cents;
  goalContributionsCents: Cents;
  bufferCents: Cents;
  /** Lo que el mes permite gastar en variable. */
  availableMonthCents: Cents;
  /** Lo que queda después de lo ya gastado. */
  remainingCents: Cents;
  daysLeft: number;
  perDayCents: Cents;
  perWeekCents: Cents;
  /** Ritmo ideal: cuánto se "debería" haber gastado a esta altura del mes. */
  expectedSpentByTodayCents: Cents;
  status: SafeToSpendStatus;
  /** Vencimientos del mes que viene que caen antes del cobro: no se restan, se avisan. */
  upcoming?: Obligation[];
  /** Lo que entra antes del próximo cobro (aguinaldo): no se suma a lo de hoy, se muestra aparte. */
  incomeBefore?: IncomeBeforeResult;
}

export interface IncomeBeforeResult {
  label: string;
  date: ISODate;
  amountCents: Cents;
  /** Vencimientos que caen desde ese día y se pagan con esa plata. */
  covered: Obligation[];
  coveredCents: Cents;
  /** Aportes a objetivos de este mes que separás de esa plata (no de la de hoy). */
  goalsCents: Cents;
  /** Lo que queda de esa plata después de esos vencimientos y aportes. */
  leftCents: Cents;
  /** Desde ese día hasta el cobro: cuánto por día. */
  perDayCents: Cents;
  daysLeft: number;
}

export function calculateSafeToSpend(input: SafeToSpendInput): SafeToSpendResult {
  const month = monthOf(input.today);
  const inMonth = input.obligations.filter((o) => monthOf(o.dueDate) === month);
  const obligationsCents = inMonth.reduce((s, o) => s + o.amountCents, 0);
  const pendingObligationsCents = inMonth
    .filter((o) => !o.paid)
    .reduce((s, o) => s + o.amountCents, 0);
  const bufferCents = input.bufferCents ?? 0;

  const availableMonthCents =
    input.netIncomeCents - obligationsCents - input.goalContributionsCents - bufferCents;
  const remainingCents = availableMonthCents - input.spentSoFarCents;

  const daysLeft = diffDays(input.today, lastDayOfMonth(month)) + 1;
  const perDayCents = remainingCents > 0 ? Math.floor(remainingCents / daysLeft) : 0;
  const perWeekCents = remainingCents > 0 ? Math.min(remainingCents, perDayCents * 7) : 0;

  const totalDays = daysInMonth(month);
  const dayOfMonth = parseISODate(input.today).day;
  const expectedSpentByTodayCents =
    availableMonthCents > 0
      ? Math.round((availableMonthCents * (dayOfMonth - 1)) / totalDays)
      : 0;

  let status: SafeToSpendStatus = "ok";
  if (remainingCents < 0) status = "over";
  else if (input.spentSoFarCents > expectedSpentByTodayCents * 1.1 || remainingCents < availableMonthCents * 0.1)
    status = "tight";

  return {
    month,
    netIncomeCents: input.netIncomeCents,
    obligationsCents,
    pendingObligationsCents,
    goalContributionsCents: input.goalContributionsCents,
    bufferCents,
    availableMonthCents,
    remainingCents,
    daysLeft,
    perDayCents,
    perWeekCents,
    expectedSpentByTodayCents,
    status,
  };
}

export interface SafeFromBalanceInput {
  today: ISODate;
  /** Plata disponible hoy (suma de cuentas). */
  balanceCents: Cents;
  /** Día del próximo cobro: hasta ahí tiene que alcanzar la plata (ese día todavía cuenta). */
  untilDate: ISODate;
  /** Vencimientos impagos; se restan los de este mes (y atrasados) que vencen hasta el próximo cobro. */
  obligations: Obligation[];
  goalContributionsCents: Cents;
  bufferCents?: Cents;
  /**
   * Lo que entra antes del próximo cobro (p. ej. el aguinaldo). No se suma a la plata de hoy: hasta ese día
   * se reparte lo que tenés; los vencimientos desde ese día se pagan con esa plata y lo que sobra se muestra aparte.
   */
  incomeBefore?: { label: string; date: ISODate; amountCents: Cents };
  /** Aportes a objetivos de este mes que salen de `incomeBefore` en vez de la plata de hoy. */
  goalsFromIncomeCents?: Cents;
}

/**
 * "Cuánto puedo gastar" a partir de la plata que tenés hoy (cuentas), repartida hasta el próximo cobro.
 * Lo ya gastado ya salió del saldo, así que no se vuelve a restar.
 */
export function calculateSafeFromBalance(input: SafeFromBalanceInput): SafeToSpendResult {
  const month = monthOf(input.today);
  // Solo lo que vence este mes (o ya venció): lo del mes que viene se paga con el próximo sueldo.
  const monthEnd = lastDayOfMonth(month);
  const cutoff = input.untilDate < monthEnd ? input.untilDate : monthEnd;
  const inc = input.incomeBefore && input.incomeBefore.date >= input.today && input.incomeBefore.date <= input.untilDate ? input.incomeBefore : null;
  const due = input.obligations.filter((o) => !o.paid && o.dueDate <= cutoff);
  // Con un cobro antes del sueldo, lo que vence desde ese día se paga con esa plata, no con la de hoy.
  const pending = inc ? due.filter((o) => o.dueDate < inc.date) : due;
  const covered = inc ? due.filter((o) => o.dueDate >= inc.date) : [];
  const upcoming = input.obligations.filter((o) => !o.paid && o.dueDate > cutoff && o.dueDate <= input.untilDate);
  const pendingObligationsCents = pending.reduce((s, o) => s + o.amountCents, 0);
  const bufferCents = input.bufferCents ?? 0;
  const availableMonthCents = input.balanceCents - pendingObligationsCents - input.goalContributionsCents - bufferCents;
  const remainingCents = availableMonthCents;
  // La plata de hoy tiene que durar hasta el día anterior al próximo ingreso.
  const daysLeft = Math.max(1, inc ? diffDays(input.today, inc.date) : diffDays(input.today, input.untilDate) + 1);
  let incomeBefore: IncomeBeforeResult | undefined;
  if (inc) {
    const coveredCents = covered.reduce((s, o) => s + o.amountCents, 0);
    const goalsCents = input.goalsFromIncomeCents ?? 0;
    const leftCents = inc.amountCents - coveredCents - goalsCents + Math.min(0, remainingCents);
    const incDays = Math.max(1, diffDays(inc.date, input.untilDate) + 1);
    incomeBefore = { ...inc, covered, coveredCents, goalsCents, leftCents, perDayCents: leftCents > 0 ? Math.floor(leftCents / incDays) : 0, daysLeft: incDays };
  }
  const perDayCents = remainingCents > 0 ? Math.floor(remainingCents / daysLeft) : 0;
  const perWeekCents = remainingCents > 0 ? Math.min(remainingCents, perDayCents * 7) : 0;
  return {
    month,
    netIncomeCents: input.balanceCents,
    obligationsCents: pendingObligationsCents,
    pendingObligationsCents,
    goalContributionsCents: input.goalContributionsCents,
    bufferCents,
    availableMonthCents,
    remainingCents,
    daysLeft,
    perDayCents,
    perWeekCents,
    expectedSpentByTodayCents: 0,
    status: remainingCents < 0 ? "over" : remainingCents === 0 || remainingCents < input.balanceCents * 0.1 ? "tight" : "ok",
    upcoming,
    incomeBefore,
  };
}
