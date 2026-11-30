import Link from "next/link";
import { GraduationCap, NotebookPen, Timer } from "lucide-react";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { TaskRow, type CourseOpt } from "@/components/study/organizer/tasks";
import { PACE_BADGE, longDay, type StudyOverview } from "@/lib/home";
import { cn } from "@/lib/utils";
import type { ISODate } from "@/types/finance";

const HINT_TONE = { bad: "text-bad", warn: "text-warn", accent: "text-accent", good: "text-good", neutral: "text-ink-3" } as const;

function examDays(days: number) {
  if (days === 0) return "Hoy";
  if (days === 1) return "Mañana";
  return `${days} días`;
}

/** La mitad "estudio" de Tu día: cuánto falta para el examen, cómo viene cada curso y lo de hoy. */
export function StudyToday({ overview, courses, today, canSave }: { overview: StudyOverview; courses: CourseOpt[]; today: ISODate; canSave: boolean }) {
  const o = overview;
  if (!o.courses.length) {
    return (
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Estudio hoy</CardTitle>
            <CardDescription>Todavía no tenés cursos cargados.</CardDescription>
          </div>
          <GraduationCap className="h-4 w-4 text-ink-3" />
        </CardHeader>
        <p className="text-sm text-ink-2">Cargá tus cursos y fechas de examen para ver acá cuánto falta y qué te toca hoy.</p>
        <Button asChild size="sm" className="mt-3">
          <Link href="/estudio">Ir a Estudio</Link>
        </Button>
      </Card>
    );
  }
  const badge = o.state ? PACE_BADGE[o.state] : null;
  const exam = o.firstExam;
  const shown = o.todayTasks.slice(0, 4);
  return (
    <Card className="min-w-0">
      <CardHeader>
        <div>
          <CardTitle>Estudio hoy</CardTitle>
          <CardDescription>
            {exam ? `Examen de ${exam.courses.join(" y ")} el ${longDay(exam.date)}` : "Sin fecha de examen cargada"}
          </CardDescription>
        </div>
        {badge && <Badge tone={badge.tone}>{badge.label}</Badge>}
      </CardHeader>

      {exam && (
        <div className="flex flex-wrap items-end gap-x-6 gap-y-1">
          <p className="num text-5xl font-semibold tracking-tight">{examDays(exam.days)}</p>
          {o.paceLine && <p className="pb-1.5 text-sm text-ink-2">{exam.days > 1 ? "al primer examen · " : ""}{o.paceLine}</p>}
        </div>
      )}

      <div className={cn("grid gap-4 sm:grid-cols-2", exam && "mt-5")}>
        {o.courses.map((c) => (
          <Link key={c.id} href="/estudio" className="block min-w-0 rounded-xl outline-offset-4">
            <div className="flex items-baseline justify-between gap-2 text-sm">
              <span className="truncate font-medium">{c.name}</span>
              <span className="num shrink-0 text-xs text-ink-3">
                {c.pace.approved} de {c.pace.total}
              </span>
            </div>
            <Progress value={c.pace.progress} tone="study" className="mt-1.5" />
            <p className={cn("mt-1.5 truncate text-xs", c.hintTone ? HINT_TONE[c.hintTone] : "text-ink-3")} title={c.hint}>
              {c.hint}
            </p>
          </Link>
        ))}
      </div>

      <div className="mt-4 border-t border-border pt-3">
        <p className="mb-1 text-xs text-ink-3">
          {shown.length ? "Para hoy" : "No tenés tareas para hoy."}
          {o.todayTasks.length > shown.length && (
            <>
              {" · "}
              <Link href="/estudio/organizar?tab=tareas" className="text-accent hover:underline">
                ver las {o.todayTasks.length - shown.length} restantes
              </Link>
            </>
          )}
        </p>
        {shown.length > 0 && (
          <ul className="divide-y divide-border">
            {shown.map((t) => (
              <TaskRow key={t.id} task={t} courses={courses} today={today} canSave={canSave} compact />
            ))}
          </ul>
        )}
        <div className="mt-3 flex flex-wrap gap-2">
          <Button asChild size="sm">
            <Link href="/estudio#pomodoro">
              <Timer className="h-3.5 w-3.5" /> Arrancar pomodoro
            </Link>
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link href="/estudio/organizar">
              <NotebookPen className="h-3.5 w-3.5" /> Organizar
            </Link>
          </Button>
        </div>
      </div>
    </Card>
  );
}
