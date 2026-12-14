import { and, asc, desc, eq, gte, inArray, isNotNull, isNull, lte, or, sql } from "drizzle-orm";
import { SUMMARY_PREFIX } from "@/lib/study/types";
import * as s from "@/lib/db/schema";
import type { Db } from "./db-type";
import type { ISODate } from "@/types/finance";
import { addDays } from "@/lib/finance/dates";
import type { EventSource, StudyBlock, StudyCourse, StudyEvent, StudyMistake, StudyNote, StudySession, StudyTask } from "@/lib/study/types";
import type { BlockInput, BlockPatch, CourseInput, CoursePatch, EventInput, EventPatch, MistakeInput, MistakePatch, NoteInput, NotePatch, SessionInput, TaskInput, TaskPatch } from "@/lib/study/schemas";
import type { CourseTemplate, StudyTemplate } from "@/lib/study/templates";
import type { StudyClass, SubjectStatus } from "@/lib/study/career";
import type { ClassInput, ClassPatch, SubjectPatch } from "@/lib/study/schemas";
import type { MoodleSnapshot } from "@/lib/study/moodle-snapshot";
import { blockKey, norm, planStudyDedupe, type StudyRows } from "@/lib/study/dedupe";

/** Acceso a datos de la sección Estudio. */

type BlockRow = typeof s.studyBlocks.$inferSelect;
type EventRow = typeof s.studyEvents.$inferSelect;

const toBlock = (b: BlockRow): StudyBlock => ({
  id: b.id,
  courseId: b.courseId,
  position: b.position,
  name: b.name,
  groupName: b.groupName,
  detail: b.detail,
  level: b.level,
  status: b.status as StudyBlock["status"],
  targetDate: b.targetDate,
  completedOn: b.completedOn,
});

const toEvent = (e: EventRow): StudyEvent => ({
  id: e.id,
  courseId: e.courseId,
  kind: e.kind as StudyEvent["kind"],
  title: e.title,
  date: e.date,
  endDate: e.endDate,
  time: e.time,
  place: e.place,
  link: e.link,
  notes: e.notes,
  result: e.result as StudyEvent["result"],
  attending: e.attending,
  source: e.source as StudyEvent["source"],
  externalCourse: e.externalCourse,
});

// ─── Cursos ─────────────────────────────────────────────────────────────────
export async function listCourses(db: Db): Promise<StudyCourse[]> {
  const courses = await db.select().from(s.studyCourses).where(eq(s.studyCourses.archived, false)).orderBy(asc(s.studyCourses.createdAt));
  if (!courses.length) return [];
  const blocks = await db
    .select()
    .from(s.studyBlocks)
    .where(inArray(s.studyBlocks.courseId, courses.map((c) => c.id)))
    .orderBy(asc(s.studyBlocks.position));
  return courses.map((c) => ({
    id: c.id,
    name: c.name,
    kind: c.kind as StudyCourse["kind"],
    status: c.status as StudyCourse["status"],
    moodleName: c.moodleName,
    reviewDays: c.reviewDays,
    notes: c.notes,
    blocks: blocks.filter((b) => b.courseId === c.id).map(toBlock),
  }));
}

/** Crea el curso con sus bloques ("Bloque 1", "Bloque 2"…, o los nombres que vengan). */
export async function createCourse(db: Db, input: CourseInput) {
  const [course] = await db
    .insert(s.studyCourses)
    .values({ name: input.name, kind: input.kind, moodleName: input.moodleName ?? null, reviewDays: input.reviewDays, notes: input.notes ?? null })
    .returning();
  const names = Array.from({ length: input.blocks }, (_, i) => `Bloque ${i + 1}`);
  if (names.length) await db.insert(s.studyBlocks).values(names.map((name, i) => ({ courseId: course.id, position: i + 1, name })));
  if (input.examDate) await db.insert(s.studyEvents).values({ courseId: course.id, kind: "examen", title: `Examen ${input.name}`, date: input.examDate, attending: true });
  return course;
}

/**
 * Curso activo con ese nombre, sin importar mayúsculas ni tildes ("MATEMÁTICA" es "Matemática"), o
 * con el mismo nombre de Moodle. Así cargar la plantilla o los datos del aula no arma un curso repetido.
 */
