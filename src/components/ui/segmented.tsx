"use client";

import { cn } from "@/lib/utils";
import { haptic } from "@/lib/ui/haptics";

export interface SegmentOption<T> {
  value: T;
  label: React.ReactNode;
  /** Texto para el lector de pantalla si `label` es solo un ícono. */
  title?: string;
}

/**
 * Selector segmentado de iOS: las opciones van en una cápsula y la "pastilla" de la elegida se
 * desliza con un resorte al cambiar.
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
      <span
        aria-hidden
        className="absolute bottom-[3px] left-[3px] top-[3px] rounded-[9px] bg-surface shadow-[0_3px_8px_rgba(0,0,0,0.12),0_3px_1px_rgba(0,0,0,0.04)] transition-transform duration-500 ease-spring"
        style={{
          width: `calc((100% - 6px) / ${n})`,
          transform: `translateX(${index * 100}%)`,
        }}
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
