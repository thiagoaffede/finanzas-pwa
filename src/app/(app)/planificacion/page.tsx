import type { Metadata } from "next";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { ScenarioSimulator } from "@/components/forms/scenario-simulator";
import { GoalEditor, NewGoalForm } from "@/components/forms/goals-manager";
import { GoalContributions } from "@/components/forms/goal-contributions";
import { dateLabel, monthLabel, PROVIDER_NAME } from "@/lib/labels";
import { DemoNotice } from "@/components/dashboard/demo-notice";
import { PlannedSpend } from "@/components/forms/planned-spend";
import { buildCashflowInput, buildDashboard, cashflowSummary, goalPerPayday, pendingGoalContribution, restOfMonthEstimate, type GoalSource } from "@/lib/dashboard";
import { GoalMonthMark } from "@/components/forms/goal-month-mark";
import { availableBalance, loadFinanceContext, type FinanceContext } from "@/lib/data/context";
import { addMonths, formatARS, formatPct, formatUSD, planGoal, priceVsInflation, todayAR } from "@/lib/finance";
import { getUsdRate, usdToArs } from "@/lib/market/usd-rate";
import { getDb, hasDatabase } from "@/lib/db";
import { SavingsSummary } from "@/components/forms/savings-summary";

export const metadata: Metadata = { title: "Objetivos y planificación" };
export const dynamic = "force-dynamic";

const ml = monthLabel;
const MONTH_NAMES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

/** Qué pasa con el aporte del mes si queda como "voy a aportar". */
function pendingText(pendingCents: number, monthlyCents: number, source: GoalSource, fmt: (c: number) => string) {
  if (pendingCents <= 0) return `Ya cargaste aportes por ${fmt(monthlyCents)} este mes.`;
  const falta = pendingCents < monthlyCents ? `Faltan ${fmt(pendingCents)} de ${fmt(monthlyCents)}` : `Faltan ${fmt(pendingCents)}`;
  if (source.from === "hoy") return `${falta}: los resto en "Cuánto podés gastar".`;
  return `${falta}: los separás del ${source.from} del ${dateLabel(source.date).slice(0, 5)}, no de la plata que tenés hoy.`;
}

/** Precios a comparar con la inflación: servicios (de las boletas) y, en modo ejemplo, algunos productos. */
function priceRows(ctx: FinanceContext) {
  const ipc = new Map((ctx.indices.ipc ?? []).map((p) => [p.month, p.rate]));
  const from = addMonths(ctx.month, -6);
  const series: { item: string; points: { month: string; priceCents: number }[] }[] = [];

  for (const [provider, hist] of Object.entries(ctx.billHistory)) {
    const byPeriod = new Map<string, number>();
    for (const h of hist ?? []) if (h.period >= from) byPeriod.set(h.period, h.amountCents);
    const points = [...byPeriod.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([month, priceCents]) => ({ month, priceCents }));
    if (points.length >= 2) series.push({ item: PROVIDER_NAME[provider] ?? ctx.bills.find((b) => b.series === provider)?.label ?? provider.replace(/^OTRO:/, ""), points: [points[0], points[points.length - 1]] });
  }

  if (ctx.demo) {
    const m = ctx.month;
    series.push(
      { item: "Yerba 1 kg", points: [{ month: addMonths(m, -6), priceCents: 420_000 }, { month: m, priceCents: 520_000 }] },
      { item: "Leche 1 l", points: [{ month: addMonths(m, -6), priceCents: 130_000 }, { month: m, priceCents: 145_000 }] },
      { item: "Nafta súper 1 l", points: [{ month: addMonths(m, -6), priceCents: 115_000 }, { month: m, priceCents: 139_000 }] },
    );
  }

  return series.flatMap((p) => {
    const cmp = priceVsInflation(p.points, ipc, ctx.settings.monthlyInflation);
    return cmp ? [{ ...p, cmp }] : [];
  });
}