async function findCourseByName(db: Db, name: string, moodleName?: string | null) {
  const all = await db.select().from(s.studyCourses).where(eq(s.studyCourses.archived, false)).orderBy(asc(s.studyCourses.createdAt));
  const m = norm(moodleName);
  return all.find((c) => norm(c.name) === norm(name)) ?? (m ? all.find((c) => c.moodleName && (m.startsWith(norm(c.moodleName)) || norm(c.moodleName).startsWith(m))) : undefined);
}

/**
 * Carga un curso armado (plantilla) con sus temas, fechas objetivo y fechas del calendario.
 * Si ya existe un curso con ese nombre no hace nada (se puede tocar el botón dos veces sin duplicar).
 */
export async function createCourseFromTemplate(db: Db, t: CourseTemplate): Promise<{ created: boolean; id: string }> {
  const existing = await findCourseByName(db, t.name);
  if (existing) return { created: false, id: existing.id };
  const [course] = await db
    .insert(s.studyCourses)
    .values({ name: t.name, kind: "ati", moodleName: t.moodleName ?? null, reviewDays: t.reviewDays, notes: t.notes ?? null })
    .returning();
  await db.insert(s.studyBlocks).values(
    t.blocks.map((b, i) => ({ courseId: course.id, position: i + 1, name: b.name, groupName: b.group ?? null, detail: b.detail ?? null, targetDate: b.target ?? null })),
  );
  if (t.events.length) {
    await db
      .insert(s.studyEvents)
      .values(
        t.events.map((e) => ({
          courseId: course.id,
          kind: e.kind,
          title: e.title,
          date: e.date,
          endDate: e.endDate ?? null,
          notes: e.notes ?? null,
          source: "plantilla",
          externalUid: `${e.uid}:${course.id}`,
        })),
      )
      .onConflictDoNothing();
  }
  return { created: true, id: course.id };
}

export async function updateCourse(db: Db, id: string, patch: CoursePatch & { archived?: boolean }) {
  const [row] = await db
    .update(s.studyCourses)
    .set({ ...patch, updatedAt: new Date() })
    .where(eq(s.studyCourses.id, id))
    .returning();
  return row ?? null;
}

/** Borra el curso con sus temas y errores; sus fechas de plantilla también (las demás quedan sin curso). */
export async function deleteCourse(db: Db, id: string) {
  await db.delete(s.studyEvents).where(and(eq(s.studyEvents.courseId, id), eq(s.studyEvents.source, "plantilla")));
  const rows = await db.delete(s.studyCourses).where(eq(s.studyCourses.id, id)).returning({ id: s.studyCourses.id });
  return rows.length > 0;
}

/** Carga una plantilla completa: sus cursos y sus fechas generales. No duplica si se toca dos veces. */
export async function loadTemplate(db: Db, t: StudyTemplate): Promise<{ created: number; skipped: number }> {
  let created = 0;
  for (const c of t.courses) if ((await createCourseFromTemplate(db, c)).created) created++;
  if (t.events.length) {
    await db
      .insert(s.studyEvents)
      .values(t.events.map((e) => ({ kind: e.kind, title: e.title, date: e.date, endDate: e.endDate ?? null, notes: e.notes ?? null, source: "plantilla", externalUid: e.uid })))
      .onConflictDoNothing();
  }
  return { created, skipped: t.courses.length - created };
}

// ─── Bloques ────────────────────────────────────────────────────────────────
export async function listBlocks(db: Db, courseId: string): Promise<StudyBlock[]> {
  const rows = await db.select().from(s.studyBlocks).where(eq(s.studyBlocks.courseId, courseId)).orderBy(asc(s.studyBlocks.position));
  return rows.map(toBlock);
}

export async function createBlock(db: Db, input: BlockInput) {
  const [{ max }] = await db
    .select({ max: sql<number>`coalesce(max(${s.studyBlocks.position}), 0)` })
    .from(s.studyBlocks)
    .where(eq(s.studyBlocks.courseId, input.courseId));
  const [row] = await db
    .insert(s.studyBlocks)
    .values({ courseId: input.courseId, name: input.name, position: Number(max) + 1, targetDate: input.targetDate ?? null })
    .returning();
  return toBlock(row);
}

