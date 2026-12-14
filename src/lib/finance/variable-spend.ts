import type { ISODate } from "@/types/finance";
import { addMonths, diffDays, monthOf } from "./dates";

/** Menos de esta cantidad de días con datos no alcanza para estimar un ritmo. */
const MIN_DAYS = 7;
const DAYS_PER_MONTH = 30.4;

/**
 * Gasto variable por mes para proyectar el flujo de caja.
 *
 * Se mira el ritmo diario desde que hay datos (como mucho, los últimos 3 meses más el actual) y se lo
 * lleva a un mes. Así un mes que arrancó a la mitad (empezaste a usar la app el 25) no cuenta como un
 * mes entero con casi nada de gasto, que era lo que hacía que la proyección prometiera de más.
 *
 * Con muy pocos días (menos de una semana) se usa el promedio por mes de lo que haya.
 */
export function projectedVariableSpend(rows: { date: ISODate; cents: number }[], today: ISODate): number {
  const windowStart = `${addMonths(monthOf(today), -3)}-01` as ISODate;
  const inWindow = rows.filter((r) => r.date >= windowStart && r.date <= today);
  if (!inWindow.length) return 0;
  const first = inWindow.reduce((m, r) => (r.date < m ? r.date : m), inWindow[0].date);
  const days = diffDays(first, today) + 1;
  const total = inWindow.reduce((s, r) => s + r.cents, 0);
  if (days < MIN_DAYS) {
    const months = new Set(inWindow.map((r) => monthOf(r.date))).size;
    return Math.round(total / months);
  }
  return Math.round((total / days) * DAYS_PER_MONTH);
}
