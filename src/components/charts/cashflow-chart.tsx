"use client";

import { Bar, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis, Line, ComposedChart } from "recharts";
import { BAR_MOTION, LINE_MOTION } from "./motion";
import { formatARS } from "@/lib/finance/money";

export interface CashflowPoint {
  month: string;
  /** Lo que entra (sueldo, aguinaldo…). */
  ingresos: number;
  /** Lo que gastás, sin los aportes a objetivos (incluye el día a día estimado). */
  gastos: number;
  /** De `gastos`, el día a día estimado (no es seguro). Si no se da, todo `gastos` se muestra como seguro. */
  estimado?: number;
  /** Lo que separás para objetivos. */
  objetivos: number;
  /** Plata en tus cuentas a fin de mes. */
  cuentas: number;
  /** Plata en tus cuentas a fin de mes contando solo lo seguro (sin el día a día estimado). */
  cuentasSeguro?: number;
  /** Cuentas + lo ahorrado (si se conoce). */
  total?: number;
  bottleneck: boolean;
}

const MONTHS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const label = (ym: string) => `${MONTHS[Number(ym.slice(5)) - 1]} ${ym.slice(2, 4)}`;
const compact = (cents: number) =>
  new Intl.NumberFormat("es-AR", { notation: "compact", maximumFractionDigits: 1 }).format(cents / 100);

function Row({ name, value, color, strong }: { name: string; value: number; color?: string; strong?: boolean }) {
  return (
    <p className={`flex items-center gap-2 ${strong ? "text-ink" : "text-ink-2"}`}>
      <span className="inline-block h-2 w-2 rounded-full" style={{ background: color ?? "transparent" }} />
      <span className="flex-1">{name}</span>
      <span className={`num ${strong ? "font-semibold" : "font-medium text-ink"}`}>{formatARS(value)}</span>
    </p>
  );
}

function TooltipBox({ active, payload, label: l }: { active?: boolean; payload?: { payload: CashflowPoint }[]; label?: string }) {
  const p = payload?.[0]?.payload;
  if (!active || !p) return null;
  return (
    <div className="min-w-56 space-y-0.5 rounded-xl border border-border bg-surface px-3 py-2 text-xs shadow-sm">
      <p className="mb-1 font-medium text-ink">{l ? label(l) : ""}</p>
      <Row name="Entra" value={p.ingresos} color="var(--color-series-1)" />
      {p.estimado ? (
        <>
          <Row name="Gastos seguros" value={p.gastos - p.estimado} color="var(--color-series-2)" />
          <Row name="Día a día (estimado)" value={p.estimado} color="color-mix(in srgb, var(--color-series-2) 35%, transparent)" />
        </>
      ) : (
        <Row name="Gastás" value={p.gastos} color="var(--color-series-2)" />
      )}
      <Row name="Te sobra" value={p.ingresos - p.gastos} strong />
      {p.objetivos > 0 && <Row name="Separás para objetivos" value={p.objetivos} />}
      <div className="my-1 border-t border-border" />
      <Row name="En tus cuentas" value={p.cuentas} color="var(--color-ink)" />
      {p.cuentasSeguro !== undefined && p.estimado !== undefined && p.cuentasSeguro !== p.cuentas && (
        <Row name="Solo con lo seguro" value={p.cuentasSeguro} />
      )}
      {p.total !== undefined && <Row name="Con lo ahorrado" value={p.total} color="var(--color-series-3)" strong />}
    </div>
  );
}

/**
 * Por mes: lo que entra y lo que gastás (barras), la plata que te queda en las cuentas y el total
 * sumando lo ahorrado en objetivos y plazos fijos (líneas). Una sola escala en pesos.
 */
export function CashflowChart({ data: raw, height = 260 }: { data: CashflowPoint[]; height?: number }) {
  // Las barras de gasto se apilan: lo seguro abajo y el día a día estimado arriba, más claro.
  const split = raw.some((d) => d.estimado !== undefined);
  const data = raw.map((d) => ({ ...d, seguros: d.gastos - (d.estimado ?? 0), estimadoBar: d.estimado ?? 0 }));
  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer>
        <ComposedChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }} barGap={2}>
          <CartesianGrid vertical={false} stroke="var(--color-border)" />
          <XAxis dataKey="month" tickFormatter={label} tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: "var(--color-ink-3)" }} />
          <YAxis tickFormatter={compact} tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: "var(--color-ink-3)" }} width={44} />
          <Tooltip content={<TooltipBox />} cursor={{ fill: "var(--color-surface-muted)" }} />
          <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12, color: "var(--color-ink-2)" }} />
          <Bar {...BAR_MOTION} dataKey="ingresos" name="Entra" fill="var(--color-series-1)" radius={[4, 4, 0, 0]} maxBarSize={22} />
          {split ? (
            <>
              <Bar {...BAR_MOTION} dataKey="seguros" stackId="g" name="Gastos seguros" fill="var(--color-series-2)" maxBarSize={22} />
              <Bar {...BAR_MOTION} dataKey="estimadoBar" stackId="g" name="Día a día (estimado)" fill="var(--color-series-2)" fillOpacity={0.35} radius={[4, 4, 0, 0]} maxBarSize={22} />
            </>
          ) : (
            <Bar {...BAR_MOTION} dataKey="gastos" name="Gastás" fill="var(--color-series-2)" radius={[4, 4, 0, 0]} maxBarSize={22} />
          )}
          <Line {...LINE_MOTION} dataKey="cuentas" name="En tus cuentas" stroke="var(--color-ink)" strokeWidth={2} dot={{ r: 4, strokeWidth: 2, fill: "var(--color-surface)" }} type="monotone" />
          {data.some((d) => d.total !== undefined) && <Line {...LINE_MOTION} dataKey="total" name="Con lo ahorrado" stroke="var(--color-series-3)" strokeWidth={2} strokeDasharray="5 4" dot={{ r: 3, strokeWidth: 2, fill: "var(--color-surface)" }} type="monotone" />}
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