/** Cambia el estado, el nombre o la fecha objetivo. Al aprobar guarda el día (o lo borra si se desmarca). */
export async function updateBlock(db: Db, id: string, patch: BlockPatch, today: ISODate) {
  const set: Partial<typeof s.studyBlocks.$inferInsert> = { updatedAt: new Date() };
  if (patch.name !== undefined) set.name = patch.name;
  if (patch.detail !== undefined) set.detail = patch.detail;
  if (patch.level !== undefined) set.level = patch.level;
  if (patch.targetDate !== undefined) set.targetDate = patch.targetDate;
  if (patch.status !== undefined) {
    set.status = patch.status;
    set.completedOn = patch.status === "aprobado" ? (patch.completedOn ?? today) : null;
  }
  const [row] = await db.update(s.studyBlocks).set(set).where(eq(s.studyBlocks.id, id)).returning();
  return row ? toBlock(row) : null;
}

export async function deleteBlock(db: Db, id: string) {
  const rows = await db.delete(s.studyBlocks).where(eq(s.studyBlocks.id, id)).returning({ id: s.studyBlocks.id });
  return rows.length > 0;
}

export async function setBlockTargets(db: Db, targets: { id: string; targetDate: ISODate }[]) {
  for (const t of targets) await db.update(s.studyBlocks).set({ targetDate: t.targetDate, updatedAt: new Date() }).where(eq(s.studyBlocks.id, t.id));
}

// ─── Fechas ─────────────────────────────────────────────────────────────────
/** Fechas desde `from` (por defecto, todas). */
export async function listEvents(db: Db, opts: { from?: ISODate } = {}): Promise<StudyEvent[]> {
  const rows = await db
    .select()
    .from(s.studyEvents)
    .where(opts.from ? or(gte(s.studyEvents.date, opts.from), gte(s.studyEvents.endDate, opts.from)) : undefined)
    .orderBy(asc(s.studyEvents.date), asc(s.studyEvents.time));
  return rows.map(toEvent);
}

export async function createEvent(db: Db, input: EventInput) {
  const [row] = await db
    .insert(s.studyEvents)
    .values({
      courseId: input.courseId ?? null,
      kind: input.kind,
      title: input.title,
      date: input.date,
      endDate: input.endDate ?? null,
      time: input.time ?? null,
      place: input.place ?? null,
      link: input.link ?? null,
      notes: input.notes ?? null,
      attending: input.attending,
    })
    .returning();
  return toEvent(row);
}

export async function updateEvent(db: Db, id: string, patch: EventPatch) {
  const [row] = await db
    .update(s.studyEvents)
    .set({ ...patch, updatedAt: new Date() })
    .where(eq(s.studyEvents.id, id))
    .returning();
  return row ? toEvent(row) : null;
}

export async function deleteEvent(db: Db, id: string) {
  const rows = await db.delete(s.studyEvents).where(eq(s.studyEvents.id, id)).returning({ id: s.studyEvents.id });
  return rows.length > 0;
}

export interface ExternalEvent {
  uid: string;
  title: string;
  kind: StudyEvent["kind"];
  date: ISODate;
  endDate: ISODate | null;
  time: string | null;
  link: string | null;
  notes: string | null;
  externalCourse: string | null;
  courseId: string | null;
}

/**
 * Guarda fechas de un calendario externo (Moodle o un archivo .ics): crea las nuevas y actualiza
 * título/fecha de las que ya estaban (sin tocar el curso, el tipo ni el resultado que hayas cambiado a mano).
 * Con `removeMissing` (Moodle), borra las futuras que ya no están en el calendario; las pasadas se conservan.
 */
export async function upsertExternalEvents(
  db: Db,
  source: Extract<EventSource, "moodle" | "ics">,
  events: ExternalEvent[],
  today: ISODate,
  opts: { removeMissing?: boolean } = {},
): Promise<{ created: number; updated: number; removed: number }> {
  const existing = await db.select().from(s.studyEvents).where(and(eq(s.studyEvents.source, source), isNotNull(s.studyEvents.externalUid)));
  const byUid = new Map(existing.map((e) => [e.externalUid!, e]));
  let created = 0;
  let updated = 0;
  for (const e of events) {
    const prev = byUid.get(e.uid);
    if (!prev) {
      await db.insert(s.studyEvents).values({
        courseId: e.courseId,
        kind: e.kind,
        title: e.title,
        date: e.date,
        endDate: e.endDate,
        time: e.time,
        link: e.link,
        notes: e.notes,
        source,
        externalUid: e.uid,
        externalCourse: e.externalCourse,
      });
      created++;
    } else if (prev.title !== e.title || prev.date !== e.date || prev.endDate !== e.endDate || prev.time !== e.time || prev.link !== e.link) {
      await db
        .update(s.studyEvents)
        .set({ title: e.title, date: e.date, endDate: e.endDate, time: e.time, link: e.link, notes: e.notes, externalCourse: e.externalCourse, courseId: prev.courseId ?? e.courseId, updatedAt: new Date() })
        .where(eq(s.studyEvents.id, prev.id));
      updated++;
    }
  }
  if (!opts.removeMissing) return { created, updated, removed: 0 };
  const seen = new Set(events.map((e) => e.uid));
  const gone = existing.filter((e) => !seen.has(e.externalUid!) && e.date >= today).map((e) => e.id);
  if (gone.length) await db.delete(s.studyEvents).where(inArray(s.studyEvents.id, gone));
  return { created, updated, removed: gone.length };
}

