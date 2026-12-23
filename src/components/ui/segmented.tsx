"use client";

import { cn } from "@/lib/utils";
import { haptic } from "@/lib/ui/haptics";
import { StretchPill } from "./stretch-pill";

export interface SegmentOption<T> {
  value: T;
  label: React.ReactNode;
  /** Texto para el lector de pantalla si `label` es solo un ícono. */
  title?: string;
}

/**
 * Selector segmentado de iOS: las opciones van en una cápsula y la "pastilla" de la elegida se
 * estira hasta la nueva al cambiar.
 */
export function Segmented<T extends string | number | boolean>({
  options,
  value,
  onChange,
  label,
  size = "md",
  className,
}: {
  options: SegmentOption<T>[];
  value: T;
  onChange: (v: T) => void;
  label: string;
  size?: "sm" | "md";
  className?: string;
}) {
  const index = Math.max(
    0,
    options.findIndex((o) => o.value === value),
  );
  const n = options.length;
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={cn(
        "relative grid rounded-xl bg-ink/[0.06] p-[3px]",
        size === "sm" ? "text-xs" : "text-sm",
        className,
      )}
      style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}
    >
      <StretchPill
        index={index}
        count={n}
        inset={3}
        className="inset-y-[3px] rounded-[9px] bg-surface shadow-[0_1px_3px_rgba(0,0,0,0.14)]"
      />
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={String(o.value)}
            type="button"
            role="radio"
            aria-checked={active}
            aria-label={o.title}
            onClick={() => {
              if (active) return;
              haptic();
              onChange(o.value);
            }}
            className={cn(
              "relative z-10 flex min-w-0 items-center justify-center gap-1.5 truncate rounded-[9px] px-2.5 font-medium transition-[color,transform] active:scale-95",
              size === "sm" ? "h-7" : "h-8",
              active ? "text-ink" : "text-ink-3 hover:text-ink-2",
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
