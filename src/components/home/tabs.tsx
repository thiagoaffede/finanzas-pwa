import Link from "next/link";
import { Armchair, Package, ShoppingCart, Truck } from "lucide-react";
import { StretchPill } from "@/components/ui/stretch-pill";
import { cn } from "@/lib/utils";

export const HOME_TABS = [
  { key: "mes", label: "Este mes", icon: ShoppingCart },
  { key: "mudanza", label: "Mudanza", icon: Truck },
  { key: "productos", label: "Productos", icon: Package },
  { key: "tengo", label: "Lo que tengo", icon: Armchair },
] as const;
export type HomeTab = (typeof HOME_TABS)[number]["key"];

/** Pestañas de Hogar (son links: cada una tiene su dirección y se puede volver con "atrás"). */
export function HomeTabs({ current, counts }: { current: HomeTab; counts: Partial<Record<HomeTab, number>> }) {
  return (
    <nav aria-label="Secciones de Hogar" className="relative mb-5 grid grid-cols-4 gap-1.5 rounded-2xl border border-glass/80 bg-glass/45 p-1.5">
      <StretchPill
        index={HOME_TABS.findIndex((t) => t.key === current)}
        count={HOME_TABS.length}
        inset={6}
        gap={6}
        className="inset-y-1.5 rounded-xl bg-glass shadow-[0_1px_2px_rgba(30,52,84,0.08)]"
      />
      {HOME_TABS.map(({ key, label, icon: Icon }) => {
        const active = key === current;
        return (
          <Link
            key={key}
            href={key === "mes" ? "/hogar" : `/hogar?v=${key}`}
            aria-current={active ? "page" : undefined}
            className={cn(
              "relative flex min-w-0 flex-col items-center gap-1 rounded-xl px-1 py-2 text-[12px] text-ink-2 transition-colors hover:bg-glass/60 sm:flex-row sm:justify-center sm:gap-2 sm:text-sm",
              active && "text-ink hover:bg-transparent",
            )}
          >
            <Icon className="h-[18px] w-[18px] shrink-0" strokeWidth={1.7} />
            <span className="truncate">{label}</span>
            {counts[key] ? <span className="num hidden rounded-md bg-ink/[0.06] px-1.5 text-xs sm:inline">{counts[key]}</span> : null}
          </Link>
        );
      })}
    </nav>
  );
}
