import Link from "next/link";
import { onAgenda } from "@/lib/study/types";
import { Plus, TrendingUp } from "lucide-react";
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Stat } from "@/components/ui/stat";
import { RollingNumber } from "@/components/ui/rolling-number";
import { LargeTitle } from "@/components/ui/page-header";
import { AppBadge } from "@/components/layout/app-badge";
import { dueBadgeCount } from "@/lib/alerts";
import { homeAlerts } from "@/lib/hogar/alerts";
import { loadHomeAlertsData } from "@/lib/data/home";
import { CashflowChart } from "@/components/charts/cashflow-chart";
import { DemoNotice } from "@/components/dashboard/demo-notice";
import { PlannedSpend } from "@/components/forms/planned-spend";
import { SetupNotice } from "@/components/dashboard/setup-notice";
import { ClockCard } from "@/components/dashboard/clock-card";
import { MonthCalendar } from "@/components/dashboard/month-calendar";
import { TodoPanel } from "@/components/dashboard/todo-panel";
import { StudyToday } from "@/components/dashboard/study-today";
import { minutesLabel } from "@/components/study/format";
import { buildDashboard, cashflowSummary, dueItems, moneyPlan, owedByPerson, goalPerPayday, restOfMonthEstimate } from "@/lib/dashboard";
import { loadFinanceContext } from "@/lib/data/context";
import { addDays, addMonths, diffDays, formatARS, formatPct, todayAR } from "@/lib/finance";
import { dateLabel, monthLabel } from "@/lib/labels";
import { getDb, hasDatabase } from "@/lib/db";
import { listClasses, listCourses, listEvents, listSessions, listTasks } from "@/lib/data/study";
import { demoStudy } from "@/lib/study/demo";
import { buildAgenda, sortAlerts, studyAlerts, studyOverview, todayTitle, visibleAlerts, type HomeAlert } from "@/lib/home";
import type { StudyCourse, StudyEvent, StudySession, StudyTask } from "@/lib/study/types";
import type { StudyClass } from "@/lib/study/career";
import type { ISODate } from "@/types/finance";

export const dynamic = "force-dynamic";

const STATUS_COPY = {
  ok: { label: "Vas bien", tone: "good" as const },
  tight: { label: "Ajustado", tone: "warn" as const },
  over: { label: "Te pasaste", tone: "bad" as const },
};

const INCOME_HINT = {
  manual: "cargado a mano",
  recibo: "último recibo",
  estimado: "estimado por convenio",
  ejemplo: "ejemplo",
  "sin datos": "cargalo en Configuración",
} as const;

type StudySlice = { courses: StudyCourse[]; events: StudyEvent[]; tasks: StudyTask[]; sessions: StudySession[]; classes: StudyClass[] };

/** Lo de estudio que usa el tablero. Si falla (por ejemplo, falta una migración), el tablero de plata sigue andando. */
async function loadStudySlice(today: ISODate, demo: boolean): Promise<StudySlice> {
  if (demo || !hasDatabase()) {
    const s = demoStudy(today);
    return { courses: s.courses, events: onAgenda(s.events), tasks: s.tasks, sessions: s.sessions, classes: s.classes };
  }
  try {
    const db = getDb();
    const [courses, events, tasks, sessions, classes] = await Promise.all([
      listCourses(db),
      listEvents(db, { from: addDays(today, -60) }),
      listTasks(db, today),
      listSessions(db, addDays(today, -14)),
      listClasses(db, today).catch(() => []),
    ]);
    // Solo los exámenes y consultas a los que vas (más los plazos): lo demás no llena el tablero.
    return { courses, events: onAgenda(events), tasks, sessions, classes };
  } catch (e) {
    console.error("[tablero] no se pudo leer Estudio", e);
    return { courses: [], events: [], tasks: [], sessions: [], classes: [] };
  }
}

/** Hogar: la lista del súper de este mes, para avisar si se pasa del presupuesto o hay promos. */
async function loadHomeSlice(month: string, demo: boolean) {
  if (demo) return { list: null, products: [] };
  try {
    return await loadHomeAlertsData(getDb(), month);
  } catch (e) {
    console.error("[tablero] no se pudo leer Hogar", e);
    return { list: null, products: [] };
  }
}

