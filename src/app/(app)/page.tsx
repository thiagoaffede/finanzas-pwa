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
import { CashflowChart } from "@/components/charts/cashflow-chart";
import { DemoNotice } from "@/components/dashboard/demo-notice";
import { SetupNotice } from "@/components/dashboard/setup-notice";
import { AgendaCard } from "@/components/dashboard/agenda-card";
import { StudyToday } from "@/components/dashboard/study-today";
import { minutesLabel } from "@/components/study/format";
import { buildDashboard, dueItems, moneyPlan } from "@/lib/dashboard";
import { loadFinanceContext } from "@/lib/data/context";
import { addDays, addMonths, diffDays, formatARS, formatPct, todayAR } from "@/lib/finance";
import { dateLabel, monthLabel } from "@/lib/labels";
import { getDb, hasDatabase } from "@/lib/db";
import { listCourses, listEvents, listSessions, listTasks } from "@/lib/data/study";
import { demoStudy } from "@/lib/study/demo";
import { buildAgenda, sortAlerts, studyAlerts, studyOverview, todayTitle, type HomeAlert } from "@/lib/home";
import type { StudyCourse, StudyEvent, StudySession, StudyTask } from "@/lib/study/types";
import type { ISODate } from "@/types/finance";
import { cn } from "@/lib/utils";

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

const ALERT_STYLE = {
  bad: "bg-bad-soft text-bad",
  warn: "bg-warn-soft text-warn",
  accent: "bg-accent-soft text-accent",
  good: "bg-good-soft text-good",
  neutral: "bg-surface-muted text-ink",
} as const;

/** Las primeras van a la vista; el resto, detrás de "Ver más". */
const ALERTS_SHOWN = 5;

function AlertItem({ a }: { a: HomeAlert }) {
  const inner = (
    <>
      <p className="font-medium">{a.title}</p>
      <p className={cn("text-xs", a.tone === "neutral" ? "text-ink-2" : "opacity-90")}>{a.text}</p>
    </>
  );
  return (
    <li className={cn("rounded-xl p-3", ALERT_STYLE[a.tone])}>
      {a.href ? <Link href={a.href} className="block">{inner}</Link> : inner}
    </li>
  );
}

type StudySlice = { courses: StudyCourse[]; events: StudyEvent[]; tasks: StudyTask[]; sessions: StudySession[] };

/** Lo de estudio que usa el tablero. Si falla (por ejemplo, falta una migración), el tablero de plata sigue andando. */
async function loadStudySlice(today: ISODate, demo: boolean): Promise<StudySlice> {
  if (demo || !hasDatabase()) {
    const s = demoStudy(today);
    return { courses: s.courses, events: onAgenda(s.events), tasks: s.tasks, sessions: s.sessions };
  }
  try {
    const db = getDb();
    const [courses, events, tasks, sessions] = await Promise.all([
      listCourses(db),
      listEvents(db, { from: addDays(today, -60) }),
      listTasks(db, today),
      listSessions(db, addDays(today, -14)),
    ]);
    // Solo los exámenes y consultas a los que vas (más los plazos): lo demás no llena el tablero.
    return { courses, events: onAgenda(events), tasks, sessions };
  } catch (e) {
    console.error("[tablero] no se pudo leer Estudio", e);
    return { courses: [], events: [], tasks: [], sessions: [] };
  }
}

