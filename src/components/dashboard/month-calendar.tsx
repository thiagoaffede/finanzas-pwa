"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { formatARS } from "@/lib/finance";
import { agendaDayLabel, type AgendaDay, type AgendaSide } from "@/lib/home";
import { cn } from "@/lib/utils";
import type { ISODate } from "@/types/finance";

const DOT: Record<AgendaSide, string> = { plata: "bg-accent", cobro: "bg-good", estudio: "bg-series-5" };
const WEEKDAYS = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];
const MONTHS = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];

const pad = (n: number) => String(n).padStart(2, "0");
const iso = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}` as ISODate;

/** Las celdas del mes, de lunes a domingo, con los días del mes anterior y el siguiente para completar. */
function monthCells(y: number, m: number) {
  const first = new Date(Date.UTC(y, m - 1, 1));
  const lead = (first.getUTCDay() + 6) % 7; // lunes = 0
  const start = Date.UTC(y, m - 1, 1 - lead);
  const total = Math.ceil((lead + new Date(Date.UTC(y, m, 0)).getUTCDate()) / 7) * 7;
  return Array.from({ length: total }, (_, i) => {
    const d = new Date(start + i * 86_400_000);
    return { date: iso(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()), day: d.getUTCDate(), inMonth: d.getUTCMonth() === m - 1 };
  });
}

/**
 * Calendario del mes con puntitos en los días que tienen algo (plata, cobro, estudio).
 * Tocando un día se ve qué hay. En el celu arranca mostrando solo la semana de hoy.
 */
export function MonthCalendar({ today, days, className }: { today: ISODate; days: AgendaDay[]; className?: string }) {
  const [ym, setYm] = useState(() => ({ y: Number(today.slice(0, 4)), m: Number(today.slice(5, 7)) }));
  const [selected, setSelected] = useState<ISODate>(today);
  const [expanded, setExpanded] = useState(false);
  const byDate = new Map(days.map((d) => [d.date, d.items]));
  const cells = monthCells(ym.y, ym.m);
  const weekOfSelected = Math.floor(Math.max(0, cells.findIndex((c) => c.date === selected)) / 7);
  const move = (delta: number) => {
    setExpanded(true);
    setYm(({ y, m }) => {
      const n = m + delta;
      return n < 1 ? { y: y - 1, m: 12 } : n > 12 ? { y: y + 1, m: 1 } : { y, m: n };
    });
  };
  const items = byDate.get(selected) ?? [];
  const head = agendaDayLabel(today, selected);

  return (
    <div className={cn("min-w-0", className)}>
      <div className="mb-3 flex items-center justify-between px-1">
        <p className="text-[15px] text-ink-2">
          {MONTHS[ym.m - 1]} {ym.y}
        </p>
        <div className="flex items-center gap-1">
          <button type="button" aria-label="Mes anterior" onClick={() => move(-1)} className="flex h-8 w-8 items-center justify-center rounded-lg text-ink-2 hover:bg-ink/[0.05] active:scale-90">
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button type="button" aria-label="Mes siguiente" onClick={() => move(1)} className="flex h-8 w-8 items-center justify-center rounded-lg text-ink-2 hover:bg-ink/[0.05] active:scale-90">
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>
      <div className="glass rounded-card p-3 sm:p-4">
        <div className="grid grid-cols-7 pb-1 text-center text-[11px] text-ink-3">
          {WEEKDAYS.map((w) => (
            <span key={w}>{w}</span>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-y-0.5">
          {cells.map((c, i) => {
            const marks = byDate.get(c.date) ?? [];
            const sides = [...new Set(marks.map((x) => x.side))];
            const isToday = c.date === today;
            const isSel = c.date === selected && !isToday;
            const hiddenOnPhone = !expanded && Math.floor(i / 7) !== weekOfSelected;
            return (
              <button
                key={c.date}
                type="button"
                onClick={() => setSelected(c.date)}
                aria-label={`${c.day}${marks.length ? `, ${marks.length} ${marks.length === 1 ? "cosa" : "cosas"}` : ""}`}
                aria-pressed={c.date === selected}
                className={cn("flex flex-col items-center gap-0.5 py-1", hiddenOnPhone && "max-sm:hidden")}
              >
                <span
                  className={cn(
                    "num flex h-9 w-9 items-center justify-center rounded-xl text-sm transition-colors",
                    c.inMonth ? "text-ink" : "text-ink-3/60",
                    isToday && "bg-ink font-semibold text-white shadow-[0_6px_14px_-6px_rgba(17,26,44,0.7)]",
                    isSel && "bg-ink/[0.08] font-medium",
                    !isToday && !isSel && "hover:bg-ink/[0.05]",
                  )}
                >
                  {c.day}
                </span>
                <span className="flex h-1.5 gap-0.5">
                  {sides.map((s) => (
                    <span key={s} className={cn("h-1.5 w-1.5 rounded-full", DOT[s])} />
                  ))}
                </span>
              </button>
            );
          })}
        </div>
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="mt-1 w-full rounded-lg py-1 text-xs text-ink-3 hover:text-ink sm:hidden"
        >
          {expanded ? "Ver solo esta semana" : "Ver el mes"}
        </button>
        <div className="mt-2 border-t border-ink/[0.06] pt-3">
          <p className="mb-1.5 text-xs font-medium text-ink-2">
            {head.title} <span className="font-normal text-ink-3">{head.sub}</span>
          </p>
          {items.length === 0 ? (
            <p className="text-xs text-ink-3">Nada este día.</p>
          ) : (
            <ul className="space-y-1">
              {items.map((it) => (
                <li key={it.id} className="text-sm">
                  <Link href={it.href ?? "#"} className="flex items-center justify-between gap-3 rounded-lg py-0.5 hover:text-accent">
                    <span className="flex min-w-0 items-center gap-2">
                      <span className={cn("h-2 w-2 shrink-0 rounded-full", DOT[it.side])} />
                      <span className="truncate">{it.label}</span>
                    </span>
                    <span className={cn("num shrink-0 text-xs text-ink-3", it.side === "cobro" && "text-good")}>
                      {it.amountCents !== undefined ? formatARS(it.amountCents) : it.right}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
