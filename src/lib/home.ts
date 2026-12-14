import type { ISODate } from "@/types/finance";
import { addDays, diffDays, monthOf, type DueItem } from "@/lib/finance";
import { coursePace, nextExam, studyStreak, weekStart, type CoursePace, type PaceState } from "@/lib/study/pace";
import { groupTasks, taskDay } from "@/lib/study/organizer";
import { CLASS_KIND_LABEL, classHours, classesOn, type StudyClass } from "@/lib/study/career";
import type { StudyCourse, StudyEvent, StudySession, StudyTask } from "@/lib/study/types";

/**
 * El tablero "Tu día": cruza plata y estudio. Funciones puras (sin base) para poder probarlas:
 * la agenda de los próximos días, el resumen de estudio y las alertas de estudio.
 */

export type Tone = "bad" | "warn" | "accent" | "good" | "neutral";

const DOW_LONG = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];
const DOW = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];

function dow(d: ISODate): number {
  const [y, m, day] = d.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, day)).getUTCDay();
}

/** "2026-12-04" → "4/12" */
export const dayMonth = (d: ISODate) => `${Number(d.slice(8, 10))}/${Number(d.slice(5, 7))}`;
/** "2026-12-04" → "viernes 4/12" */
export const longDay = (d: ISODate) => `${DOW_LONG[dow(d)].toLowerCase()} ${dayMonth(d)}`;

/** Encabezado de un día de la agenda: "Hoy", "Mañana" o "Martes". */
export function agendaDayLabel(today: ISODate, d: ISODate): { title: string; sub: string } {
  const n = diffDays(today, d);
  const sub = `${DOW[dow(d)]} ${dayMonth(d)}`;
  if (n === 0) return { title: "Hoy", sub };
  if (n === 1) return { title: "Mañana", sub };
  return { title: DOW_LONG[dow(d)], sub: dayMonth(d) };
}

// ─── Agenda ─────────────────────────────────────────────────────────────────

/** De qué lado viene cada cosa: define el color del punto. */
export type AgendaSide = "plata" | "cobro" | "estudio";

export interface AgendaItem {
  id: string;
  side: AgendaSide;
  label: string;
  /** Monto (en centavos) o, si no hay, un texto a la derecha (horario, %). */
  amountCents?: number;
  right?: string;
  badge?: { text: string; tone: Tone };
  href?: string;
  /** Para ordenar dentro del día (menor primero). */
  order: number;
}

export interface AgendaDay {
  date: ISODate;
  items: AgendaItem[];
}

export interface ConsultaClash {
  date: ISODate;
  time: string;
  titles: string[];
}

export interface AgendaInput {
  today: ISODate;
  days?: number;
  /** Vencimientos del mes (`dueItems`), pagos incluidos: se filtran acá. */
  due: DueItem[];
  /** Cuotas de tarjeta de los meses que siguen (las del mes ya vienen en `due`). */
  laterInstallments?: { month: string; dueDate: ISODate; amountCents: number }[];
  salary?: { date: ISODate; amountCents: number } | null;
  sac?: { date: ISODate; amountCents: number } | null;
  rentChange?: { date: ISODate; increasePct: number } | null;
  events: StudyEvent[];
  tasks: StudyTask[];
  /** Clases semanales de cursada. */
  classes?: StudyClass[];
}

/** "18:00" → "18 h" */
const hour = (t: string) => (t.endsWith(":00") ? `${Number(t.slice(0, 2))} h` : t);

