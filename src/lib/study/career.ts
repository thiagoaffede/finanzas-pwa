import type { ISODate } from "@/types/finance";

/**
 * Plan de la carrera: Tecnicatura Universitaria en Sistemas Electrónicos Industriales Inteligentes
 * (UNS, plan 2024 versión 1). Datos copiados del plan oficial
 * (servicios.uns.edu.ar/grado/plan.asp?dependen=14&carrera=206) y de la página del DIEC, que agrega
 * las ATI como requisito. Los programas son los PDF oficiales de la UNS.
 *
 * Funciones puras: el estado de cada materia lo guarda la base (`study_subjects`).
 */

export const SUBJECT_STATUSES = ["pendiente", "cursando", "cursada", "aprobada"] as const;
export type SubjectStatus = (typeof SUBJECT_STATUSES)[number];

export const SUBJECT_STATUS_LABEL: Record<SubjectStatus, string> = {
  pendiente: "Pendiente",
  cursando: "Cursando",
  cursada: "Cursada",
  aprobada: "Aprobada",
};

export type Term = "anual" | "1c" | "2c";
export const TERM_LABEL: Record<Term, string> = { anual: "Anual", "1c": "1er cuatrimestre", "2c": "2do cuatrimestre" };

/** Correlativa: la otra materia tiene que estar cursada (o aprobada) o aprobada. */
export interface Req {
  code: string;
  need: "cursada" | "aprobada";
}

export interface PlanSubject {
  code: string;
  name: string;
  /** 0 = nivelación (ATI). */
  year: 0 | 1 | 2 | 3;
  term: Term;
  hours: number | null;
  /** Para cursar. */
  cursar: Req[];
  /** Para rendir el final (o promocionar). */
  rendir: Req[];
  /** Cantidad de materias del plan aprobadas que pide (PTS, Seguridad e Higiene, Tópicos, Inglés I). */
  minApproved?: number;
  /** Optativa (se eligen 2) o inglés: no cuentan como obligatorias del año. */
  group?: "optativa" | "ingles";
  programUrl: string | null;
}

const PROG = "https://apps.uns.edu.ar/programas_materias_autorizados";
const c = (code: string): Req => ({ code, need: "cursada" });
const a = (code: string): Req => ({ code, need: "aprobada" });
const same = (...reqs: Req[]) => ({ cursar: reqs, rendir: reqs });

export const PLAN_NAME = "Tec. Univ. en Sistemas Electrónicos Industriales Inteligentes · plan 2024";
export const PLAN_URL = "https://servicios.uns.edu.ar/grado/plan.asp?dependen=14&carrera=206";

