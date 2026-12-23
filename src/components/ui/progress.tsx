import { cn } from "@/lib/utils";

const TONE = { accent: "bg-accent", good: "bg-good", warn: "bg-warn", bad: "bg-bad", study: "bg-series-5" } as const;

/** Barra de avance: se llena al aparecer y se desliza cuando cambia el valor. */
export function Progress({ value, className, tone = "accent" }: { value: number; className?: string; tone?: keyof typeof TONE }) {
  const pct = Number.isFinite(value) ? Math.max(0, Math.min(1, value)) * 100 : 0;
  return (
    <div className={cn("h-2 w-full overflow-hidden rounded-full bg-ink/[0.07]", className)} role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}>
      <div className={cn("progress-fill h-full rounded-full", TONE[tone])} style={{ transform: `translateX(${pct - 100}%)` }} />
    </div>
  );
}