// ─── Tiempo de estudio ──────────────────────────────────────────────────────
export async function listSessions(db: Db, from: ISODate): Promise<StudySession[]> {
  const rows = await db.select().from(s.studySessions).where(gte(s.studySessions.date, from)).orderBy(desc(s.studySessions.date), desc(s.studySessions.createdAt));
  return rows.map((r) => ({ id: r.id, courseId: r.courseId, date: r.date, minutes: r.minutes, source: r.source as StudySession["source"], note: r.note }));
}

export async function createSession(db: Db, input: SessionInput) {
  const [row] = await db
    .insert(s.studySessions)
    .values({ courseId: input.courseId ?? null, date: input.date, minutes: input.minutes, source: input.source, note: input.note ?? null })
    .returning();
  return row;
}

export async function deleteSession(db: Db, id: string) {
  const rows = await db.delete(s.studySessions).where(eq(s.studySessions.id, id)).returning({ id: s.studySessions.id });
  return rows.length > 0;
}

// ─── Planilla de errores ────────────────────────────────────────────────────
export async function listMistakes(db: Db): Promise<StudyMistake[]> {
  const rows = await db.select().from(s.studyMistakes).orderBy(asc(s.studyMistakes.fixed), desc(s.studyMistakes.date), desc(s.studyMistakes.createdAt));
  return rows.map((r) => ({ id: r.id, courseId: r.courseId, blockId: r.blockId, date: r.date, description: r.description, fixed: r.fixed }));
}

export async function createMistake(db: Db, input: MistakeInput) {
  const [row] = await db
    .insert(s.studyMistakes)
    .values({ courseId: input.courseId ?? null, blockId: input.blockId ?? null, date: input.date, description: input.description })
    .returning();
  return row;
}

export async function updateMistake(db: Db, id: string, patch: MistakePatch) {
  const [row] = await db
    .update(s.studyMistakes)
    .set({ ...patch, updatedAt: new Date() })
    .where(eq(s.studyMistakes.id, id))
    .returning();
  return row ?? null;
}

export async function deleteMistake(db: Db, id: string) {
  const rows = await db.delete(s.studyMistakes).where(eq(s.studyMistakes.id, id)).returning({ id: s.studyMistakes.id });
  return rows.length > 0;
}

// ─── Anotador ───────────────────────────────────────────────────────────────
type NoteRow = typeof s.studyNotes.$inferSelect;
const toNote = (n: NoteRow): StudyNote => ({
  id: n.id,
  courseId: n.courseId,
  blockId: n.blockId,
  kind: n.kind as StudyNote["kind"],
  title: n.title,
  body: n.body,
  pinned: n.pinned,
  resolved: n.resolved,
  updatedAt: n.updatedAt.toISOString(),
});

/** Fijadas primero, después las últimas editadas. */
export async function listNotes(db: Db): Promise<StudyNote[]> {
  const rows = await db.select().from(s.studyNotes).orderBy(desc(s.studyNotes.pinned), desc(s.studyNotes.updatedAt));
  return rows.map(toNote);
}

export async function createNote(db: Db, input: NoteInput) {
  const [row] = await db
    .insert(s.studyNotes)
    .values({ courseId: input.courseId ?? null, blockId: input.blockId ?? null, kind: input.kind, title: input.title, body: input.body, pinned: input.pinned })
    .returning();
  return toNote(row);
}