export default async function DashboardPage() {
  const today = todayAR();
  const ctx = await loadFinanceContext(today);
  const d = buildDashboard(ctx);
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
  });
  const weekEnd = addDays(ctx.today, 6);
  const laterDue = due.filter((i) => !i.paid && i.dueDate > weekEnd);
  const laterCents = laterDue.reduce((a, i) => a + i.amountCents, 0);

  // Para revisar: plata y estudio en una sola lista, lo urgente primero.
  const alerts: HomeAlert[] = [
    ...studyAlerts(overview, study.events, study.tasks, ctx.today),
    ...d.anomalies.map((a) => ({ id: `anom-${a.label}`, tone: "warn" as const, title: `${a.label} viene alta`, text: a.reason })),
    ...d.budget.rows
      .filter((r) => r.status !== "ok")
      .map((r) => ({
        id: `budget-${r.category}`,
        tone: r.status === "over" ? ("bad" as const) : ("warn" as const),
        title: r.status === "over" ? `Te pasaste en ${r.category}` : `${r.category}: ${Math.round(r.pct * 100)} % del presupuesto`,
        text: `${formatARS(r.spentCents)} de ${formatARS(r.limitCents)}${r.remainingCents > 0 ? ` · quedan ${formatARS(r.remainingCents)}` : ""}`,
        href: "/presupuesto",
      })),
    ...(planTip ? [{ id: "plan", tone: planTip.tone === "bad" ? ("bad" as const) : ("warn" as const), title: planTip.title, text: planTip.text, href: "/plan" }] : []),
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
  const sortedAlerts = sortAlerts(alerts);

  return (
    <div className="space-y-6">
      {ctx.demo ? <DemoNotice /> : <SetupNotice ctx={ctx} />}

      <div>
        <p className="text-xs text-ink-3">{todayTitle(ctx.today)}</p>
        <h1 className="text-2xl font-bold tracking-tight">Tu día</h1>
      </div>

      {/* Las dos preguntas del día: cuánto puedo gastar y qué tengo que estudiar */}
      <div className="grid gap-4 lg:grid-cols-2">
        {/* Cuánto puedo gastar */}
        <Card className="min-w-0">
          <CardHeader>
            <div>
              <CardTitle>Cuánto podés gastar hoy</CardTitle>
              <CardDescription>
                {d.basis === "sueldo"
                  ? `Quedan ${s.daysLeft} días en el mes`
                  : d.nextIncome
                    ? `Con la plata que tenés hasta tu cobro del ${dateLabel(d.nextIncome.salary.date)} (${s.daysLeft} días)`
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
                <p className="num text-5xl font-semibold tracking-tight">
                  {formatARS(s.perDayCents)}
                </p>
                <p className="pb-1.5 text-sm text-ink-2">
                  <span className="num font-medium text-ink">
                    {formatARS(s.perWeekCents)}
                  </span>{" "}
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
                    value={formatARS(s.netIncomeCents)}
                    hint="en tus cuentas"
                  />
                ) : (
                  <Stat
                    label="Ingreso neto"
                    value={formatARS(s.netIncomeCents)}
                    hint={INCOME_HINT[d.netIncomeSource]}
                  />
                )}
                <Stat
                  label="Vencimientos y cuotas"
                  value={formatARS(s.obligationsCents)}
                  hint={
                    d.basis === "saldo"
                      ? "impagos hasta el cobro"
                      : `${formatARS(s.pendingObligationsCents)} por pagar`
                  }
                />
                <Stat
                  label="A objetivos"
                  value={formatARS(s.goalContributionsCents)}
                />
                <Stat
                  label="Te queda"
                  value={formatARS(s.remainingCents)}
                  tone={s.remainingCents < 0 ? "bad" : undefined}
                />
              </div>
            </>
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
      </div>

      {/* Agenda única + alertas */}
      <div className="grid gap-4 lg:grid-cols-3 lg:items-start">
        <AgendaCard days={agenda} today={ctx.today} laterCount={laterDue.length} laterCents={laterCents} />

        <Card className="min-w-0">
          <CardHeader>
            <div>
              <CardTitle>Para revisar</CardTitle>
              <CardDescription>Plata y estudio juntos, lo urgente primero</CardDescription>
            </div>
          </CardHeader>
          <ul className="space-y-2.5 text-sm">
            {sortedAlerts.slice(0, ALERTS_SHOWN).map((a) => (
              <AlertItem key={a.id} a={a} />
            ))}
            {sortedAlerts.length === 0 && <li className="text-ink-3">Nada para revisar.</li>}
          </ul>
          {sortedAlerts.length > ALERTS_SHOWN && (
            <details className="group mt-2.5">
              <summary className="cursor-pointer list-none text-xs text-accent hover:underline group-open:mb-2.5">
                <span className="group-open:hidden">Ver {sortedAlerts.length - ALERTS_SHOWN} más</span>
                <span className="hidden group-open:inline">Ver menos</span>
              </summary>
              <ul className="space-y-2.5 text-sm">
                {sortedAlerts.slice(ALERTS_SHOWN).map((a) => (
                  <AlertItem key={a.id} a={a} />
                ))}
              </ul>
            </details>
          )}
        </Card>
      </div>

      {/* Mediano plazo */}
      <div className="grid gap-4 lg:grid-cols-3">
        {/* Cashflow */}
        <Card className="min-w-0 lg:col-span-2">
          <CardHeader>
            <div>
              <CardTitle>Flujo de caja, próximos 6 meses</CardTitle>
              <CardDescription>
                Saldo mínimo proyectado: {formatARS(d.cashflow.minClosingCents)}
              </CardDescription>
            </div>
            <TrendingUp className="h-4 w-4 text-ink-3" />
          </CardHeader>
          <CashflowChart
            data={d.cashflow.months.map((m) => ({
              month: m.month,
              ingresos: m.incomeCents,
              egresos: m.outflowCents,
              saldo: m.closingCents,
              bottleneck: m.bottleneck,
            }))}
          />
        </Card>


        <Card className="min-w-0">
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

      <Link
        href="/movimientos?nuevo=1"
        className="fixed bottom-[calc(env(safe-area-inset-bottom)+6rem)] right-4 z-40 flex h-14 w-14 items-center justify-center rounded-2xl bg-ink text-white shadow-[0_12px_28px_-10px_rgba(17,26,44,0.75)] transition-transform active:scale-90 lg:bottom-8 lg:right-8"
        aria-label="Cargar gasto"
      >
        <Plus className="h-6 w-6" />
      </Link>
    </div>
  );
}