export default async function PlanificacionPage() {
  const ctx = await loadFinanceContext(todayAR());
  const d = buildDashboard(ctx);
  const flow = cashflowSummary(ctx, d.cashflow);
  const margin = d.safe.availableMonthCents + d.safe.goalContributionsCents;
  const base = buildCashflowInput(ctx);
  const prices = priceRows(ctx);
  const canSave = !ctx.demo;
  const rate = await getUsdRate(hasDatabase() ? getDb() : null, ctx.settings.usdHouse, ctx.settings.usdManualCents);
  const savedArs = ctx.goals.filter((g) => g.currency !== "USD").reduce((s, g) => s + g.savedCents, 0);
  const savedUsd = ctx.goals.filter((g) => g.currency === "USD").reduce((s, g) => s + g.savedCents, 0);
  const usdAccounts = ctx.accounts.filter((a) => a.currency === "USD").reduce((s, a) => s + a.balanceCents, 0);

  return (
    <div className="space-y-6">
      <PageHeader title="Objetivos y planificación" description="Metas de ahorro, flujo de caja a 6 meses, simulador e historial de precios." />
      {ctx.demo && <DemoNotice />}

      <SavingsSummary
        arsCents={savedArs}
        usdCents={savedUsd}
        usdAccountsCents={usdAccounts}
        rate={rate}
        house={ctx.settings.usdHouse}
        manualCents={ctx.settings.usdManualCents}
        canSave={canSave}
      />

      <div className="grid gap-4 md:grid-cols-2">
        {ctx.goals.map((g) => {
          const usd = g.currency === "USD";
          const fmt = usd ? formatUSD : formatARS;
          // El margen está en pesos: para metas en dólares se pasa a dólares con la cotización.
          const marginInGoal = usd ? (rate ? Math.round((margin * 100) / rate.buyCents) : undefined) : margin;
          const plan = planGoal({
            targetCents: g.targetCents,
            savedCents: g.savedCents,
            today: ctx.today,
            targetDate: g.targetDate ?? undefined,
            monthlyContributionCents: g.monthlyContributionCents || undefined,
            monthlyMarginCents: marginInGoal,
          });
          const perPay = goalPerPayday(ctx, g);
          return (
            <Card key={g.id}>
              <CardHeader>
                <div>
                  <CardTitle>{g.name}</CardTitle>
                  <CardDescription>
                    {fmt(g.savedCents)} de {fmt(g.targetCents)}
                    {usd && rate && (
                      <span className="block">
                        Hoy valen {formatARS(usdToArs(g.savedCents, rate))} · meta {formatARS(usdToArs(g.targetCents, rate))}
                      </span>
                    )}
                  </CardDescription>
                </div>
                <div className="flex items-center gap-1">
                  <Badge tone="accent">{formatPct(plan.progress, 0)}</Badge>
                  <GoalEditor goal={g} canSave={canSave} />
                </div>
              </CardHeader>
              <Progress value={plan.progress} />
              <div className="mt-4 grid grid-cols-3 gap-3 text-sm">
                <div>
                  <p className="text-xs text-ink-3">Por mes</p>
                  <p className="num font-medium">{fmt(plan.monthlyNeededCents ?? 0)}</p>
                </div>
                <div>
                  <p className="text-xs text-ink-3">Por semana</p>
                  <p className="num font-medium">{fmt(plan.weeklyNeededCents ?? 0)}</p>
                </div>
                <div>
                  <p className="text-xs text-ink-3">Llegás en</p>
                  <p className="font-medium">{plan.reachMonth ? ml(plan.reachMonth) : "—"}</p>
                </div>
              </div>
              {plan.pctOfMargin !== null && <p className="mt-3 text-xs text-ink-3">Es el {formatPct(plan.pctOfMargin, 0)} de tu margen mensual.</p>}
              {perPay && (
                <div className={`mt-4 rounded-xl border p-3 text-sm ${perPay.tone === "bad" ? "border-bad/30 bg-bad-soft" : perPay.tone === "warn" ? "border-warn/30 bg-warn-soft" : "border-border"}`}>
                  <p>
                    Hasta el {dateLabel(g.targetDate!)} te {perPay.incomes.length === 1 ? "queda 1 cobro" : `quedan ${perPay.incomes.length} cobros`}. Para llegar, separá el{" "}
                    <span className="num font-medium">{formatPct(Math.min(1, perPay.share), 0)}</span> de cada uno:
                  </p>
                  <ul className="mt-2 space-y-1">
                    {perPay.perIncome.map((i) => (
                      <li key={`${i.label}-${i.date}`} className="flex justify-between gap-2 text-xs">
                        <span className="text-ink-2">
                          {dateLabel(i.date).slice(0, 5)} · {i.label} ({formatARS(i.amountCents)})
                        </span>
                        <span className="num font-medium">{formatARS(i.saveCents)}</span>
                      </li>
                    ))}
                  </ul>
                  <p className="mt-2 text-xs text-ink-2">
                    {perPay.share >= 1
                      ? `No alcanza: aunque separes todo, faltan ${formatARS(perPay.remainingCents - perPay.incomes.reduce((s, i) => s + i.amountCents, 0))}. Probá con otra fecha o un monto menor.`
                      : `Te quedarían ${formatARS(perPay.leftCents)} para vivir hasta esa fecha: unos ${formatARS(perPay.leftPerMonthCents)} por mes.`}
                  </p>
                </div>
              )}
              {g.monthlyContributionCents > 0 && g.savedCents < g.targetCents && (
                <GoalMonthMark
                  goalId={g.id}
                  month={ctx.month}
                  monthName={MONTH_NAMES[Number(ctx.month.slice(5, 7)) - 1]}
                  mark={g.monthMarks?.[ctx.month] ?? null}
                  pendingText={pendingText(
                    pendingGoalContribution({ ...g, monthMarks: undefined }, ctx.month),
                    g.monthlyContributionCents,
                    d.goalSource,
                    fmt,
                  )}
                  canSave={canSave}
                />
              )}
              <GoalContributions goal={g} accounts={ctx.accounts} canSave={canSave} />
            </Card>
          );
        })}
        <NewGoalForm canSave={canSave} />
      </div>

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Flujo de caja proyectado</CardTitle>
            <CardDescription>Ingresos, vencimientos, cuotas, alquiler ajustado y aportes a objetivos. El día a día es una estimación: &quot;Solo lo seguro&quot; muestra cómo quedan tus cuentas sin contarlo.</CardDescription>
          </div>
        </CardHeader>
        <div className="mb-4">
          <PlannedSpend plannedCents={ctx.settings.plannedVariableCents ?? null} observedCents={ctx.observedVariableSpendCents} canSave={canSave} thisMonth={{ month: ctx.month, ...restOfMonthEstimate(ctx) }} />
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-sm">
            <thead>
              <tr className="text-left text-[11px] text-ink-3">
                <th className="py-1 font-normal">Mes</th>
                <th className="py-1 text-right font-normal">Ingresos</th>
                <th className="py-1 text-right font-normal">Alquiler</th>
                <th className="py-1 text-right font-normal">Cuotas</th>
                <th className="py-1 text-right font-normal">Servicios y vencimientos</th>
                <th className="py-1 text-right font-normal">Día a día (estimado)</th>
                <th className="py-1 text-right font-normal">Objetivos</th>
                <th className="py-1 text-right font-normal">Solo lo seguro</th>
                <th className="py-1 text-right font-normal">En cuentas</th>
                <th className="py-1 text-right font-normal">Con ahorros</th>
                <th className="py-1 pl-3 font-normal" />
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {d.cashflow.months.map((r, i) => (
                <tr key={r.month}>
                  <td className="py-2">{ml(r.month)}</td>
                  <td className="num py-2 text-right">{formatARS(r.incomeCents)}</td>
                  <td className="num py-2 text-right">{formatARS(r.byKind.rent ?? 0)}</td>
                  <td className="num py-2 text-right">{formatARS(r.byKind.installment ?? 0)}</td>
                  <td className="num py-2 text-right">{formatARS(r.byKind.bill ?? 0)}</td>
                  <td className="num py-2 text-right text-ink-3">{formatARS(r.byKind.expense ?? 0)}</td>
                  <td className="num py-2 text-right">{formatARS(r.byKind.goal ?? 0)}</td>
                  <td className={`num py-2 text-right ${(flow.months[i]?.cashKnownCents ?? 0) < 0 ? "text-bad" : "text-ink-2"}`}>{formatARS(flow.months[i]?.cashKnownCents ?? r.closingCents)}</td>
                  <td className={`num py-2 text-right font-medium ${r.closingCents < 0 ? "text-bad" : ""}`}>{formatARS(r.closingCents)}</td>
                  <td className="num py-2 text-right text-ink-2">{formatARS(flow.months[i]?.totalCents ?? r.closingCents)}</td>
                  <td className="py-2 pl-3">{r.bottleneck && <Badge tone="bad" title={r.reasons.join(" · ")}>Ajustado</Badge>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!ctx.demo && availableBalance(ctx).cents === 0 && (
          <p className="mt-3 text-xs text-ink-3">El saldo arranca en $ 0. Cargá tus cuentas en Movimientos (o el saldo en Configuración) para una proyección real.</p>
        )}
      </Card>

      <ScenarioSimulator base={base} defaultInflation={ctx.settings.monthlyInflation} />

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Historial de precios</CardTitle>
            <CardDescription>Últimos 6 meses vs. inflación (IPC cargado o {formatPct(ctx.settings.monthlyInflation)} mensual de referencia).</CardDescription>
          </div>
        </CardHeader>
        {prices.length === 0 ? (
          <p className="text-sm text-ink-3">Cuando tengas al menos dos boletas del mismo servicio vas a ver acá cómo subieron contra la inflación.</p>
        ) : (
          <ul className="divide-y divide-border text-sm">
            {prices.map((p) => (
              <li key={p.item} className="flex flex-wrap items-center gap-3 py-2.5">
                <span className="flex-1">
                  {p.item}
                  <span className="ml-2 text-[11px] text-ink-3">
                    {ml(p.cmp.from.month)} → {ml(p.cmp.to.month)}
                  </span>
                </span>
                <span className="num text-ink-2">
                  {formatARS(p.cmp.from.priceCents)} → {formatARS(p.cmp.to.priceCents)}
                </span>
                <span className="num w-16 text-right">
                  {p.cmp.priceChange >= 0 ? "+" : ""}
                  {formatPct(p.cmp.priceChange, 0)}
                </span>
                <Badge tone={p.cmp.realChange > 0 ? "warn" : "good"}>
                  {p.cmp.realChange > 0 ? "Sobre" : "Bajo"} inflación ({p.cmp.realChange > 0 ? "+" : ""}
                  {formatPct(p.cmp.realChange, 0)})
                </Badge>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