export async function updateNote(db: Db, id: string, patch: NotePatch) {
  const set: Partial<typeof s.studyNotes.$inferInsert> = { ...patch, updatedAt: new Date() };
  // Si cambia la materia y no viene el tema, el tema viejo ya no corresponde.
  if (patch.courseId !== undefined && patch.blockId === undefined) set.blockId = null;
  const [row] = await db.update(s.studyNotes).set(set).where(eq(s.studyNotes.id, id)).returning();
  return row ? toNote(row) : null;
}

export async function deleteNote(db: Db, id: string) {
  const rows = await db.delete(s.studyNotes).where(eq(s.studyNotes.id, id)).returning({ id: s.studyNotes.id });
  return rows.length > 0;
}

// ─── Tareas ─────────────────────────────────────────────────────────────────
type TaskRow = typeof s.studyTasks.$inferSelect;
const toTask = (t: TaskRow): StudyTask => ({
  id: t.id,
  courseId: t.courseId,
  blockId: t.blockId,
  title: t.title,
  dueDate: t.dueDate,
  plannedDate: t.plannedDate,
  important: t.important,
  done: t.done,
  doneOn: t.doneOn,
});

/** Las pendientes, más las hechas desde `doneFrom` (para no arrastrar todo el historial). */
export async function listTasks(db: Db, doneFrom: ISODate): Promise<StudyTask[]> {
  const rows = await db
    .select()
    .from(s.studyTasks)
    .where(or(eq(s.studyTasks.done, false), gte(s.studyTasks.doneOn, doneFrom)))
    .orderBy(asc(s.studyTasks.done), asc(s.studyTasks.createdAt));
  return rows.map(toTask);
}

export async function createTask(db: Db, input: TaskInput) {
  const [row] = await db
    .insert(s.studyTasks)
    .values({
      courseId: input.courseId ?? null,
      blockId: input.blockId ?? null,
      title: input.title,
      dueDate: input.dueDate ?? null,
      plannedDate: input.plannedDate ?? null,
      important: input.important,
    })
    .returning();
  return toTask(row);
}

/** Al marcarla hecha guarda el día (o lo borra si se desmarca). */
export async function updateTask(db: Db, id: string, patch: TaskPatch, today: ISODate) {
  const set: Partial<typeof s.studyTasks.$inferInsert> = { ...patch, updatedAt: new Date() };
  if (patch.done !== undefined) set.doneOn = patch.done ? today : null;
  if (patch.courseId !== undefined && patch.blockId === undefined) set.blockId = null;
  const [row] = await db.update(s.studyTasks).set(set).where(eq(s.studyTasks.id, id)).returning();
  return row ? toTask(row) : null;
}

export async function deleteTask(db: Db, id: string) {
  const rows = await db.delete(s.studyTasks).where(eq(s.studyTasks.id, id)).returning({ id: s.studyTasks.id });
  return rows.length > 0;
}

/**
 * Pasa a tareas los temas sin aprobar cuya fecha objetivo cae hasta `until` (incluye los atrasados).
 * La tarea queda planificada para la fecha objetivo; las atrasadas quedan sin día (con la fecha
 * objetivo como límite) para repartirlas en el plan de la semana, en vez de amontonarse hoy.
 * No duplica: salta los temas que ya tienen una tarea pendiente.
 */
export async function createTasksFromBlocks(db: Db, until: ISODate, today: ISODate): Promise<{ created: number }> {
  const blocks = await db
    .select({ id: s.studyBlocks.id, courseId: s.studyBlocks.courseId, name: s.studyBlocks.name, targetDate: s.studyBlocks.targetDate })
    .from(s.studyBlocks)
    .innerJoin(s.studyCourses, eq(s.studyCourses.id, s.studyBlocks.courseId))
    .where(
      and(
        sql`${s.studyBlocks.status} <> 'aprobado'`,
        isNotNull(s.studyBlocks.targetDate),
        lte(s.studyBlocks.targetDate, until),
        eq(s.studyCourses.archived, false),
        sql`${s.studyCourses.status} = 'cursando'`,
      ),
    )
    .orderBy(asc(s.studyBlocks.targetDate), asc(s.studyBlocks.position));
  if (!blocks.length) return { created: 0 };
  const existing = await db
    .select({ blockId: s.studyTasks.blockId })
    .from(s.studyTasks)
    .where(and(eq(s.studyTasks.done, false), inArray(s.studyTasks.blockId, blocks.map((b) => b.id))));
  const has = new Set(existing.map((e) => e.blockId));
  const todo = blocks.filter((b) => !has.has(b.id));
  if (!todo.length) return { created: 0 };
  await db.insert(s.studyTasks).values(
    todo.map((b) => ({
      courseId: b.courseId,
      blockId: b.id,
      title: `Estudiar ${b.name}`,
      dueDate: b.targetDate,
      plannedDate: b.targetDate! < today ? null : b.targetDate,
    })),
  );
  return { created: todo.length };
}

