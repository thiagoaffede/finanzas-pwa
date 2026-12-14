"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight, Flag, Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { send } from "@/lib/client-api";
import { cn } from "@/lib/utils";
import type { PlanDay } from "@/lib/study/organizer";
import { EVENT_KIND_LABEL, type StudyTask } from "@/lib/study/types";
import { classHours } from "@/lib/study/career";
import type { ISODate } from "@/types/finance";
import { minutesLabel, shortDate } from "../format";
import { TaskRow, useNames, type CourseOpt } from "./tasks";

/**
 * Plan de la semana: cada día con sus fechas (exámenes, consultas), los temas que te propusiste
 * aprobar, las tareas y lo que estudiaste. Abajo, las tareas sin día para repartirlas.
 */
export function WeekPlanner({
  days,
  unplanned,
  courses,
  today,
  offset,
  canSave,
}: {
  days: PlanDay[];
  unplanned: StudyTask[];
  courses: CourseOpt[];
  today: ISODate;
  offset: number;
  canSave: boolean;
}) {
  const week = days.flatMap((d) => d.tasks);
  const done = week.filter((t) => t.done).length;
  const minutes = days.reduce((a, d) => a + d.minutes, 0);
  const label = offset === 0 ? "Esta semana" : offset === 1 ? "La semana que viene" : offset === -1 ? "La semana pasada" : `Semana del ${shortDate(days[0].date)}`;
  const nav = (n: number) => `/estudio/organizar?tab=semana${n ? `&semana=${n}` : ""}`;

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="mb-0 items-center">
          <div className="min-w-0">
            <CardTitle>{label}</CardTitle>
            <CardDescription>
              {shortDate(days[0].date)} al {shortDate(days[6].date)} · {done}/{week.length} tareas hechas · {minutesLabel(minutes)} de estudio
            </CardDescription>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <Button asChild variant="ghost" size="icon" aria-label="Semana anterior">
              <Link href={nav(offset - 1)}>
                <ChevronLeft className="h-4 w-4" />
              </Link>
            </Button>
            {offset !== 0 && (
              <Button asChild variant="outline" size="sm">
                <Link href={nav(0)}>Hoy</Link>
              </Button>
            )}
            <Button asChild variant="ghost" size="icon" aria-label="Semana siguiente">
              <Link href={nav(offset + 1)}>
                <ChevronRight className="h-4 w-4" />
              </Link>
            </Button>
          </div>
        </CardHeader>
      </Card>

      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {days.map((d) => (
          <DayCard key={d.date} day={d} courses={courses} today={today} canSave={canSave} />
        ))}
        <UnplannedCard tasks={unplanned} days={days} courses={courses} today={today} canSave={canSave} />
      </div>
    </div>
  );
}