/** Consultas del mismo día y hora de cursos distintos: no se puede ir a las dos. */
export function consultaClashes(events: StudyEvent[], from: ISODate, to: ISODate): ConsultaClash[] {
  const slots = new Map<string, StudyEvent[]>();
  for (const e of events) {
    if (e.kind !== "consulta" || !e.time || e.date < from || e.date > to) continue;
    const k = `${e.date} ${e.time}`;
    slots.set(k, [...(slots.get(k) ?? []), e]);
  }
  return [...slots.values()]
    .filter((list) => new Set(list.map((e) => e.courseId ?? e.title)).size > 1)
    .map((list) => ({ date: list[0].date, time: list[0].time!, titles: list.map((e) => e.title) }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * Los próximos días en una sola lista: vencimientos, cobro, aumento de alquiler, fechas de estudio
 * y tareas. Lo vencido sin pagar se muestra hoy. Las tareas de hoy van en una línea (se ven arriba).
 */
export function buildAgenda(input: AgendaInput): AgendaDay[] {
  const { today } = input;
  const last = addDays(today, (input.days ?? 7) - 1);
  const inWindow = (d: ISODate) => d >= today && d <= last;
  const byDay = new Map<ISODate, AgendaItem[]>();
  const push = (date: ISODate, item: AgendaItem) => byDay.set(date, [...(byDay.get(date) ?? []), item]);

  for (const d of input.due) {
    if (d.paid) continue;
    if (d.dueDate < today) {
      push(today, { id: `due-${d.id}`, side: "plata", label: d.label, amountCents: d.amountCents, badge: { text: "Vencido", tone: "bad" }, href: "/movimientos", order: 1 });
    } else if (inWindow(d.dueDate)) {
      const badge = d.dueDate === today ? { text: "Vence hoy", tone: "bad" as const } : undefined;
      push(d.dueDate, { id: `due-${d.id}`, side: "plata", label: d.label, amountCents: d.amountCents, badge, href: d.kind === "card" ? "/presupuesto" : "/movimientos", order: 2 });
    }
  }

  const later = new Map<string, { dueDate: ISODate; amountCents: number; n: number }>();
  for (const i of input.laterInstallments ?? []) {
    if (!inWindow(i.dueDate) || i.month <= monthOf(today)) continue;
    const g = later.get(i.month) ?? { dueDate: i.dueDate, amountCents: 0, n: 0 };
    later.set(i.month, { dueDate: i.dueDate > g.dueDate ? i.dueDate : g.dueDate, amountCents: g.amountCents + i.amountCents, n: g.n + 1 });
  }
  for (const [month, g] of later) {
    push(g.dueDate, { id: `cuotas-${month}`, side: "plata", label: `Cuotas de tarjeta (${g.n})`, amountCents: g.amountCents, href: "/presupuesto", order: 2 });
  }

  if (input.salary && inWindow(input.salary.date) && input.salary.amountCents > 0) {
    push(input.salary.date, { id: "salary", side: "cobro", label: "Cobrás el sueldo", amountCents: input.salary.amountCents, href: "/sueldo-alquiler", order: 0 });
  }
  if (input.sac && inWindow(input.sac.date) && input.sac.amountCents > 0) {
    push(input.sac.date, { id: "sac", side: "cobro", label: "Aguinaldo (estimado)", amountCents: input.sac.amountCents, href: "/sueldo-alquiler", order: 0.5 });
  }
  if (input.rentChange && inWindow(input.rentChange.date)) {
    push(input.rentChange.date, {
      id: "rent-change",
      side: "plata",
      label: "Aumento de alquiler",
      right: `+${(input.rentChange.increasePct * 100).toFixed(1).replace(".", ",")} %`,
      href: "/sueldo-alquiler",
      order: 3,
    });
  }

  const clashes = consultaClashes(input.events, today, last);
  const clashKeys = new Set(clashes.map((c) => `${c.date} ${c.time}`));
  for (const e of input.events) {
    if (e.result || !inWindow(e.date)) continue;
    const time = e.time ? hour(e.time) : undefined;
    if (e.kind === "examen") {
      push(e.date, { id: `ev-${e.id}`, side: "estudio", label: e.title, right: time, badge: { text: "Examen", tone: "bad" }, href: "/estudio", order: -1 });
    } else {
      const clash = e.kind === "consulta" && clashKeys.has(`${e.date} ${e.time}`);
      const badge = clash ? { text: "Se pisa con otra", tone: "warn" as const } : e.kind === "tramite" ? { text: "Trámite", tone: "accent" as const } : undefined;
      push(e.date, { id: `ev-${e.id}`, side: "estudio", label: e.title, right: time, badge, href: "/estudio", order: 4 });
    }
  }

  for (let d = today; d <= last; d = addDays(d, 1)) {
    for (const k of classesOn(input.classes ?? [], d)) {
      push(d, { id: `class-${k.id}-${d}`, side: "estudio", label: k.title, right: classHours(k), badge: { text: CLASS_KIND_LABEL[k.kind], tone: "neutral" }, href: "/estudio/carrera", order: 3.5 });
    }
  }

  // Tareas: las de hoy (y las atrasadas con día) en una línea; las de los días que siguen, una por una.
  const g = groupTasks(input.tasks, today);
  const todayCount = g.overdue.filter((t) => t.plannedDate).length + g.today.length;
  if (todayCount > 0) {
    push(today, { id: "tasks-today", side: "estudio", label: `${todayCount} ${todayCount === 1 ? "tarea" : "tareas"} de estudio`, right: "arriba", href: "/estudio/organizar?tab=tareas", order: 5 });
  }
  const perDay = new Map<ISODate, StudyTask[]>();
  for (const t of g.week) {
    const d = taskDay(t)!;
    if (inWindow(d)) perDay.set(d, [...(perDay.get(d) ?? []), t]);
  }
  for (const [d, list] of perDay) {
    if (list.length > 2) {
      push(d, { id: `tasks-${d}`, side: "estudio", label: `${list.length} tareas de estudio`, href: "/estudio/organizar?tab=semana", order: 5 });
    } else {
      for (const t of list) push(d, { id: `task-${t.id}`, side: "estudio", label: t.title, href: "/estudio/organizar?tab=tareas", order: 5 });
    }
  }

  return [...byDay.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, items]) => ({ date, items: items.sort((a, b) => a.order - b.order) }));
}

// ─── Resumen de estudio ─────────────────────────────────────────────────────

export interface CourseSummary {
  id: string;
  name: string;
  pace: CoursePace;
  /** Una línea debajo de la barra. */
  hint: string;
  hintTone: Tone | null;
}

export interface StudyOverview {
  courses: CourseSummary[];
  /** El examen más cercano (puede ser de varios cursos el mismo día). */
  firstExam: { date: ISODate; days: number; courses: string[] } | null;
  /** El peor ritmo entre los cursos con examen. */
  state: PaceState | null;
  /** Qué tiene que hacer para llegar, en una línea. */
  paceLine: string | null;
  todayTasks: StudyTask[];
  weekMinutes: number;
  lastWeekMinutes: number;
  streak: number;
}

const STATE_RANK: Record<PaceState, number> = { atrasado: 0, justo: 1, al_dia: 2, sin_fecha: 3, terminado: 4 };

export const PACE_BADGE: Record<PaceState, { label: string; tone: Tone }> = {
  atrasado: { label: "Atrasado", tone: "bad" },
  justo: { label: "Ritmo justo", tone: "warn" },
  al_dia: { label: "Al día", tone: "good" },
  sin_fecha: { label: "Sin fecha de examen", tone: "neutral" },
  terminado: { label: "A repasar", tone: "good" },
};

/** Sin temas cerrados a menos de esto del examen ya es para preocuparse. */
const STALL_DAYS = 21;

function paceLine(p: CoursePace): string | null {
  if (p.state === "terminado") return p.daysToExam !== null ? `Terminaste los temas: ${p.daysToExam} días para repasar` : null;
  if (p.daysPerBlock === null || p.studyDays === null) return null;
  const review = p.daysToExam! - p.studyDays;
  const tail = review > 0 ? ` para llegar con ${review} ${review === 1 ? "día" : "días"} de repaso` : "";
  if (p.daysPerBlock < 1) return `Más de un tema por día${tail}`;
  const every = Math.floor(p.daysPerBlock);
  return `${every === 1 ? "Un tema por día" : `Un tema cada ${every} días`}${tail}`;
}

export function studyOverview(courses: StudyCourse[], events: StudyEvent[], tasks: StudyTask[], sessions: StudySession[], today: ISODate): StudyOverview {
  const active = courses.filter((c) => c.status === "cursando");
  const summaries: CourseSummary[] = active.map((c) => {
    const pace = coursePace(c.blocks, today, nextExam(events, c.id, today), c.reviewDays);
    let hint = pace.next ? `Sigue: ${pace.next.name}` : pace.message;
    let hintTone: Tone | null = null;
    if (pace.overdue.length) {
      hint = `Atrasado: ${pace.overdue[0].name}${pace.overdue.length > 1 ? ` y ${pace.overdue.length - 1} más` : ""}`;
      hintTone = "bad";
    } else if (pace.approved === 0 && pace.total > 0 && pace.daysToExam !== null && pace.daysToExam <= STALL_DAYS) {
      hint = pace.next ? `Sin temas cerrados: arrancá por ${pace.next.name}` : "Sin temas cerrados todavía";
      hintTone = "bad";
    }
    return { id: c.id, name: c.name, pace, hint, hintTone };
  });

  const withExam = summaries.filter((s) => s.pace.examDate);
  const firstDate = withExam.map((s) => s.pace.examDate!).sort()[0] ?? null;
  const firstCourses = withExam.filter((s) => s.pace.examDate === firstDate);
  const ranked = [...(withExam.length ? withExam : summaries)].sort((a, b) => STATE_RANK[a.pace.state] - STATE_RANK[b.pace.state]);
  const lead = firstCourses.sort((a, b) => STATE_RANK[a.pace.state] - STATE_RANK[b.pace.state])[0] ?? null;

  const g = groupTasks(tasks, today);
  const monday = weekStart(today);
  const prevMonday = addDays(monday, -7);
  const sum = (from: ISODate, to: ISODate) => sessions.filter((s) => s.date >= from && s.date < to).reduce((a, s) => a + s.minutes, 0);

  return {
    courses: summaries,
    firstExam: firstDate ? { date: firstDate, days: diffDays(today, firstDate), courses: firstCourses.map((s) => s.name) } : null,
    state: ranked[0]?.pace.state ?? null,
    paceLine: lead ? paceLine(lead.pace) : null,
    todayTasks: [...g.overdue.filter((t) => t.plannedDate), ...g.today],
    weekMinutes: sum(monday, addDays(monday, 7)),
    lastWeekMinutes: sum(prevMonday, monday),
    streak: studyStreak(sessions.map((s) => s.date), today),
  };
}

// ─── Alertas de estudio ─────────────────────────────────────────────────────

export interface HomeAlert {
  id: string;
  tone: Tone;
  title: string;
  text: string;
  href?: string;
  /**
   * Con qué clave se recuerda que lo descartaste. Si no se da, es el id más el título:
   * así, si el aviso cambia de verdad (otro monto, otra fecha), vuelve a aparecer.
   */
  dismissKey?: string;
}

/** La clave con la que se guarda un aviso descartado. */
export function alertKey(a: HomeAlert): string {
  return (a.dismissKey ?? `${a.id}|${a.title}`).slice(0, 200);
}

/** Saca los avisos descartados y cuenta cuántos quedaron ocultos. */
export function visibleAlerts(list: HomeAlert[], dismissed: Record<string, string>): { alerts: HomeAlert[]; hidden: number } {
  const alerts = list.filter((a) => !(alertKey(a) in dismissed));
  return { alerts, hidden: list.length - alerts.length };
}

/** Olvida los descartes viejos (más de `days` días) para que la lista no crezca para siempre. */
export function pruneDismissed(dismissed: Record<string, ISODate>, today: ISODate, days = 90): Record<string, ISODate> {
  const from = addDays(today, -days);
  return Object.fromEntries(Object.entries(dismissed).filter(([, d]) => d >= from));
}

/** Lo de estudio que merece estar en "Para revisar", lo urgente primero. */
export function studyAlerts(overview: StudyOverview, events: StudyEvent[], tasks: StudyTask[], today: ISODate): HomeAlert[] {
  const out: HomeAlert[] = [];
  for (const c of overview.courses) {
    if (c.hintTone !== "bad") continue;
    out.push({
      id: `course-${c.id}`,
      tone: "bad",
      title: c.pace.overdue.length ? `${c.name}: vas atrasado` : `${c.name}: sin temas cerrados`,
      text: c.pace.overdue.length ? c.pace.message : `${c.hint.replace("Sin temas cerrados: a", "A")}. Faltan ${c.pace.daysToExam} días para el examen.`,
      href: "/estudio",
    });
  }
  for (const k of consultaClashes(events, today, addDays(today, 13))) {
    out.push({
      id: `clash-${k.date}-${k.time}`,
      tone: "warn",
      title: `El ${longDay(k.date)} se pisan las consultas`,
      text: `${k.titles.join(" y ")}, las dos a las ${hour(k.time)}.`,
      href: "/estudio",
    });
  }
  const g = groupTasks(tasks, today);
  const unplanned = g.overdue.filter((t) => !t.plannedDate).length;
  if (unplanned > 0) {
    out.push({
      id: "tasks-unplanned",
      tone: "warn",
      title: `${unplanned} ${unplanned === 1 ? "tarea vencida" : "tareas vencidas"} sin día`,
      text: "Repartilas en la semana para que no se amontonen.",
      href: "/estudio/organizar?tab=semana",
    });
  }
  for (const e of events) {
    if (e.kind !== "tramite" || e.result) continue;
    const d = diffDays(today, e.date);
    const open = e.endDate ? e.date <= today && today <= e.endDate : false;
    if ((d >= 0 && d <= 21) || open) {
      out.push({
        id: `tramite-${e.id}`,
        tone: "accent",
        title: open ? `${e.title}: abierta hasta el ${dayMonth(e.endDate!)}` : `${e.title}: ${d === 0 ? "hoy" : d === 1 ? "mañana" : `el ${longDay(e.date)}`}`,
        text: d > 3 ? "Te aviso 3 días antes y el mismo día." : "No te olvides.",
        href: "/estudio",
      });
    }
  }
  return out;
}

const MONTHS_LONG = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

/** "2026-11-30" → "Lunes 30 de noviembre" */
export function todayTitle(d: ISODate): string {
  return `${DOW_LONG[dow(d)]} ${Number(d.slice(8, 10))} de ${MONTHS_LONG[Number(d.slice(5, 7)) - 1]}`;
}

const TONE_RANK: Record<Tone, number> = { bad: 0, warn: 1, accent: 2, good: 3, neutral: 4 };

/** Ordena las alertas: lo urgente primero (estable dentro del mismo tono). */
export function sortAlerts(list: HomeAlert[]): HomeAlert[] {
  return list.map((a, i) => ({ a, i })).sort((x, y) => TONE_RANK[x.a.tone] - TONE_RANK[y.a.tone] || x.i - y.i).map((x) => x.a);
}