/** Gastos cargados con la categoría "Facultad", desde `from`. */
export async function facultySpend(db: Db, from: ISODate): Promise<{ date: ISODate; amountCents: number; description: string | null }[]> {
  return db
    .select({ date: s.transactions.date, amountCents: s.transactions.amountCents, description: s.transactions.description })
    .from(s.transactions)
    .where(and(eq(s.transactions.isIncome, false), eq(s.transactions.category, "Facultad"), gte(s.transactions.date, from)))
    .orderBy(desc(s.transactions.date));
}

/** Todo lo que muestra la página Estudio. */
// ─── Carrera: materias del plan y horarios ──────────────────────────────────
export interface SubjectRecord {
  code: string;
  status: SubjectStatus;
  term: string | null;
  grade: number | null;
  notes: string | null;
}

export async function listSubjects(db: Db): Promise<SubjectRecord[]> {
  const rows = await db.select().from(s.studySubjects);
  return rows.map((r) => ({ code: r.code, status: r.status as SubjectStatus, term: r.term, grade: r.grade, notes: r.notes }));
}

/** Guarda el estado de una materia (crea el registro la primera vez). */
export async function saveSubject(db: Db, code: string, patch: SubjectPatch) {
  const values = {
    ...(patch.status !== undefined && { status: patch.status }),
    ...(patch.term !== undefined && { term: patch.term }),
    ...(patch.grade !== undefined && { grade: patch.grade }),
    ...(patch.notes !== undefined && { notes: patch.notes }),
  };
  const [row] = await db
    .insert(s.studySubjects)
    .values({ code, ...values })
    .onConflictDoUpdate({ target: s.studySubjects.code, set: { ...values, updatedAt: new Date() } })
    .returning();
  return row;
}

type ClassRow = typeof s.studyClasses.$inferSelect;
const toClass = (r: ClassRow): StudyClass => ({
  id: r.id,
  subjectCode: r.subjectCode,
  title: r.title,
  kind: r.kind as StudyClass["kind"],
  weekday: r.weekday,
  startTime: r.startTime,
  endTime: r.endTime,
  place: r.place,
  startsOn: r.startsOn,
  endsOn: r.endsOn,
  notes: r.notes,
});

/** Clases semanales que siguen vigentes desde `from` (o todas). */
export async function listClasses(db: Db, from?: ISODate): Promise<StudyClass[]> {
  const rows = await db
    .select()
    .from(s.studyClasses)
    .where(from ? or(isNull(s.studyClasses.endsOn), gte(s.studyClasses.endsOn, from)) : undefined)
    .orderBy(asc(s.studyClasses.weekday), asc(s.studyClasses.startTime));
  return rows.map(toClass);
}

export async function createClass(db: Db, input: ClassInput) {
  const [row] = await db
    .insert(s.studyClasses)
    .values({
      subjectCode: input.subjectCode ?? null,
      title: input.title,
      kind: input.kind,
      weekday: input.weekday,
      startTime: input.startTime,
      endTime: input.endTime,
      place: input.place ?? null,
      startsOn: input.startsOn ?? null,
      endsOn: input.endsOn ?? null,
      notes: input.notes ?? null,
    })
    .returning();
  return toClass(row);
}

export async function updateClass(db: Db, id: string, patch: ClassPatch) {
  const [row] = await db
    .update(s.studyClasses)
    .set({ ...patch, updatedAt: new Date() })
    .where(eq(s.studyClasses.id, id))
    .returning();
  return row ? toClass(row) : null;
}

export async function deleteClass(db: Db, id: string) {
  const rows = await db.delete(s.studyClasses).where(eq(s.studyClasses.id, id)).returning({ id: s.studyClasses.id });
  return rows.length > 0;
}

