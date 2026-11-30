import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { formatARS } from "@/lib/finance";
import { agendaDayLabel, type AgendaDay, type AgendaSide } from "@/lib/home";
import { cn } from "@/lib/utils";
import type { ISODate } from "@/types/finance";

const DOT: Record<AgendaSide, string> = { plata: "bg-accent", cobro: "bg-good", estudio: "bg-series-5" };

/** Próximos 7 días: plata y estudio en una sola lista, por día. */
export function AgendaCard({ days, today, laterCount, laterCents }: { days: AgendaDay[]; today: ISODate; laterCount: number; laterCents: number }) {
  return (
    <Card className="min-w-0 lg:col-span-2">
      <CardHeader>
        <div>
          <CardTitle>Próximos 7 días</CardTitle>
          <CardDescription>Vencimientos, cobro, consultas, tareas y exámenes en una sola lista</CardDescription>
        </div>
        <div className="flex shrink-0 items-center gap-3 text-[11px] text-ink-3">
          <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-accent" />Plata</span>
          <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-series-5" />Estudio</span>
        </div>
      </CardHeader>
      {days.length === 0 && <p className="text-sm text-ink-3">Nada en los próximos 7 días.</p>}
      <div className="space-y-3">
        {days.map((d) => {
          const head = agendaDayLabel(today, d.date);
          return (
            <div key={d.date} className="grid grid-cols-[4.5rem_minmax(0,1fr)] gap-3">
              <div className="pt-1.5">
                <p className="text-[13px] font-semibold">{head.title}</p>
                <p className="text-xs text-ink-3">{head.sub}</p>
              </div>
              <ul className="divide-y divide-border">
                {d.items.map((i) => {
                  const body = (
                    <>
                      <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span className={cn("h-2 w-2 shrink-0 rounded-full", DOT[i.side])} />
                        <span className={cn("min-w-0 truncate", i.side === "cobro" && "font-medium")}>{i.label}</span>
                        {i.badge && <Badge tone={i.badge.tone}>{i.badge.text}</Badge>}
                      </span>
                      <span className={cn("num shrink-0 text-ink-2", i.side === "cobro" && "text-good", i.amountCents === undefined && "text-xs text-ink-3")}>
                        {i.amountCents !== undefined ? `${i.side === "cobro" ? "+ " : ""}${formatARS(i.amountCents)}` : i.right}
                      </span>
                    </>
                  );
                  return (
                    <li key={i.id} className="text-sm">
                      {i.href ? (
                        <Link href={i.href} className="flex items-center justify-between gap-3 py-1.5 hover:text-accent">
                          {body}
                        </Link>
                      ) : (
                        <div className="flex items-center justify-between gap-3 py-1.5">{body}</div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3 text-xs text-ink-3">
        <span>{laterCount > 0 ? `Después, este mes: ${laterCount} ${laterCount === 1 ? "vencimiento" : "vencimientos"} por ${formatARS(laterCents)}` : "Nada más por pagar este mes."}</span>
        <Link href="/movimientos" className="inline-flex items-center gap-1 text-accent hover:underline">
          Ver todos <ArrowRight className="h-3 w-3" />
        </Link>
      </div>
    </Card>
  );
}
