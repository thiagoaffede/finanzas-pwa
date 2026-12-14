import type { StudyClass } from "./career";
import type { ISODate } from "@/types/finance";
import { addDays } from "@/lib/finance/dates";
import { STUDY_TEMPLATES } from "./templates";
import type { StudyCourse, StudyEvent, StudyMistake, StudyNote, StudySession, StudyTask } from "./types";

/** Datos de ejemplo para ver la sección sin base de datos (los ATI de la UNS a medio camino). */
export function demoStudy(today: ISODate) {
  const t = STUDY_TEMPLATES[0];
  const courses: StudyCourse[] = t.courses.map((c, ci) => ({
    id: `demo-c${ci}`,
    name: c.name,
    kind: "ati",
    status: "cursando",
    moodleName: null,
    reviewDays: c.reviewDays,
    notes: c.notes ?? null,
    blocks: c.blocks.map((b, i) => {
      // Aprobados los que vencían hace más de una semana; el resto, en camino.
      const done = !!b.target && b.target < addDays(today, -7);
      return {
        id: `demo-c${ci}-b${i}`,
        courseId: `demo-c${ci}`,
        position: i + 1,
        name: b.name,
        groupName: b.group ?? null,
        detail: b.detail ?? null,
        level: done ? (i % 3 === 0 ? 4 : 3) : b.target && b.target < today ? 1 : 0,
        status: done ? "aprobado" : b.target && b.target < today ? "en_curso" : "pendiente",
        targetDate: b.target ?? null,
        completedOn: done ? b.target! : null,
      };
    }),
  }));
  const base = { time: null, place: null, link: null, result: null, externalCourse: null, attending: true } as const;
  const events: StudyEvent[] = [
    ...t.events.map((e, i) => ({ ...base, id: `demo-e${i}`, courseId: null, kind: e.kind, title: e.title, date: e.date, endDate: e.endDate ?? null, notes: e.notes ?? null, source: "plantilla" as const })),
    ...t.courses.flatMap((c, ci) =>
      c.events.map((e, i) => ({ ...base, id: `demo-c${ci}-e${i}`, courseId: `demo-c${ci}`, kind: e.kind, title: e.title, date: e.date, endDate: null, notes: e.notes ?? null, source: "plantilla" as const })),
    ),
  ];
  const sessions: StudySession[] = Array.from({ length: 10 }, (_, i) => ({
    id: `demo-s${i}`,
    courseId: `demo-c${i % 2}`,
    date: addDays(today, -Math.floor(i / 2)),
    minutes: i % 3 === 0 ? 50 : 25,
    source: "pomodoro",
    note: null,
  }));
  const mistakes: StudyMistake[] = [
    { id: "demo-m1", courseId: "demo-c0", blockId: "demo-c0-b2", date: addDays(today, -3), description: "Distribuí mal el signo en −(a − b)²", fixed: false },
    { id: "demo-m2", courseId: "demo-c1", blockId: null, date: addDays(today, -5), description: "Usé un dato implícito que el enunciado no daba", fixed: true },
  ];
  const at = new Date(`${today}T12:00:00-03:00`).toISOString();
  const notes: StudyNote[] = [
    { id: "demo-n1", courseId: "demo-c0", blockId: null, kind: "formula", title: "Propiedades de potencias", body: "aⁿ · aᵐ = aⁿ⁺ᵐ\naⁿ : aᵐ = aⁿ⁻ᵐ\n(aⁿ)ᵐ = aⁿ·ᵐ\na⁰ = 1 (a ≠ 0)\na⁻ⁿ = 1/aⁿ", pinned: true, resolved: false, updatedAt: at },
    { id: "demo-n2", courseId: "demo-c0", blockId: null, kind: "duda", title: "¿Cuándo se invierte la desigualdad?", body: "Al multiplicar o dividir por un negativo. Preguntar en la tutoría si pasa lo mismo con el valor absoluto.", pinned: false, resolved: false, updatedAt: at },
    { id: "demo-n3", courseId: "demo-c1", blockId: null, kind: "resumen", title: "Cómo encarar un problema", body: "1. Leer dos veces y subrayar datos.\n2. ¿Qué me piden?\n3. Hacer un dibujo o tabla.\n4. Resolver un caso chico primero.\n5. Verificar con el enunciado.", pinned: false, resolved: false, updatedAt: at },
  ];
  const tasks: StudyTask[] = [
    { id: "demo-t1", courseId: "demo-c0", blockId: null, title: "Hacer actividades pág. 109 a 115", dueDate: addDays(today, 2), plannedDate: today, important: true, done: false, doneOn: null },
    { id: "demo-t2", courseId: "demo-c1", blockId: null, title: "Test de seguimiento 10", dueDate: addDays(today, 3), plannedDate: addDays(today, 1), important: false, done: false, doneOn: null },
    { id: "demo-t3", courseId: null, blockId: null, title: "Inscribirme al examen", dueDate: addDays(today, 10), plannedDate: null, important: true, done: false, doneOn: null },
    { id: "demo-t4", courseId: "demo-c0", blockId: null, title: "Repasar planilla de errores", dueDate: null, plannedDate: addDays(today, -1), important: false, done: true, doneOn: addDays(today, -1) },
  ];
  // Horario de ejemplo: el de Matemática Aplicada (comisión 1) del 1er cuatrimestre 2026.
  const classes: StudyClass[] = [
    { id: "demo-k1", subjectCode: "8121", title: "Matemática Aplicada T", kind: "teorico_practica", weekday: 5, startTime: "18:00", endTime: "22:00", place: "Aula 1 (Agronomía)", startsOn: null, endsOn: null, notes: null },
  ];
  return { courses, events, sessions, mistakes, notes, tasks, classes, spend: [{ date: addDays(today, -4), amountCents: 1_250_000, description: "Fotocopias cuadernillo" }] };
}