export async function loadStudy(db: Db, today: ISODate) {
  const [courses, events, sessions, mistakes, spend, notes, tasks, classes] = await Promise.all([
    listCourses(db),
    listEvents(db, { from: addDays(today, -60) }),
    listSessions(db, addDays(today, -60)),
    listMistakes(db),
    facultySpend(db, `${today.slice(0, 4)}-01-01`),
    listNotes(db),
    listTasks(db, addDays(today, -14)),
    listClasses(db, addDays(today, -7)),
  ]);
  return { courses, events, sessions, mistakes, spend, notes, tasks, classes };
}
export type StudyData = Awaited<ReturnType<typeof loadStudy>>;

// ─── Datos del aula virtual ─────────────────────────────────────────────────
/**
 * Aplica lo que había en Moodle (ver `moodle-snapshot.ts`) sobre los cursos cargados: si falta
 * algún curso carga la plantilla, sube el estado de los temas (nunca lo baja), agrega los temas
 * nuevos, las consultas del grupo y una nota con los links. Se puede tocar dos veces sin duplicar.
 */
export async function applyMoodleSnapshot(db: Db, snap: MoodleSnapshot, template: StudyTemplate) {
  const out = { coursesCreated: 0, blocksUpdated: 0, blocksAdded: 0, eventsAdded: 0, notesAdded: 0 };
  const rank: Record<string, number> = { pendiente: 0, en_curso: 1, aprobado: 2 };
  for (const c of snap.courses) {
    const t = template.courses.find((x) => x.name === c.name);
    let course = await findCourseByName(db, c.name, c.moodleName);
    if (!course) {
      if (!t) continue;
      const r = await createCourseFromTemplate(db, t);
      out.coursesCreated++;
      [course] = await db.select().from(s.studyCourses).where(eq(s.studyCourses.id, r.id));
    }
    await db.update(s.studyCourses).set({ moodleName: c.moodleName, notes: c.notes, updatedAt: new Date() }).where(eq(s.studyCourses.id, course.id));

    const blocks = await db.select().from(s.studyBlocks).where(eq(s.studyBlocks.courseId, course.id));
    let position = Math.max(0, ...blocks.map((b) => b.position));
    for (const b of c.blocks) {
      const cur = blocks.find((x) => x.name === b.name) ?? blocks.find((x) => blockKey(x.name) === blockKey(b.name));
      if (!cur) {
        await db.insert(s.studyBlocks).values({
          courseId: course.id,
          position: ++position,
          name: b.name,
          groupName: b.group ?? null,
          detail: b.detail ?? null,
          status: b.status ?? "pendiente",
          completedOn: b.status === "aprobado" ? (b.completedOn ?? snap.takenOn) : null,
          level: b.minLevel ?? 0,
          targetDate: b.target ?? null,
        });
        out.blocksAdded++;
        continue;
      }
      const set: Partial<typeof s.studyBlocks.$inferInsert> = {};
      if (b.detail && b.detail !== cur.detail) set.detail = b.detail;
      if (b.status && rank[b.status] > (rank[cur.status] ?? 0)) {
        set.status = b.status;
        if (b.status === "aprobado") set.completedOn = b.completedOn ?? snap.takenOn;
      }
      if (b.minLevel != null && cur.level < b.minLevel) set.level = b.minLevel;
      if (Object.keys(set).length) {
        await db.update(s.studyBlocks).set({ ...set, updatedAt: new Date() }).where(eq(s.studyBlocks.id, cur.id));
        out.blocksUpdated++;
      }
    }

    if (c.events.length) {
      const added = await db
        .insert(s.studyEvents)
        .values(
          c.events.map((e) => ({
            courseId: course.id,
            kind: e.kind,
            title: e.title,
            date: e.date,
            time: e.time ?? null,
            place: e.place ?? null,
            link: e.link ?? null,
            notes: e.notes ?? null,
            source: "plantilla",
            externalUid: `${e.uid}:${course.id}`,
          })),
        )
        .onConflictDoNothing()
        .returning({ id: s.studyEvents.id });
      out.eventsAdded += added.length;
    }
    await db
      .update(s.studyEvents)
      .set({ notes: c.examNotes, updatedAt: new Date() })
      .where(eq(s.studyEvents.externalUid, `${c.examUid}:${course.id}`));

    const [hasNote] = await db
      .select({ id: s.studyNotes.id })
      .from(s.studyNotes)
      .where(and(eq(s.studyNotes.courseId, course.id), eq(s.studyNotes.title, c.note.title)));
    if (!hasNote) {
      await db.insert(s.studyNotes).values({ courseId: course.id, kind: "resumen", title: c.note.title, body: c.note.html, pinned: true });
      out.notesAdded++;
    }

    if (c.summaries) {
      const all = await db.select({ id: s.studyBlocks.id, name: s.studyBlocks.name }).from(s.studyBlocks).where(eq(s.studyBlocks.courseId, course.id));
      const titles = new Set(
        (await db.select({ title: s.studyNotes.title }).from(s.studyNotes).where(eq(s.studyNotes.courseId, course.id))).map((n) => n.title),
      );
      for (const [name, html] of Object.entries(c.summaries)) {
        const block = all.find((b) => b.name === name) ?? all.find((b) => blockKey(b.name) === blockKey(name));
        const title = `${SUMMARY_PREFIX}${name}`;
        if (!block || titles.has(title)) continue;
        await db.insert(s.studyNotes).values({ courseId: course.id, blockId: block.id, kind: "resumen", title, body: html });
        out.notesAdded++;
      }
    }
  }
  return out;
}