export const PLAN_SUBJECTS: PlanSubject[] = [
  { code: "ATI-ACP", name: "ATI: Análisis y Comprensión de Problemas", year: 0, term: "anual", hours: null, ...same(), programUrl: null },
  { code: "ATI-MAT", name: "ATI: Matemática", year: 0, term: "anual", hours: null, ...same(), programUrl: null },

  { code: "2513", name: "Introducción a la TUSEII", year: 1, term: "anual", hours: 64, ...same(), programUrl: `${PROG}/IE/2513.pdf` },
  { code: "8121", name: "Matemática Aplicada T", year: 1, term: "1c", hours: 64, cursar: [a("ATI-MAT")], rendir: [a("ATI-MAT")], programUrl: `${PROG}/MA/8121.pdf` },
  { code: "2820", name: "Principios de Computadoras T", year: 1, term: "1c", hours: 128, cursar: [a("ATI-ACP")], rendir: [a("ATI-ACP")], programUrl: `${PROG}/IE/2820.pdf` },
  { code: "2904", name: "Técnicas de Diseño Digital", year: 1, term: "1c", hours: 96, cursar: [a("ATI-ACP")], rendir: [a("ATI-ACP")], programUrl: `${PROG}/IE/2904.pdf` },
  { code: "2537", name: "Computadoras Digitales T", year: 1, term: "2c", hours: 128, ...same(c("2904")), programUrl: `${PROG}/IE/2537.pdf` },
  { code: "3062", name: "Física Aplicada T", year: 1, term: "2c", hours: 96, ...same(c("8121")), programUrl: `${PROG}/FI/3062.pdf` },
  { code: "2722", name: "Fundamentos de Redes de Datos T", year: 1, term: "2c", hours: 96, ...same(c("2820")), programUrl: `${PROG}/IE/2722.pdf` },

  { code: "2535", name: "Controladores Lógicos y Sistemas de Seguridad", year: 2, term: "1c", hours: 96, ...same(c("2904")), programUrl: `${PROG}/IE/2535.pdf` },
  { code: "2643", name: "Equipamiento Eléctrico", year: 2, term: "1c", hours: 64, ...same(c("8121")), programUrl: `${PROG}/IE/2643.pdf` },
  { code: "2753", name: "Instrumentación", year: 2, term: "1c", hours: 128, ...same(c("3062")), programUrl: `${PROG}/IE/2753.pdf` },
  { code: "2533", name: "Controladores Industriales", year: 2, term: "2c", hours: 96, ...same(c("2535"), c("2643")), programUrl: `${PROG}/IE/2533.pdf` },
  { code: "2862", name: "Sistemas SCADA", year: 2, term: "2c", hours: 64, ...same(c("2722")), programUrl: `${PROG}/IE/2862.pdf` },

  { code: "2818", name: "Práctica Técnica Supervisada", year: 3, term: "anual", hours: 280, ...same(), minApproved: 12, programUrl: `${PROG}/IE/2818.pdf` },
  { code: "2835", name: "Redes de Campo", year: 3, term: "1c", hours: 64, ...same(c("2533"), c("2862")), programUrl: `${PROG}/IE/2835.pdf` },
  { code: "6635", name: "Seguridad, Higiene y Protección Ambiental", year: 3, term: "1c", hours: 64, ...same(), minApproved: 9, programUrl: `${PROG}/IQ/6635.pdf` },
  { code: "2816", name: "Proyecto Final Integrador", year: 3, term: "2c", hours: 96, ...same(c("2533")), programUrl: `${PROG}/IE/2816.pdf` },
  { code: "2868", name: "Sistemas de Control Distribuidos", year: 3, term: "2c", hours: 96, ...same(c("2533"), a("2753")), programUrl: `${PROG}/IE/2868.pdf` },

  // Optativas: una en el 2do cuatrimestre de 2do año y otra en el 1ro de 3ro.
  { code: "2515", name: "Análisis de Datos Industriales", year: 2, term: "2c", hours: null, ...same(c("2533")), group: "optativa", programUrl: null },
  { code: "2534", name: "Control de Procesos T", year: 2, term: "2c", hours: null, ...same(c("2753")), group: "optativa", programUrl: null },
  { code: "2568", name: "Diseño de Circuitos Digitales Industriales", year: 2, term: "2c", hours: 64, cursar: [c("2537"), c("2643")], rendir: [a("2537"), c("2643")], group: "optativa", programUrl: `${PROG}/IE/2568.pdf` },
  { code: "6630", name: "Operaciones Unitarias T I", year: 2, term: "2c", hours: 128, ...same(a("3062")), group: "optativa", programUrl: `${PROG}/IQ/6630.pdf` },
  { code: "2514", name: "Tópicos Especiales T", year: 2, term: "2c", hours: null, ...same(), minApproved: 8, group: "optativa", programUrl: null },

  // Inglés: requisito para recibirte.
  { code: "41", name: "Inglés: lectura comprensiva nivel I", year: 3, term: "2c", hours: 64, ...same(), minApproved: 3, group: "ingles", programUrl: `${PROG}/HU/41.pdf` },
  { code: "42", name: "Inglés: lectura comprensiva nivel II", year: 3, term: "2c", hours: 96, ...same(a("41")), group: "ingles", programUrl: `${PROG}/HU/42.pdf` },
];

/** Cuántas optativas pide el plan. */
export const OPTATIVAS_REQUIRED = 2;

const BY_CODE = new Map(PLAN_SUBJECTS.map((s) => [s.code, s]));
export const planSubject = (code: string) => BY_CODE.get(code) ?? null;
export const subjectName = (code: string) => BY_CODE.get(code)?.name ?? code;

export type Statuses = Record<string, SubjectStatus | undefined>;

const meets = (status: SubjectStatus | undefined, need: Req["need"]) =>
  need === "aprobada" ? status === "aprobada" : status === "cursada" || status === "aprobada";

/** Materias del plan aprobadas (sin contar las ATI ni inglés). */
export function approvedCount(st: Statuses): number {
  return PLAN_SUBJECTS.filter((s) => s.year > 0 && s.group !== "ingles" && st[s.code] === "aprobada").length;
}

export type Availability = "aprobada" | "cursada" | "cursando" | "puede_cursar" | "bloqueada";

export interface SubjectState {
  subject: PlanSubject;
  status: SubjectStatus;
  availability: Availability;
  /** Lo que falta para cursarla (si está bloqueada) o para rendirla (si está cursada). */
  missing: string[];
}

function missingFor(reqs: Req[], min: number | undefined, st: Statuses): string[] {
  const out = reqs.filter((r) => !meets(st[r.code], r.need)).map((r) => `${subjectName(r.code)} ${r.need}`);
  if (min) {
    const n = approvedCount(st);
    if (n < min) out.push(`${min} materias aprobadas (tenés ${n})`);
  }
  return out;
}

