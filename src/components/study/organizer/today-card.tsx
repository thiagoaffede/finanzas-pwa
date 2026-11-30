import Link from "next/link";
import { CalendarDays, HelpCircle, ListTodo, NotebookPen } from "lucide-react";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { groupTasks } from "@/lib/study/organizer";
import type { StudyNote, StudyTask } from "@/lib/study/types";
import type { ISODate } from "@/types/finance";
import { TaskRow, type CourseOpt } from "./tasks";

/** Resumen en la página Estudio: lo de hoy (y lo atrasado), las dudas abiertas y accesos a Organizar. */
export function TodayCard({ tasks, notes, courses, today, canSave }: { tasks: StudyTask[]; notes: StudyNote[]; courses: CourseOpt[]; today: ISODate; canSave: boolean }) {
  const g = groupTasks(tasks, today);
  // Lo atrasado que tenía día va acá; lo vencido sin día se reparte desde la semana.
  const list = [...g.overdue.filter((t) => t.plannedDate), ...g.today];
  const toPlan = g.overdue.length - g.overdue.filter((t) => t.plannedDate).length;
  const lateCount = list.length - g.today.length;
  const doneToday = g.done.filter((t) => t.doneOn === today).length;
  const doubts = notes.filter((n) => n.kind === "duda" && !n.resolved).length;
  const links = [
    { href: "/estudio/organizar?tab=semana", label: "Semana", icon: CalendarDays },
    { href: "/estudio/organizar?tab=tareas", label: "Tareas", icon: ListTodo },
    { href: "/estudio/organizar?tab=anotador", label: "Anotador", icon: NotebookPen },
  ];
  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>Para hoy</CardTitle>
          <CardDescription>
            {list.length ? `${list.length} ${list.length === 1 ? "tarea" : "tareas"}` : "Sin tareas para hoy"}
            {lateCount > 0 && <span className="text-bad"> ({lateCount} atrasadas)</span>}
            {doneToday > 0 && ` · ${doneToday} hechas hoy`}
          </CardDescription>
        </div>
      </CardHeader>
      {list.length > 0 && (
        <ul className="mb-3 divide-y divide-border">
          {list.slice(0, 6).map((t) => (
            <TaskRow key={t.id} task={t} courses={courses} today={today} canSave={canSave} compact />
          ))}
        </ul>
      )}
      {list.length > 6 && (
        <Link href="/estudio/organizar?tab=tareas" className="mb-3 block text-xs text-accent">
          Ver las {list.length - 6} restantes →
        </Link>
      )}
      {toPlan > 0 && (
        <Link href="/estudio/organizar?tab=semana" className="mb-2 flex items-center gap-1.5 rounded-xl bg-bad-soft px-3 py-2 text-xs text-bad">
          <CalendarDays className="h-3.5 w-3.5 shrink-0" />
          {toPlan} {toPlan === 1 ? "tarea vencida" : "tareas vencidas"} sin día: repartilas en la semana →
        </Link>
      )}
      {doubts > 0 && (
        <Link href="/estudio/organizar?tab=anotador" className="mb-3 flex items-center gap-1.5 rounded-xl bg-warn-soft px-3 py-2 text-xs text-warn">
          <HelpCircle className="h-3.5 w-3.5 shrink-0" />
          {doubts} {doubts === 1 ? "duda anotada" : "dudas anotadas"} para llevar a la consulta
        </Link>
      )}
      <div className="grid grid-cols-3 gap-2">
        {links.map(({ href, label, icon: Icon }) => (
          <Link key={href} href={href} className="flex flex-col items-center gap-1 rounded-xl border border-border py-2.5 text-xs text-ink-2 hover:bg-surface-muted">
            <Icon className="h-4 w-4" />
            {label}
          </Link>
        ))}
      </div>
    </Card>
  );
}