// ─── Repetidos ──────────────────────────────────────────────────────────────
async function studyRows(db: Db): Promise<StudyRows> {
  const [courses, blocks, events, notes, tasks, mistakes, sessions] = await Promise.all([
    db.select().from(s.studyCourses),
    db.select().from(s.studyBlocks),
    db.select().from(s.studyEvents),
    db.select().from(s.studyNotes),
    db.select().from(s.studyTasks),
    db.select().from(s.studyMistakes),
    db.select({ id: s.studySessions.id, courseId: s.studySessions.courseId }).from(s.studySessions),
  ]);
  return { courses, blocks, events, notes, tasks, mistakes, sessions };
}

/** Cuántas cosas repetidas hay en Estudio (para ofrecer "Limpiar repetidos"). */
export async function findStudyDuplicates(db: Db) {
  return planStudyDedupe(await studyRows(db)).summary;
}

/**
 * Junta lo repetido de Estudio sin perder lo marcado: primero repunta todo al curso y tema que
 * quedan, después borra lo que sobra. Devuelve cuánto juntó de cada cosa.
 */
export async function dedupeStudy(db: Db) {
  const plan = planStudyDedupe(await studyRows(db));
  const updatedAt = new Date();
  // Primero se repunta todo al curso y tema que quedan (los temas pueden mudarse de curso)…
  for (const u of plan.courses.update) await db.update(s.studyCourses).set({ ...u.set, updatedAt }).where(eq(s.studyCourses.id, u.id));
  for (const u of plan.blocks.update) await db.update(s.studyBlocks).set({ ...u.set, updatedAt }).where(eq(s.studyBlocks.id, u.id));
  for (const u of plan.events.update) await db.update(s.studyEvents).set({ ...u.set, updatedAt }).where(eq(s.studyEvents.id, u.id));
  for (const u of plan.notes.update) await db.update(s.studyNotes).set({ ...u.set, updatedAt }).where(eq(s.studyNotes.id, u.id));
  for (const u of plan.tasks.update) await db.update(s.studyTasks).set({ ...u.set, updatedAt }).where(eq(s.studyTasks.id, u.id));
  for (const u of plan.mistakes.update) await db.update(s.studyMistakes).set({ ...u.set, updatedAt }).where(eq(s.studyMistakes.id, u.id));
  for (const u of plan.sessions.update) await db.update(s.studySessions).set(u.set).where(eq(s.studySessions.id, u.id));
  // …y después se borra lo que sobra.
  if (plan.events.drop.length) await db.delete(s.studyEvents).where(inArray(s.studyEvents.id, plan.events.drop));
  if (plan.notes.drop.length) await db.delete(s.studyNotes).where(inArray(s.studyNotes.id, plan.notes.drop));
  if (plan.tasks.drop.length) await db.delete(s.studyTasks).where(inArray(s.studyTasks.id, plan.tasks.drop));
  if (plan.mistakes.drop.length) await db.delete(s.studyMistakes).where(inArray(s.studyMistakes.id, plan.mistakes.drop));
  if (plan.blocks.drop.length) await db.delete(s.studyBlocks).where(inArray(s.studyBlocks.id, plan.blocks.drop));
  if (plan.courses.drop.length) await db.delete(s.studyCourses).where(inArray(s.studyCourses.id, plan.courses.drop));
  return plan.summary;
}
