import type { ISODate } from "@/types/finance";
import { addDays } from "@/lib/finance/dates";
import { htmlToText } from "./rich-text";
import { classesOn, type StudyClass } from "./career";
import type { StudyBlock, StudyEvent, StudyNote, StudyTask } from "./types";

/** Día en que una tarea "cae": el que planificaste o, si no, la fecha límite. */
export function taskDay(t: Pick<StudyTask, "plannedDate" | "dueDate">): ISODate | null {
  return t.plannedDate ?? t.dueDate;
}

export interface TaskGroups {
  /** Pendientes cuyo día ya pasó. */
  overdue: StudyTask[];
  today: StudyTask[];
  /** Mañana y los 6 días siguientes. */
  week: StudyTask[];
  later: StudyTask[];
  /** Sin día planificado ni fecha límite. */
  undated: StudyTask[];
  done: StudyTask[];
}

const byDayThenImportant = (a: StudyTask, b: StudyTask) =>
  (taskDay(a) ?? "9999").localeCompare(taskDay(b) ?? "9999") || Number(b.important) - Number(a.important) || a.title.localeCompare(b.title);

/** Agrupa las tareas como se leen en una agenda: atrasadas, hoy, esta semana, más adelante, sin fecha y hechas. */
export function groupTasks(tasks: StudyTask[], today: ISODate): TaskGroups {
  const g: TaskGroups = { overdue: [], today: [], week: [], later: [], undated: [], done: [] };
  const weekEnd = addDays(today, 7);
  for (const t of tasks) {
    if (t.done) {
      g.done.push(t);
      continue;
    }
    const d = taskDay(t);
    if (!d) g.undated.push(t);
    else if (d < today) g.overdue.push(t);
    else if (d === today) g.today.push(t);
    else if (d <= weekEnd) g.week.push(t);
    else g.later.push(t);
  }
  for (const k of ["overdue", "today", "week", "later"] as const) g[k].sort(byDayThenImportant);
  g.undated.sort((a, b) => Number(b.important) - Number(a.important));
  g.done.sort((a, b) => (b.doneOn ?? "").localeCompare(a.doneOn ?? ""));
  return g;
}

export interface PlanDay {
  date: ISODate;
  events: StudyEvent[];
  /** Temas que te propusiste tener aprobados ese día (sin aprobar todavía). */
  targets: (StudyBlock & { courseName: string })[];
  tasks: StudyTask[];
  /** Clases de cursada de ese día. */
  classes: StudyClass[];
  minutes: number;
}

/**
 * Arma los 7 días de la semana que empieza en `monday`: fechas del calendario (las de varios días
 * aparecen en cada día), temas con fecha objetivo, tareas (por día planificado o, si no tiene, por
 * fecha límite) y minutos estudiados.
 */
export function buildWeek(
  monday: ISODate,
  data: {
    events: StudyEvent[];
    courses: { id: string; name: string; blocks: StudyBlock[] }[];
    tasks: StudyTask[];
    sessions: { date: ISODate; minutes: number }[];
    classes?: StudyClass[];
  },
): PlanDay[] {
  // Un tema que ya tiene su tarea no se repite como meta.
  const withTask = new Set(data.tasks.filter((t) => t.blockId).map((t) => t.blockId));
  return Array.from({ length: 7 }, (_, i) => {
    const date = addDays(monday, i);
    return {
      date,
      events: data.events.filter((e) => e.date === date || (e.endDate != null && e.date < date && date <= e.endDate)),
      targets: data.courses.flatMap((c) => c.blocks.filter((b) => b.targetDate === date && b.status !== "aprobado" && !withTask.has(b.id)).map((b) => ({ ...b, courseName: c.name }))),
      tasks: data.tasks.filter((t) => taskDay(t) === date).sort((a, b) => Number(a.done) - Number(b.done) || Number(b.important) - Number(a.important)),
      classes: classesOn(data.classes ?? [], date),
      minutes: data.sessions.filter((s) => s.date === date).reduce((a, s) => a + s.minutes, 0),
    };
  });
}

/** Busca en título y texto, sin importar tildes ni mayúsculas. */
export function matchesNote(n: Pick<StudyNote, "title" | "body">, query: string): boolean {
  const q = fold(query.trim());
  if (!q) return true;
  return fold(`${n.title}\n${htmlToText(n.body)}`).includes(q);
}

const fold = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();

/** Título para mostrar: el que tiene o la primera línea del texto. */
export function noteTitle(n: Pick<StudyNote, "title" | "body">): string {
  if (n.title.trim()) return n.title.trim();
  const first = htmlToText(n.body).split("\n").find((l) => l.trim());
  return first ? first.trim().slice(0, 80) : "Sin título";
}

/**
 * Tareas pendientes para repartir en la semana: las que no tienen día planificado, salvo las que
 * vencen dentro de la semana (esas ya aparecen en su día).
 */
export function unplannedTasks(tasks: StudyTask[], monday: ISODate): StudyTask[] {
  const sunday = addDays(monday, 6);
  return tasks
    .filter((t) => !t.done && !t.plannedDate && !(t.dueDate && t.dueDate >= monday && t.dueDate <= sunday))
    .sort((a, b) => Number(b.important) - Number(a.important) || (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999"));
}
