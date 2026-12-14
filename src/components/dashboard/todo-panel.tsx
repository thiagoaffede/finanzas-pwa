import Link from "next/link";
import { ArrowRight, ListChecks } from "lucide-react";
import { CollapsibleSection as Section } from "@/components/ui/section";
import { Badge } from "@/components/ui/badge";
import { formatARS } from "@/lib/finance";
import { agendaDayLabel, type AgendaDay, type AgendaItem, type AgendaSide, type HomeAlert } from "@/lib/home";
import { cn } from "@/lib/utils";
import { TodoRow } from "@/components/dashboard/todo-row";
import { AlertRow, RestoreAlerts } from "@/components/dashboard/alert-row";
import type { ISODate } from "@/types/finance";

const DOT: Record<AgendaSide, string> = { plata: "bg-accent", cobro: "bg-good", estudio: "bg-series-5" };

function AgendaRow({ i }: { i: AgendaItem }) {
  return (
    <TodoRow href={i.href} highlight={i.badge?.tone === "bad"}>
      <span className={cn("h-2.5 w-2.5 shrink-0 rounded-full", DOT[i.side])} />
      <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-0.5">
        <span className={cn("min-w-0 truncate", i.side === "cobro" && "font-medium")}>{i.label}</span>
        {i.badge && <Badge tone={i.badge.tone}>{i.badge.text}</Badge>}
      </span>
      <span className={cn("num shrink-0 text-ink-2", i.side === "cobro" && "text-good", i.amountCents === undefined && "text-xs text-ink-3")}>
        {i.amountCents !== undefined ? `${i.side === "cobro" ? "+ " : ""}${formatARS(i.amountCents)}` : i.right}
      </span>
    </TodoRow>
  );
}

/**
 * "Pendientes": lo que hay que revisar y los próximos 7 días (plata y estudio juntos),
 * en secciones que se pliegan. Hoy y lo urgente arrancan abiertos.
 */
export function TodoPanel({
  days,
  alerts,
  hiddenAlerts = 0,
  canDismiss = false,
  today,
  laterCount,
  laterCents,
}: {
  days: AgendaDay[];
  alerts: HomeAlert[];
  /** Cuántos avisos descartaste (no se muestran). */
  hiddenAlerts?: number;
  /** Si se pueden descartar (no en la demo ni sin base). */
  canDismiss?: boolean;
  today: ISODate;
  laterCount: number;
  laterCents: number;
}) {
  const urgent = alerts.filter((a) => a.tone === "bad" || a.tone === "warn");
  const rest = alerts.filter((a) => !(a.tone === "bad" || a.tone === "warn"));
  return (
    <section className="min-w-0">
      <div className="mb-3 flex items-center justify-between gap-3 px-1">
        <h2 className="flex items-center gap-2 text-[15px] text-ink">
          <ListChecks className="h-5 w-5 text-ink-2" strokeWidth={1.7} />
          Pendientes <span className="font-semibold">próximos 7 días</span>
        </h2>
        <span className="hidden shrink-0 items-center gap-3 text-[11px] text-ink-3 sm:flex">
          <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-accent" />Plata</span>
          <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-series-5" />Estudio</span>
        </span>
      </div>

      <Section title="Para revisar" count={urgent.length} open={urgent.length > 0}>
        {urgent.map((a) => (
          <AlertRow key={a.id} a={a} canDismiss={canDismiss} />
        ))}
        {urgent.length === 0 && <p className="px-1 text-sm text-ink-3">Nada urgente.</p>}
      </Section>

      {days.length === 0 && (
        <Section title="Esta semana" count={0}>
          <p className="px-1 text-sm text-ink-3">Nada en los próximos 7 días.</p>
        </Section>
      )}
      {days.map((d, idx) => {
        const head = agendaDayLabel(today, d.date);
        return (
          <Section key={d.date} title={head.title} sub={head.sub} count={d.items.length} open={idx < 2}>
            {d.items.map((i) => (
              <AgendaRow key={i.id} i={i} />
            ))}
          </Section>
        );
      })}

      {rest.length > 0 && (
        <Section title="Para tener en cuenta" count={rest.length}>
          {rest.map((a) => (
            <AlertRow key={a.id} a={a} canDismiss={canDismiss} />
          ))}
        </Section>
      )}

      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-ink/[0.06] px-1 pt-3 text-xs text-ink-3">
        <span>{laterCount > 0 ? `Después, este mes: ${laterCount} ${laterCount === 1 ? "vencimiento" : "vencimientos"} por ${formatARS(laterCents)}` : "Nada más por pagar este mes."}</span>
        <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
          {hiddenAlerts > 0 && <RestoreAlerts count={hiddenAlerts} />}
          <Link href="/movimientos" className="inline-flex items-center gap-1 text-accent hover:underline">
            Ver todos <ArrowRight className="h-3 w-3" />
          </Link>
        </span>
      </div>
    </section>
  );
}
