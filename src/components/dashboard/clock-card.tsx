"use client";

import { useSyncExternalStore } from "react";
import { todayTitle } from "@/lib/home";
import { todayAR } from "@/lib/finance";
import { cn } from "@/lib/utils";

/** Un "tic" por segundo; en el server no hay hora (se dibuja el reloj vacío y se completa al cargar). */
function subscribe(cb: () => void) {
  const id = setInterval(cb, 1000);
  return () => clearInterval(id);
}
const nowSeconds = () => Math.floor(Date.now() / 1000);
const serverNow = () => null;

const TICKS = Array.from({ length: 60 }, (_, i) => i);

/** Reloj analógico con la hora de Argentina (UTC-3), como el de la referencia. */
function AnalogClock({ seconds, className }: { seconds: number | null; className?: string }) {
  // Hora argentina: UTC-3 fijo (no hay horario de verano).
  const t = seconds === null ? null : new Date((seconds - 3 * 3600) * 1000);
  const h = t ? t.getUTCHours() % 12 : 0;
  const m = t ? t.getUTCMinutes() : 0;
  const s = t ? t.getUTCSeconds() : 0;
  const hourDeg = (h + m / 60) * 30;
  const minDeg = (m + s / 60) * 6;
  const secDeg = s * 6;
  return (
    <svg viewBox="0 0 200 200" className={className} role="img" aria-label="Reloj">
      <circle cx="100" cy="100" r="96" fill="var(--color-glass)" fillOpacity={0.35} />
      {TICKS.map((i) => {
        const major = i % 5 === 0;
        return (
          <line
            key={i}
            x1="100"
            y1={major ? 12 : 14}
            x2="100"
            y2={major ? 22 : 18}
            stroke="currentColor"
            strokeWidth={major ? 2 : 1}
            strokeLinecap="round"
            opacity={major ? 0.55 : 0.22}
            transform={`rotate(${i * 6} 100 100)`}
          />
        );
      })}
      {t && (
        <>
          {/* Horas y minutos: agujas finas en punta, como en la referencia */}
          <path d="M100 100 L96 96 L100 50 L104 96 Z" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round" transform={`rotate(${hourDeg} 100 100)`} />
          <path d="M100 100 L97 96 L100 26 L103 96 Z" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round" transform={`rotate(${minDeg} 100 100)`} />
          <line x1="100" y1="112" x2="100" y2="22" stroke="#7aa7e0" strokeWidth="1.2" strokeLinecap="round" transform={`rotate(${secDeg} 100 100)`} />
        </>
      )}
      <circle cx="100" cy="100" r="6" fill="currentColor" />
    </svg>
  );
}

function timeLabel(seconds: number) {
  const t = new Date((seconds - 3 * 3600) * 1000);
  return `${t.getUTCHours()}:${String(t.getUTCMinutes()).padStart(2, "0")}`;
}

export function ClockCard({ className }: { className?: string }) {
  const seconds = useSyncExternalStore(subscribe, nowSeconds, serverNow);
  const day = seconds === null ? null : todayAR(new Date(seconds * 1000));
  return (
    <div
      className={cn(
        "flex items-center gap-4 rounded-card border border-glass/90 bg-gradient-to-br from-glass/85 to-glass/50 p-4 text-ink shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_18px_40px_-22px_rgba(30,52,84,0.45)] lg:gap-8 lg:p-7",
        className,
      )}
    >
      <AnalogClock seconds={seconds} className="h-20 w-20 shrink-0 lg:h-40 lg:w-40" />
      <div className="min-w-0">
        <p className="num text-3xl font-semibold tracking-tight lg:text-4xl" suppressHydrationWarning>
          {seconds === null ? " " : timeLabel(seconds)}
        </p>
        <p className="mt-1 text-sm text-ink-2 lg:text-base">{day ? todayTitle(day) : " "}</p>
      </div>
    </div>
  );
}