function DayCard({ day, courses, today, canSave }: { day: PlanDay; courses: CourseOpt[]; today: ISODate; canSave: boolean }) {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isToday = day.date === today;
  const past = day.date < today;
  const empty = !day.events.length && !day.targets.length && !day.tasks.length && !day.classes.length;

  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    setBusy(true);
    setError(null);
    const r = await send("/api/study/tasks", "POST", { title: title.trim(), plannedDate: day.date });
    setBusy(false);
    if (!r.ok) return setError(r.error);
    setTitle("");
    router.refresh();
  }

  return (
    <Card className={cn("min-w-0 p-4", isToday && "border-accent ring-1 ring-accent/30", past && "opacity-80")}>
      <div className="mb-2 flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold capitalize">
          {shortDate(day.date)} {isToday && <Badge tone="accent">hoy</Badge>}
        </h3>
        {day.minutes > 0 && <span className="text-[11px] text-ink-3">{minutesLabel(day.minutes)} estudiados</span>}
      </div>
      {day.classes.length > 0 && (
        <ul className="mb-2 space-y-1">
          {day.classes.map((k) => (
            <li key={k.id} className="flex items-start gap-1.5 text-xs" title={k.place ?? undefined}>
              <Badge tone="neutral" className="shrink-0">Clase</Badge>
              <span className="min-w-0 break-words">
                {k.title}
                <span className="text-ink-3">
                  {" "}
                  · {classHours(k)}
                  {k.place && ` · ${k.place}`}
                </span>
              </span>
            </li>
          ))}
        </ul>
      )}
      {day.events.length > 0 && (
        <ul className="mb-2 space-y-1">
          {day.events.map((e) => (
            <li key={e.id} className="flex flex-wrap items-center gap-1.5 text-xs">
              <Badge tone={e.kind === "examen" ? "bad" : e.kind === "consulta" ? "accent" : "neutral"}>{EVENT_KIND_LABEL[e.kind]}</Badge>
              <span className="min-w-0 break-words">
                {e.title}
                {e.time && <span className="text-ink-3"> · {e.time}</span>}
              </span>
            </li>
          ))}
        </ul>
      )}
      {day.targets.length > 0 && (
        <ul className="mb-2 space-y-1">
          {day.targets.map((b) => (
            <li key={b.id} className="flex items-start gap-1.5 text-xs text-ink-2" title="Fecha objetivo del tema">
              <Flag className="mt-0.5 h-3 w-3 shrink-0 text-warn" />
              <span className="min-w-0 break-words">
                Aprobar {b.name} <span className="text-ink-3">· {b.courseName}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
      {day.tasks.length > 0 && (
        <ul className="divide-y divide-border">
          {day.tasks.map((t) => (
            <TaskRow key={t.id} task={t} courses={courses} today={today} canSave={canSave} compact />
          ))}
        </ul>
      )}
      {empty && <p className="text-xs text-ink-3">{past ? "Nada anotado." : "Libre."}</p>}
      {canSave && !past && (
        <form onSubmit={add} className="mt-2 flex gap-1.5">
          <Input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} placeholder="Agregar tarea" className="h-8 text-xs" aria-label={`Agregar tarea para el ${shortDate(day.date)}`} />
          <Button type="submit" size="sm" variant="outline" aria-label="Agregar" disabled={busy || !title.trim()} className="px-2">
            <Plus className="h-3.5 w-3.5" />
          </Button>
        </form>
      )}
      {error && <p className="mt-1 text-[11px] text-bad">{error}</p>}
    </Card>
  );
}

/** Tareas pendientes sin día planificado: se reparten eligiendo un día de esta semana. */
function UnplannedCard({ tasks, days, courses, today, canSave }: { tasks: StudyTask[]; days: PlanDay[]; courses: CourseOpt[]; today: ISODate; canSave: boolean }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const names = useNames(courses);
  const options = days.filter((d) => d.date >= today);

  async function plan(t: StudyTask, date: string) {
    if (!date) return;
    setError(null);
    const r = await send(`/api/study/tasks/${t.id}`, "PATCH", { plannedDate: date });
    if (!r.ok) return setError(r.error);
    router.refresh();
  }

  return (
    <Card className="min-w-0 border-dashed p-4">
      <h3 className="mb-1 text-sm font-semibold">Sin día asignado</h3>
      <p className="mb-2 text-[11px] text-ink-3">Elegí qué día hacer cada una y pasa al plan.</p>
      {tasks.length === 0 && <p className="text-xs text-ink-3">Todas las tareas tienen día.</p>}
      <ul className="divide-y divide-border">
        {tasks.map((t) => (
          <li key={t.id} className="flex items-center gap-2 py-1.5">
            <div className="min-w-0 flex-1">
              <p className="break-words text-xs">{t.title}</p>
              <p className="text-[11px] text-ink-3">
                {t.courseId ? names.course.get(t.courseId) : "General"}
                {t.dueDate && (
                  <span className={t.dueDate < today ? "text-bad" : ""}>
                    {t.dueDate < today ? ` · venció ${shortDate(t.dueDate)}` : ` · límite ${shortDate(t.dueDate)}`}
                  </span>
                )}
              </p>
            </div>
            {canSave && options.length > 0 && (
              <Select value="" onChange={(e) => plan(t, e.target.value)} className="h-8 w-28 shrink-0 text-xs" aria-label={`Día para ${t.title}`}>
                <option value="">Asignar…</option>
                {options.map((d) => (
                  <option key={d.date} value={d.date}>
                    {d.date === today ? "Hoy" : shortDate(d.date)}
                  </option>
                ))}
              </Select>
            )}
          </li>
        ))}
      </ul>
      {error && <p className="mt-1 text-[11px] text-bad">{error}</p>}
    </Card>
  );
}