export function subjectState(subject: PlanSubject, st: Statuses): SubjectState {
  const status = st[subject.code] ?? "pendiente";
  if (status === "aprobada") return { subject, status, availability: "aprobada", missing: [] };
  if (status === "cursada") return { subject, status, availability: "cursada", missing: missingFor(subject.rendir, subject.minApproved, st) };
  if (status === "cursando") return { subject, status, availability: "cursando", missing: [] };
  const missing = missingFor(subject.cursar, subject.minApproved, st);
  return { subject, status, availability: missing.length ? "bloqueada" : "puede_cursar", missing };
}

export interface CareerSummary {
  /** Obligatorias (sin ATI, optativas ni inglés) + las optativas que pide el plan. */
  total: number;
  approved: number;
  cursando: SubjectState[];
  /** Materias que ya podés cursar, del cuatrimestre que viene primero. */
  canTake: SubjectState[];
  states: SubjectState[];
}

export function careerSummary(st: Statuses): CareerSummary {
  const states = PLAN_SUBJECTS.map((s) => subjectState(s, st));
  const core = states.filter((s) => s.subject.year > 0 && !s.subject.group);
  const optApproved = states.filter((s) => s.subject.group === "optativa" && s.status === "aprobada").length;
  return {
    total: core.length + OPTATIVAS_REQUIRED,
    approved: core.filter((s) => s.status === "aprobada").length + Math.min(OPTATIVAS_REQUIRED, optApproved),
    cursando: states.filter((s) => s.availability === "cursando"),
    canTake: states.filter((s) => s.availability === "puede_cursar" && s.subject.year > 0),
    states,
  };
}

// ─── Horarios de cursada ────────────────────────────────────────────────────

export const CLASS_KINDS = ["teoria", "practica", "teorico_practica", "laboratorio", "consulta"] as const;
export type ClassKind = (typeof CLASS_KINDS)[number];
export const CLASS_KIND_LABEL: Record<ClassKind, string> = {
  teoria: "Teoría",
  practica: "Práctica",
  teorico_practica: "Teórico-práctica",
  laboratorio: "Laboratorio",
  consulta: "Consulta",
};

/** Lunes = 1 … domingo = 7. */
export const WEEKDAY_LABEL = ["", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"] as const;

/** Una clase semanal: se repite el mismo día y horario entre `startsOn` y `endsOn`. */
export interface StudyClass {
  id: string;
  subjectCode: string | null;
  title: string;
  kind: ClassKind;
  weekday: number;
  startTime: string;
  endTime: string;
  place: string | null;
  startsOn: ISODate | null;
  endsOn: ISODate | null;
  notes: string | null;
}

/** Día de la semana de una fecha, lunes = 1. */
export function isoWeekday(d: ISODate): number {
  const [y, m, day] = d.split("-").map(Number);
  const w = new Date(Date.UTC(y, m - 1, day)).getUTCDay();
  return w === 0 ? 7 : w;
}

/** Las clases que caen ese día, por hora. */
export function classesOn<T extends StudyClass>(classes: T[], date: ISODate): T[] {
  const w = isoWeekday(date);
  return classes
    .filter((k) => k.weekday === w && (!k.startsOn || k.startsOn <= date) && (!k.endsOn || date <= k.endsOn))
    .sort((x, y) => x.startTime.localeCompare(y.startTime));
}

/** "18:00"-"22:00" → "18 a 22 h"; con minutos, "18:30 a 20 h". */
export function classHours(k: Pick<StudyClass, "startTime" | "endTime">): string {
  const h = (t: string) => (t.endsWith(":00") ? String(Number(t.slice(0, 2))) : t);
  return `${h(k.startTime)} a ${h(k.endTime)} h`;
}

/** Clases que se pisan (mismo día, horarios que se cruzan, materias distintas). */
export function classClashes<T extends StudyClass>(classes: T[]): [T, T][] {
  const out: [T, T][] = [];
  for (let i = 0; i < classes.length; i++) {
    for (let j = i + 1; j < classes.length; j++) {
      const x = classes[i];
      const y = classes[j];
      if (x.weekday !== y.weekday) continue;
      if ((x.subjectCode ?? x.title) === (y.subjectCode ?? y.title)) continue;
      const overlapDates = (!x.endsOn || !y.startsOn || y.startsOn <= x.endsOn) && (!y.endsOn || !x.startsOn || x.startsOn <= y.endsOn);
      if (overlapDates && x.startTime < y.endTime && y.startTime < x.endTime) out.push([x, y]);
    }
  }
  return out;
}