export default async function DashboardPage() {
  const today = todayAR();
  const ctx = await loadFinanceContext(today);
  const d = buildDashboard(ctx);
  const flow = cashflowSummary(ctx, d.cashflow);
  const study = await loadStudySlice(ctx.today, ctx.demo);
  const plan = ctx.netIncomeCents > 0 ? moneyPlan(ctx).plan : null;
  const planTip = plan?.tips.find((t) => t.tone !== "good") ?? null;
  const toSave = plan?.blocks.find((b) => b.key === "savings")?.plannedCents ?? 0;
  const lastBackup = ctx.settings.lastBackupAt?.slice(0, 10) ?? null;
  const backupDue = !ctx.demo && ctx.movements.length > 0 && (!lastBackup || diffDays(lastBackup, ctx.today) > 30);
  const s = d.safe;
  const status = STATUS_COPY[s.status];
  const used =
    s.availableMonthCents > 0
      ? 1 - Math.max(0, s.remainingCents) / s.availableMonthCents
      : 1;

  // Estudio
  const overview = studyOverview(study.courses, study.events, study.tasks, study.sessions, ctx.today);
  const courseOpts = study.courses.map((c) => ({ id: c.id, name: c.name, blocks: c.blocks.map(({ id, name }) => ({ id, name })) }));

  // Agenda: los próximos 7 días, plata y estudio juntos.
  const due = dueItems(ctx);
  const nextMonth = addMonths(ctx.month, 1);
  const agenda = buildAgenda({
    today: ctx.today,
    due,
    laterInstallments: ctx.installments.filter((i) => i.month === nextMonth),
    salary: d.nextIncome?.salary ?? null,
    sac: d.nextIncome?.sac ?? null,
    rentChange: d.nextRent ? { date: d.nextRent.date, increasePct: d.nextRent.increasePct } : null,
    events: study.events,
    tasks: study.tasks,
    classes: study.classes,
  });
  // El calendario marca lo mismo, pero para los próximos dos meses.
  const calendar = buildAgenda({
    today: ctx.today,
    days: 62,
    due,
    laterInstallments: ctx.installments.filter((i) => i.month === nextMonth),
    salary: d.nextIncome?.salary ?? null,
    sac: d.nextIncome?.sac ?? null,
    rentChange: d.nextRent ? { date: d.nextRent.date, increasePct: d.nextRent.increasePct } : null,
    events: study.events,
    tasks: study.tasks,
  });
  const weekEnd = addDays(ctx.today, 6);
  const laterDue = due.filter((i) => !i.paid && i.dueDate > weekEnd);
  const laterCents = laterDue.reduce((a, i) => a + i.amountCents, 0);

  // Para revisar: plata y estudio en una sola lista, lo urgente primero.
  const hogar = await loadHomeSlice(ctx.month, ctx.demo);
  const alerts: HomeAlert[] = [
    ...studyAlerts(overview, study.events, study.tasks, ctx.today),
    ...homeAlerts(hogar.list, hogar.products),
    ...d.anomalies.map((a) => ({ id: `anom-${a.label}`, dismissKey: `anom-${a.label}-${ctx.month}`, tone: "warn" as const, title: `${a.label} viene alta`, text: a.reason })),
    ...d.budget.rows
      .filter((r) => r.status !== "ok")
      .map((r) => ({
        id: `budget-${r.category}`,
        // Descartado vale para este mes y este nivel: si pasás del 80 % al 100 %, vuelve.
        dismissKey: `budget-${r.category}-${ctx.month}-${r.status}`,
        tone: r.status === "over" ? ("bad" as const) : ("warn" as const),
        title: r.status === "over" ? `Te pasaste en ${r.category}` : `${r.category}: ${Math.round(r.pct * 100)} % del presupuesto`,
        text: `${formatARS(r.spentCents)} de ${formatARS(r.limitCents)}${r.remainingCents > 0 ? ` · quedan ${formatARS(r.remainingCents)}` : ""}`,
        href: "/presupuesto",
      })),
    ...(planTip ? [{ id: "plan", dismissKey: `plan-${ctx.month}|${planTip.title}`, tone: planTip.tone === "bad" ? ("bad" as const) : ("warn" as const), title: planTip.title, text: planTip.text, href: "/plan" }] : []),
    ...(d.nextRent
      ? [{
          id: "rent",
          tone: "neutral" as const,
          title: `Aumento de alquiler el ${dateLabel(d.nextRent.date)}`,
          text: `${formatARS(d.nextRent.currentCents)} → ${formatARS(d.nextRent.newCents)} (+${formatPct(d.nextRent.increasePct)})${d.nextRent.projected ? " · proyectado" : ""}`,
          href: "/sueldo-alquiler",
        }]
      : []),
    ...(d.cashflow.bottlenecks.length
      ? [{
          id: "bottleneck",
          tone: "bad" as const,
          title: `${d.cashflow.bottlenecks.length === 1 ? "Mes ajustado" : "Meses ajustados"}: ${d.cashflow.bottlenecks.map(monthLabel).join(", ")}`,
          text: "Revisá el flujo de caja en Planificación.",
          href: "/planificacion",
        }]
      : []),
    // Lo que te deben (de cualquier mes), una línea por persona.
    ...owedByPerson(ctx.pendingOwed).map((p) => ({
      id: `owed-${p.name.toLowerCase()}`,
      tone: "accent" as const,
      title: `${p.name} te debe ${formatARS(p.pendingCents)}`,
      text: p.items.map((i) => `${i.description} (${dateLabel(i.date).slice(0, 5)})`).join(" · "),
      href: "/movimientos",
    })),
    ...(backupDue
      ? [{
          id: "backup",
          tone: "neutral" as const,
          title: lastBackup ? `Tu último backup es del ${dateLabel(lastBackup)}` : "Todavía no bajaste un backup",
          text: "Bajá una copia de tus datos por las dudas: es un toque.",
          href: "/backup",
        }]
      : []),
  ];
  // Los que descartaste no se muestran, salvo que cambien (otro mes, otro monto, otra fecha).
  const canDismiss = !ctx.demo && hasDatabase();
  const shownAlerts = canDismiss ? visibleAlerts(alerts, ctx.settings.dismissedAlerts ?? {}) : { alerts, hidden: 0 };
  const sortedAlerts = sortAlerts(shownAlerts.alerts);

  return (
    <div className="space-y-6">
      {ctx.demo ? <DemoNotice /> : <SetupNotice ctx={ctx} />}
      {!ctx.demo && <AppBadge count={dueBadgeCount(due, ctx.today)} />}

      {/*
        Dos paneles como en "Planner": a la izquierda el día (reloj, calendario, cómo venís)
        y a la derecha lo de hoy (cuánto gastar, estudio, pendientes).
        En el celu se apilan en otro orden: primero la plata y el estudio, después el calendario.
      */}
      <div className="flex flex-col gap-5 lg:grid lg:grid-cols-12 lg:items-start lg:gap-6">
        <div className="contents lg:col-span-5 lg:flex lg:flex-col lg:gap-5 lg:panel">
          <div className="order-0 px-1 lg:order-none">
            <p className="text-xs text-ink-3">{todayTitle(ctx.today)}</p>
            <LargeTitle>Tu día</LargeTitle>
          </div>
          <ClockCard className="order-1 lg:order-none" />
          <MonthCalendar className="order-4 lg:order-none" today={ctx.today} days={calendar} />
          <Card className="order-5 min-w-0 lg:order-none">
            <CardHeader>
              <div>
                <CardTitle>Cómo venís</CardTitle>
                <CardDescription>Estudio de la semana y tus objetivos de ahorro</CardDescription>
              </div>
              <Button asChild variant="outline" size="sm">
                <Link href="/planificacion">Planificar</Link>
              </Button>
            </CardHeader>
            <div className="space-y-4">
              {study.courses.length > 0 && (
                <Link href="/estudio" className="block">
                  <div className="mb-1.5 flex items-baseline justify-between gap-2 text-sm">
                    <span className="font-medium">Estudio esta semana</span>
                    <span className="num text-xs text-ink-3">
                      {minutesLabel(overview.weekMinutes)}
                      {overview.lastWeekMinutes > 0 && ` · la anterior ${minutesLabel(overview.lastWeekMinutes)}`}
                    </span>
                  </div>
                  <Progress
                    tone="study"
                    value={overview.lastWeekMinutes > 0 ? overview.weekMinutes / overview.lastWeekMinutes : overview.weekMinutes > 0 ? 1 : 0}
                  />
                  <p className="mt-1.5 text-xs text-ink-3">
                    {overview.streak > 1 ? `${overview.streak} días seguidos estudiando` : overview.lastWeekMinutes > 0 ? "La barra compara con la semana pasada" : "Usá el pomodoro y se suma solo"}
                  </p>
                </Link>
              )}
              {d.goals.length === 0 && (
                <p className="text-sm text-ink-3">Todavía no tenés objetivos de ahorro.</p>
              )}
              {d.goals.slice(0, 3).map((g) => (
                <div key={g.id}>
                  <div className="mb-1.5 flex items-baseline justify-between gap-2 text-sm">
                    <span className="truncate font-medium">{g.name}</span>
                    <span className="num shrink-0 text-xs text-ink-3">
                      {formatARS(g.savedCents)} de {formatARS(g.targetCents)}
                    </span>
                  </div>
                  <Progress value={g.savedCents / g.targetCents} />
                  {(() => {
                    const pp = goalPerPayday(ctx, g);
                    return pp ? (
                      <p className={`mt-1.5 text-xs ${pp.tone === "bad" ? "text-bad" : pp.tone === "warn" ? "text-warn" : "text-ink-3"}`}>
                        {pp.share >= 1
                          ? `No llegás al ${dateLabel(g.targetDate!).slice(0, 5)} ni separando todo lo que cobrás`
                          : `Separá el ${formatPct(pp.share, 0)} de cada cobro hasta el ${dateLabel(g.targetDate!).slice(0, 5)} · te quedan ${formatARS(pp.leftPerMonthCents)} por mes para vivir`}
                      </p>
                    ) : null;
                  })()}
                </div>
              ))}
              {d.goals.length > 3 && (
                <Link href="/planificacion" className="block text-xs text-accent hover:underline">
                  Ver los {d.goals.length - 3} restantes
                </Link>
              )}
            </div>
          </Card>
        </div>

        <div className="order-2 flex min-w-0 flex-col gap-5 lg:order-none lg:col-span-7 lg:panel">
        {/* Cuánto puedo gastar */}
        <Card className="min-w-0">
          <CardHeader>
            <div>
              <CardTitle>Cuánto podés gastar hoy</CardTitle>
              <CardDescription>
                {d.basis === "sueldo"
                  ? `Quedan ${s.daysLeft} días en el mes`
                  : d.nextIncome
                    ? s.incomeBefore
                      ? `Con la plata que tenés hoy, hasta el ${s.incomeBefore.label} del ${dateLabel(s.incomeBefore.date).slice(0, 5)} (${s.daysLeft} ${s.daysLeft === 1 ? "día" : "días"})`
                      : `Con la plata que tenés hasta tu cobro del ${dateLabel(d.nextIncome.salary.date)} (${s.daysLeft} días)`
                    : `Con la plata que tenés, hasta fin de mes (${s.daysLeft} días)`}
              </CardDescription>
            </div>
            {d.basis !== "sin-saldo" && (
              <Badge tone={status.tone}>{status.label}</Badge>
            )}
          </CardHeader>
          {d.basis === "sin-saldo" ? (
            <div className="rounded-xl bg-accent-soft p-4 text-sm text-ink-2">
              <p>
                Este mes todavía no cobraste, así que para saber cuánto podés
                gastar necesito saber{" "}
                <b className="text-ink">cuánta plata tenés hoy</b>.
              </p>
              <Button asChild size="sm" className="mt-3">
                <Link href="/movimientos#cuentas">Cargar mis cuentas</Link>
              </Button>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-end gap-x-8 gap-y-2">
                <p className="text-5xl font-semibold tracking-tight">
                  <RollingNumber cents={s.perDayCents} enter />
                </p>
                <p className="pb-1.5 text-sm text-ink-2">
                  <RollingNumber cents={s.perWeekCents} className="font-medium text-ink" />{" "}
                  por semana
                </p>
              </div>
              <Progress value={used} className="mt-5" />
              <p className="mt-2 text-xs text-ink-3">
                {d.basis === "saldo"
                  ? `Te quedan ${formatARS(Math.max(0, s.remainingCents))} libres después de vencimientos${s.goalContributionsCents ? " y objetivos" : ""}`
                  : `Usaste ${formatPct(used, 0)} de tu margen variable del mes (${formatARS(s.availableMonthCents)})`}
              </p>
              <div className="mt-5 grid grid-cols-2 gap-4 border-t border-border pt-4 xl:grid-cols-4">
                {d.basis === "saldo" ? (
                  <Stat
                    label="Plata disponible"
                    value={<RollingNumber cents={s.netIncomeCents} />}
                    hint="en tus cuentas"
                  />
                ) : (
                  <Stat
                    label="Ingreso neto"
                    value={<RollingNumber cents={s.netIncomeCents} />}
                    hint={INCOME_HINT[d.netIncomeSource]}
                  />
                )}
                <Stat
                  label="Vencimientos y cuotas"
                  value={<RollingNumber cents={s.obligationsCents} />}
                  hint={
                    d.basis === "saldo"
                      ? "impagos de este mes"
                      : `${formatARS(s.pendingObligationsCents)} por pagar`
                  }
                />
                <Stat
                  label="A objetivos"
                  value={<RollingNumber cents={d.goalContributedCents + d.goalPendingCents} />}
                  hint={
                    d.goalPendingCents > 0 && d.goalSource.from !== "hoy"
                      ? `${d.goalContributedCents > 0 ? `${formatARS(d.goalContributedCents)} ya separados · ` : ""}${formatARS(d.goalPendingCents)} los separás del ${d.goalSource.from} del ${dateLabel(d.goalSource.date).slice(0, 5)}`
                      : d.goalContributedCents > 0
                        ? d.goalPendingCents > 0
                          ? `${formatARS(d.goalContributedCents)} ya separados · faltan ${formatARS(d.goalPendingCents)}`
                          : "ya separado este mes"
                        : d.goalPendingCents > 0
                          ? "por separar este mes"
                          : undefined
                  }
                />
                <Stat
                  label="Te queda"
                  value={<RollingNumber cents={s.remainingCents} />}
                  tone={s.remainingCents < 0 ? "bad" : undefined}
                />
              </div>
            </>
          )}
          {d.basis === "saldo" && s.incomeBefore && d.nextIncome && (
            <p className="mt-4 rounded-xl border border-border px-3 py-2 text-xs text-ink-2">
              El {dateLabel(s.incomeBefore.date).slice(0, 5)} entra el {s.incomeBefore.label} (<span className="num">{formatARS(s.incomeBefore.amountCents)}</span>)
              {(s.incomeBefore.covered.length > 0 || s.incomeBefore.goalsCents > 0) && (
                <>
                  :{" "}
                  {[
                    ...(s.incomeBefore.covered.length ? [`pagás ${s.incomeBefore.covered.map((o) => `${o.label} (${formatARS(o.amountCents)})`).join(", ")}`] : []),
                    ...(s.incomeBefore.goalsCents > 0 ? [`separás ${formatARS(s.incomeBefore.goalsCents)} para objetivos`] : []),
                  ].join(" y ")}
                </>
              )}
              {s.incomeBefore.leftCents > 0 ? (
                <>
                  {" "}y te quedan <span className="num font-medium text-ink">{formatARS(s.incomeBefore.leftCents)}</span> hasta el {dateLabel(d.nextIncome.salary.date).slice(0, 5)}: unos{" "}
                  <span className="num font-medium text-ink">{formatARS(s.incomeBefore.perDayCents)}</span> por día.
                </>
              ) : (
                <>
                  {" "}y no te sobra nada hasta el {dateLabel(d.nextIncome.salary.date).slice(0, 5)}
                  {s.incomeBefore.leftCents < 0 && (
                    <>
                      {" "}(faltan <span className="num font-medium text-bad">{formatARS(-s.incomeBefore.leftCents)}</span>
                      {s.incomeBefore.goalsCents > 0 && <>: en <Link href="/planificacion" className="text-accent underline-offset-2 hover:underline">Objetivos</Link> podés marcar el aporte de este mes como &quot;este mes no&quot;</>})
                    </>
                  )}
                  .
                </>
              )}
            </p>
          )}
          {d.basis === "saldo" && s.upcoming && s.upcoming.length > 0 && (
            <p className="mt-4 text-xs text-ink-3">
              Ojo: antes del cobro también vence{s.upcoming.length > 1 ? "n" : ""}{" "}
              {s.upcoming.map((o, i) => (
                <span key={`${o.label}${o.dueDate}`}>
                  {i > 0 && (i === s.upcoming!.length - 1 ? " y " : ", ")}
                  {o.label} (<span className="num">{formatARS(o.amountCents)}</span>, {dateLabel(o.dueDate).slice(0, 5)})
                </span>
              ))}
              . No lo resto porque es del mes que viene.
            </p>
          )}
          {d.nextIncome && (
            <p className="mt-4 rounded-xl bg-surface-muted px-3 py-2 text-xs text-ink-2">
              Próximo cobro:{" "}
              <span className="num font-medium text-ink">
                {formatARS(d.nextIncome.salary.amountCents)}
              </span>{" "}
              el {dateLabel(d.nextIncome.salary.date)}
              {toSave > 0 && !d.nextIncome.prorated && (
                <>
                  {" "}
                  · <Link href="/plan" className="text-accent underline-offset-2 hover:underline">separá {formatARS(toSave)} para ahorrar</Link>
                </>
              )}
              {d.nextIncome.prorated &&
                ` (sueldo de ${monthLabel(d.nextIncome.salary.accrualMonth)}, ${d.nextIncome.salary.days} días trabajados)`}
              {d.nextIncome.sac && (
                <>
                  {" "}
                  · Aguinaldo estimado{" "}
                  <span className="num font-medium text-ink">
                    {formatARS(d.nextIncome.sac.amountCents)}
                  </span>{" "}
                  hasta el {dateLabel(d.nextIncome.sac.date)}
                  {d.nextIncome.sac.daysWorked <
                    d.nextIncome.sac.semesterDays &&
                    ` (${d.nextIncome.sac.daysWorked} de ${d.nextIncome.sac.semesterDays} días del semestre)`}
                </>
              )}
            </p>
          )}
        </Card>

          <StudyToday overview={overview} courses={courseOpts} today={ctx.today} canSave={!ctx.demo && hasDatabase()} />

          <TodoPanel days={agenda} alerts={sortedAlerts} hiddenAlerts={shownAlerts.hidden} canDismiss={canDismiss} today={ctx.today} laterCount={laterDue.length} laterCents={laterCents} />
        </div>
      </div>

      {/* Flujo de caja */}
      <Card className="min-w-0">
        <CardHeader>
          <div>
            <CardTitle>Flujo de caja, próximos 6 meses</CardTitle>
            <CardDescription>
              Arranca con lo que tenés hoy en tus cuentas ({formatARS(flow.opening)}) y suma lo que va a entrar y salir cada mes. El gasto del día a día es una estimación y va aparte, más claro. Tocá un mes para ver el detalle.
            </CardDescription>
          </div>
          <TrendingUp className="h-4 w-4 text-ink-3" />
        </CardHeader>
        <CashflowChart
          data={flow.months.map((m) => ({
            month: m.month,
            ingresos: m.incomeCents,
            gastos: m.spendCents,
            estimado: m.projectedCents,
            objetivos: m.goalCents,
            cuentas: m.cashCents,
            cuentasSeguro: m.cashKnownCents,
            total: m.totalCents,
            bottleneck: m.bottleneck,
          }))}
        />
        {flow.months.length > 0 && (
          <div className="mt-3 grid gap-2 text-xs text-ink-3 sm:grid-cols-3">
            <p>
              Te sobra por mes, en promedio:{" "}
              <span className="num font-medium text-ink">{formatARS(Math.round(flow.months.slice(1).reduce((s, m) => s + m.surplusCents, 0) / Math.max(1, flow.months.length - 1)))}</span>
            </p>
            <p>
              En tus cuentas, lo más bajo: <span className={`num font-medium ${d.cashflow.minClosingCents < 0 ? "text-bad" : "text-ink"}`}>{formatARS(d.cashflow.minClosingCents)}</span>
            </p>
            <p>
              Ahorrado hoy (objetivos y plazos fijos): <span className="num font-medium text-ink">{formatARS(flow.months[0].savedCents - flow.months[0].goalCents)}</span>
            </p>
          </div>
        )}
        <PlannedSpend plannedCents={ctx.settings.plannedVariableCents ?? null} observedCents={ctx.observedVariableSpendCents} canSave={!ctx.demo} thisMonth={{ month: ctx.month, ...restOfMonthEstimate(ctx) }} />
      </Card>

      <Link
        href="/movimientos?nuevo=1"
        className="fixed bottom-[calc(env(safe-area-inset-bottom)+6rem)] right-4 z-40 flex h-14 w-14 items-center justify-center rounded-2xl bg-ink text-paper shadow-[0_12px_28px_-10px_rgba(17,26,44,0.75)] transition-transform active:scale-90 lg:bottom-8 lg:right-8"
        aria-label="Cargar gasto"
      >
        <Plus className="h-6 w-6" />
      </Link>
    </div>
  );
}
