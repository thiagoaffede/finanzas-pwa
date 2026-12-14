import type { ISODate } from "@/types/finance";

export const COURSE_KINDS = ["ati", "materia"] as const;
export type CourseKind = (typeof COURSE_KINDS)[number];

export const COURSE_STATUSES = ["cursando", "aprobado", "pausado"] as const;
export type CourseStatus = (typeof COURSE_STATUSES)[number];

export const BLOCK_STATUSES = ["pendiente", "en_curso", "aprobado"] as const;
export type BlockStatus = (typeof BLOCK_STATUSES)[number];

export const EVENT_KINDS = ["examen", "consulta", "autoevaluacion", "entrega", "tramite", "otro"] as const;
export type EventKind = (typeof EVENT_KINDS)[number];

export const EXAM_RESULTS = ["aprobado", "desaprobado", "ausente"] as const;
export type ExamResult = (typeof EXAM_RESULTS)[number];

export const EVENT_KIND_LABEL: Record<EventKind, string> = {
  examen: "Examen",
  consulta: "Consulta",
  autoevaluacion: "Autoevaluación",
  entrega: "Entrega",
  tramite: "Trámite",
  otro: "Otro",
};

export const BLOCK_STATUS_LABEL: Record<BlockStatus, string> = {
  pendiente: "Pendiente",
  en_curso: "En curso",
  aprobado: "Aprobado",
};

export type EventSource = "manual" | "moodle" | "ics" | "plantilla";

export const LEVEL_LABEL = ["Sin empezar", "Leído", "Con el material", "A ciegas", "Lo explico"] as const;

export interface StudyBlock {
  id: string;
  courseId: string;
  position: number;
  name: string;
  groupName: string | null;
  detail: string | null;
  /** 0 sin empezar · 1 leído · 2 con el material · 3 a ciegas · 4 explicado en voz alta. */
  level: number;
  status: BlockStatus;
  targetDate: ISODate | null;
  completedOn: ISODate | null;
}

export interface StudyEvent {
  id: string;
  courseId: string | null;
  kind: EventKind;
  title: string;
  date: ISODate;
  endDate: ISODate | null;
  time: string | null;
  place: string | null;
  link: string | null;
  notes: string | null;
  result: ExamResult | null;
  /** Si vas a ir. Solo cuenta para los tipos de ATTENDABLE_KINDS. */
  attending: boolean;
  source: EventSource;
  externalCourse: string | null;
}

export interface StudyCourse {
  id: string;
  name: string;
  kind: CourseKind;
  status: CourseStatus;
  moodleName: string | null;
  reviewDays: number;
  notes: string | null;
  blocks: StudyBlock[];
}

export interface StudySession {
  id: string;
  courseId: string | null;
  date: ISODate;
  minutes: number;
  source: "pomodoro" | "manual";
  note: string | null;
}

export interface StudyMistake {
  id: string;
  courseId: string | null;
  blockId: string | null;
  date: ISODate;
  description: string;
  fixed: boolean;
}

export const NOTE_KINDS = ["apunte", "resumen", "formula", "duda"] as const;
export type NoteKind = (typeof NOTE_KINDS)[number];

export const NOTE_KIND_LABEL: Record<NoteKind, string> = {
  apunte: "Apunte",
  resumen: "Resumen",
  formula: "Fórmulas",
  duda: "Duda",
};

export interface StudyNote {
  id: string;
  courseId: string | null;
  blockId: string | null;
  kind: NoteKind;
  title: string;
  body: string;
  pinned: boolean;
  resolved: boolean;
  /** ISO (fecha y hora) de la última edición. */
  updatedAt: string;
}

export interface StudyTask {
  id: string;
  courseId: string | null;
  blockId: string | null;
  title: string;
  dueDate: ISODate | null;
  plannedDate: ISODate | null;
  important: boolean;
  done: boolean;
  doneOn: ISODate | null;
}

/** Título de los resúmenes por tema: "Resumen · {tema}". */
export const SUMMARY_PREFIX = "Resumen · ";

/** Fechas a las que se "va" (hay que tildarlas para que cuenten). Trámites, entregas, autoevaluaciones y otros cuentan siempre. */
export const ATTENDABLE_KINDS: readonly EventKind[] = ["examen", "consulta"];

export const isAttendable = (e: Pick<StudyEvent, "kind">) => ATTENDABLE_KINDS.includes(e.kind);

/**
 * Las fechas que van al tablero, a los avisos y al ritmo: los plazos, y los encuentros que tildaste.
 * Excepción: si un curso no tiene ningún examen tildado, su examen pendiente más lejano cuenta igual,
 * para que el ritmo de estudio siempre tenga una fecha límite (destildarlo no lo esconde; cargale el resultado).
 */
export function onAgenda<T extends Pick<StudyEvent, "kind" | "attending"> & Partial<Pick<StudyEvent, "courseId" | "date" | "result">>>(events: T[]): T[] {
  const withExam = new Set(events.filter((e) => e.kind === "examen" && e.attending && e.courseId).map((e) => e.courseId));
  const fallback = new Map<string, T>();
  for (const e of events) {
    if (e.kind !== "examen" || e.attending || e.result || !e.courseId || !e.date || withExam.has(e.courseId)) continue;
    const cur = fallback.get(e.courseId);
    if (!cur || (cur.date ?? "") < e.date) fallback.set(e.courseId, e);
  }
  const extra = new Set(fallback.values());
  return events.filter((e) => !isAttendable(e) || e.attending || extra.has(e));
}
