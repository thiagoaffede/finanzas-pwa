import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

/** Sección plegable con contador (como "Unplanned 2" en la referencia del diseño). */
export function CollapsibleSection({
  title,
  sub,
  count,
  open,
  tone,
  children,
}: {
  title: string;
  sub?: string;
  count: number;
  open?: boolean;
  /** Color del título (por ejemplo, rojo para "Atrasadas"). */
  tone?: string;
  children: React.ReactNode;
}) {
  return (
    <details open={open} className="fold group">
      <summary className="flex cursor-pointer list-none items-center gap-2.5 rounded-xl px-1 py-2 text-[15px] text-ink hover:text-ink-2 [&::-webkit-details-marker]:hidden">
        <ChevronDown className="h-4 w-4 shrink-0 text-ink-2 transition-transform duration-300 ease-sheet group-open:rotate-180" />
        <span className={cn("font-medium", tone)}>{title}</span>
        {sub && <span className="text-xs text-ink-3">{sub}</span>}
        <span className={cn("num rounded-md px-1.5 py-0.5 text-xs font-semibold", count ? "bg-ink/[0.07] text-ink" : "bg-ink/[0.04] text-ink-3")}>{count}</span>
      </summary>
      <div className="space-y-2 pb-3 pt-1">{children}</div>
    </details>
  );
}

/** Clases para que cada <li> de una lista se vea como una fila "todo" (pastilla de vidrio). */
export const TODO_LIST = "space-y-2 [&>li]:rounded-2xl [&>li]:border [&>li]:border-glass/80 [&>li]:bg-glass/55 [&>li]:px-3.5 [&>li]:shadow-[0_1px_2px_rgba(30,52,84,0.05)]";
