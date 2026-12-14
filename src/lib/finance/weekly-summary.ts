import type { ISODate } from "@/types/finance";
import { addDays } from "./dates";
import { isLoan } from "@/lib/labels";

export interface WeeklyRow {
  date: ISODate;
  amountCents: number;
  owedCents?: number | null;
  category: string | null;
  isIncome?: boolean | null;
  billId?: string | null;
}

/** Lunes = 1 … domingo = 7, para una fecha YYYY-MM-DD. */
export function isoWeekday(d: ISODate): number {
  const w = new Date(`${d}T12:00:00Z`).getUTCDay();
  return w === 0 ? 7 : w;
}

const ars = (cents: number) => `$${Math.round(cents / 100).toLocaleString("es-AR")}`;

/**
 * Resumen de la semana que terminó (lunes a domingo), para mandarlo el lunes a la mañana:
 * cuánto gastaste, contra tu promedio de las 8 semanas anteriores, y la categoría que más pesó.
 * Cuenta tu parte de cada gasto (sin lo que te deben) y deja afuera los pagos de servicios y fijos.
 */
export function weeklySummary(rows: WeeklyRow[], today: ISODate): { title: string; body: string; url: string; tag: string } | null {
  if (isoWeekday(today) !== 1) return null;
  const weekStart = addDays(today, -7);
  const mine = (r: WeeklyRow) => Math.max(0, r.amountCents - (r.owedCents ?? 0));
  const spend = rows.filter((r) => !r.isIncome && !r.billId && !isLoan(r.category) && r.date < today);

  const week = spend.filter((r) => r.date >= weekStart);
  const totalCents = week.reduce((s, r) => s + mine(r), 0);
  if (totalCents <= 0) return null;

  // Promedio de las 8 semanas anteriores con gastos (si hay al menos 3 para comparar).
  const prev = new Map<number, number>();
  for (const r of spend) {
    if (r.date >= weekStart || r.date < addDays(weekStart, -56)) continue;
    const idx = Math.floor((Date.parse(weekStart) - Date.parse(r.date) - 1) / (7 * 86_400_000));
    prev.set(idx, (prev.get(idx) ?? 0) + mine(r));
  }
  const avgCents = prev.size >= 3 ? [...prev.values()].reduce((a, b) => a + b, 0) / prev.size : null;

  const byCat = new Map<string, number>();
  for (const r of week) byCat.set(r.category ?? "Otros", (byCat.get(r.category ?? "Otros") ?? 0) + mine(r));
  const [topCat, topCents] = [...byCat.entries()].sort((a, b) => b[1] - a[1])[0];

  let vs = "";
  if (avgCents) {
    const pct = Math.round(((totalCents - avgCents) / avgCents) * 100);
    vs = Math.abs(pct) < 5 ? ", parecido a tu promedio" : pct > 0 ? `, ${pct} % más que tu promedio` : `, ${-pct} % menos que tu promedio`;
  }
  return {
    title: "Tu semana",
    body: `Gastaste ${ars(totalCents)}${vs}. Lo que más: ${topCat} (${ars(topCents)}).`,
    url: "/reporte",
    tag: `weekly-${today}`,
  };
}
