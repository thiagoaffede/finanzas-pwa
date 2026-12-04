import type { Cents, ISODate } from "@/types/finance";
import { addDays, diffDays } from "./dates";

/**
 * Intereses de plazos fijos y cuentas remuneradas (reservas de Mercado Pago, cuentas que pagan
 * interés). En Argentina la tasa que se informa es la TNA (nominal anual) sobre 365 días.
 */

/** "32,5" → 3250 puntos básicos. Devuelve null si no es un número válido. */
export function parseRatePct(text: string): number | null {
  // Una tasa nunca lleva separador de miles: "32,5" y "32.5" valen lo mismo.
  const n = Number(text.trim().replace("%", "").trim().replace(",", "."));
  if (!text.trim() || !Number.isFinite(n) || n < 0 || n > 1000) return null;
  return Math.round(n * 100);
}

/** 3250 → "32,5 %". */
export function formatRateBps(bps: number): string {
  return `${(bps / 100).toLocaleString("es-AR", { maximumFractionDigits: 2 })} %`;
}

/** 3250 → "32,5" (para el input). */
export function rateInputText(bps: number | null | undefined): string {
  return bps ? (bps / 100).toLocaleString("es-AR", { maximumFractionDigits: 2, useGrouping: false }) : "";
}

export interface FixedTerm {
  principalCents: Cents;
  annualRateBps: number;
  startDate: ISODate;
  termDays: number;
}

export interface FixedTermResult {
  maturityDate: ISODate;
  interestCents: Cents;
  totalCents: Cents;
  /** Días que faltan para el vencimiento (0 o negativo = ya venció). */
  daysLeft: number;
  /** Tasa efectiva del período (intereses / capital). */
  periodRate: number;
}

/** Plazo fijo tradicional: interés simple = capital × TNA × días / 365. */
export function fixedTerm(p: FixedTerm, today: ISODate): FixedTermResult {
  const periodRate = (p.annualRateBps / 10_000) * (p.termDays / 365);
  const interestCents = Math.round(p.principalCents * periodRate);
  const maturityDate = addDays(p.startDate, p.termDays);
  return {
    maturityDate,
    interestCents,
    totalCents: p.principalCents + interestCents,
    daysLeft: diffDays(today, maturityDate),
    periodRate,
  };
}

/** Cuenta remunerada: rinde todos los días (interés compuesto diario). */
export function dailyYield(balanceCents: Cents, annualRateBps: number) {
  const daily = annualRateBps / 10_000 / 365;
  const dayCents = Math.round(balanceCents * daily);
  const monthCents = Math.round(balanceCents * (Math.pow(1 + daily, 30) - 1));
  /** Tasa efectiva anual (TEA) con capitalización diaria. */
  const tea = Math.pow(1 + daily, 365) - 1;
  return { dayCents, monthCents, tea };
}
