import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { sql } from "drizzle-orm";
import * as schema from "@/lib/db/schema";
import type { Db } from "./db-type";
import * as study from "./study";
import { saveSettings, getSettings, createTransaction } from "./repository";
import { STUDY_TEMPLATES } from "@/lib/study/templates";
import { eventInput } from "@/lib/study/schemas";
import { importIcs, syncMoodleCalendar } from "@/lib/study/moodle-sync";
import { createBackup, restoreBackup, parseBackup } from "@/lib/backup";

async function freshDb(): Promise<Db> {
  const client = new PGlite();
  const dir = path.resolve(import.meta.dirname, "../../../drizzle");
  for (const file of readdirSync(dir).filter((f) => f.endsWith(".sql")).sort()) {
    for (const stmt of readFileSync(path.join(dir, file), "utf8").split("--> statement-breakpoint")) {
      if (stmt.trim()) await client.exec(stmt);
    }
  }
  return drizzle(client, { schema }) as unknown as Db;
}

const TODAY = "2026-11-26";

const ics = (events: string[]) => ["BEGIN:VCALENDAR", "VERSION:2.0", ...events, "END:VCALENDAR"].join("\r\n");
const vevent = (uid: string, summary: string, start: string, cat = "ATI Matemática 2026") =>
  ["BEGIN:VEVENT", `UID:${uid}`, `SUMMARY:${summary}`, `DTSTART:${start}`, `CATEGORIES:${cat}`, "END:VEVENT"].join("\r\n");

describe("estudio (PGlite)", () => {
  let db: Db;
  beforeAll(async () => {
    db = await freshDb();
  }, 30_000);

  it("carga la plantilla de los ATI una sola vez", async () => {
    const t = STUDY_TEMPLATES[0];
    expect(await study.loadTemplate(db, t)).toEqual({ created: 2, skipped: 0 });
    expect(await study.loadTemplate(db, t)).toEqual({ created: 0, skipped: 2 });
    const courses = await study.listCourses(db);
    expect(courses.map((c) => [c.name, c.blocks.length])).toEqual([
      ["Matemática", 20],
      ["Análisis y Comprensión de Problemas", 15],
    ]);
    expect(courses[0].blocks[0]).toMatchObject({ name: "1.1 Conjuntos numéricos", groupName: "Bloque 1 · Aritmética", targetDate: "2026-10-11", level: 0 });
    const events = await study.listEvents(db);
    expect(events.filter((e) => e.kind === "examen").map((e) => e.courseId).sort()).toEqual(courses.map((c) => c.id).sort());
    expect(events.find((e) => e.title === "Tutorías virtuales ATI")).toMatchObject({ date: "2026-11-30", endDate: "2026-12-11", courseId: null });
    // Las fechas que empezaron antes pero siguen vigentes entran en la lista "desde".
    expect((await study.listEvents(db, { from: "2026-12-01" })).some((e) => e.title === "Tutorías virtuales ATI")).toBe(true);
  });

  it("aprobar guarda el día; desmarcar lo borra; el nivel se guarda aparte", async () => {
    const [mat] = await study.listCourses(db);
    const b = mat.blocks[0];
    expect(await study.updateBlock(db, b.id, { status: "aprobado", level: 3 }, TODAY)).toMatchObject({ status: "aprobado", completedOn: TODAY, level: 3 });
    expect(await study.updateBlock(db, b.id, { status: "en_curso" }, TODAY)).toMatchObject({ status: "en_curso", completedOn: null, level: 3 });
    const added = await study.createBlock(db, { courseId: mat.id, name: "Simulacro" });
    expect(added.position).toBe(21);
  });

  it("repartir fechas pisa las de los temas que faltan", async () => {
    const [, acp] = await study.listCourses(db);
    await study.setBlockTargets(db, [{ id: acp.blocks[0].id, targetDate: "2026-12-01" }]);
    expect((await study.listBlocks(db, acp.id))[0].targetDate).toBe("2026-12-01");
  });

  it("asistencia: lo importado arranca sin tildar, lo cargado a mano sí, y el tilde sobrevive a la sincronización", async () => {
    const plantilla = (await study.listEvents(db)).filter((e) => e.source === "plantilla");
    expect(plantilla.length).toBeGreaterThan(0);
    expect(plantilla.every((e) => e.attending === false)).toBe(true);

    const manual = await study.createEvent(db, eventInput.parse({ kind: "consulta", title: "Consulta con Ftulis", date: "2026-12-04", time: "18:00" }));
    expect(manual.attending).toBe(true);
    expect((await study.updateEvent(db, manual.id, { attending: false }))?.attending).toBe(false);

    const text = ics([vevent("att-1", "Consulta virtual ACP", "20261204T210000Z")]);
    await importIcs(db, text, TODAY);
    const imported = (await study.listEvents(db)).find((e) => e.title === "Consulta virtual ACP")!;
    expect(imported.attending).toBe(false);
    await study.updateEvent(db, imported.id, { attending: true });
    await importIcs(db, ics([vevent("att-1", "Consulta virtual ACP (cambió)", "20261204T210000Z")]), TODAY);
    expect((await study.listEvents(db)).find((e) => e.id === imported.id)).toMatchObject({ title: "Consulta virtual ACP (cambió)", attending: true });
    await study.deleteEvent(db, imported.id);
    await study.deleteEvent(db, manual.id);
  });

  it("importa un .ics: asocia el curso, no duplica y no borra lo que falta", async () => {
    const [mat] = await study.listCourses(db);
    const text = ics([vevent("m1", "Autoevaluación Bloque 3 cierra", "20261203T025900Z"), vevent("m2", "Consulta virtual", "20261201T130000Z", "Otro curso")]);
    expect(await importIcs(db, text, TODAY)).toMatchObject({ ok: true, events: 2, created: 2, updated: 0 });
    expect(await importIcs(db, text, TODAY)).toMatchObject({ created: 0, updated: 0 });
    const evs = await study.listEvents(db);
    expect(evs.find((e) => e.title.startsWith("Autoevaluación"))).toMatchObject({ kind: "autoevaluacion", courseId: mat.id, date: "2026-12-02", time: "23:59", source: "ics" });
    expect(evs.find((e) => e.title === "Consulta virtual")).toMatchObject({ kind: "consulta", courseId: null });
    expect(await importIcs(db, "hola", TODAY)).toMatchObject({ ok: false });
  });

  it("sincroniza Moodle con el link: actualiza, borra las futuras que ya no están y guarda el estado", async () => {
    const url = "https://moodle-ati.uns.edu.ar/moodle/calendar/export_execute.php?userid=1&authtoken=t&preset_what=all&preset_time=recentupcoming";
    await saveSettings(db, { moodleIcalUrl: url });
    let feed = ics([vevent("x1", "Examen ATI Matemática", "20261217T110000Z"), vevent("x2", "Consulta", "20261205T130000Z")]);
    const fetcher = (async (u: string | URL | Request) => {
      expect(String(u)).toBe(url);
      return new Response(feed, { status: 200 });
    }) as typeof fetch;
    const now = new Date("2026-11-26T12:00:00Z");
    expect(await syncMoodleCalendar(db, { today: TODAY, fetcher, now })).toMatchObject({ ok: true, events: 2, created: 2 });

    // El examen cambió de hora y la consulta ya no está.
    feed = ics([vevent("x1", "Examen ATI Matemática", "20261217T120000Z")]);
    expect(await syncMoodleCalendar(db, { today: TODAY, fetcher, now })).toMatchObject({ ok: true, events: 1, created: 0, updated: 1, removed: 1 });
    const moodle = (await study.listEvents(db)).filter((e) => e.source === "moodle");
    expect(moodle).toHaveLength(1);
    expect(moodle[0]).toMatchObject({ time: "09:00", kind: "examen" });
    expect((await getSettings(db)).moodleSync).toMatchObject({ ok: true, events: 1 });

    // Página de login en vez de calendario: error claro, no borra nada.
    feed = "<html>login</html>";
    expect(await syncMoodleCalendar(db, { today: TODAY, fetcher, now })).toMatchObject({ ok: false, error: expect.stringContaining("no es un calendario") });
    expect((await study.listEvents(db)).filter((e) => e.source === "moodle")).toHaveLength(1);
  });

  it("tiempo, errores y gastos de facultad", async () => {
    const [mat] = await study.listCourses(db);
    await study.createSession(db, { courseId: mat.id, date: TODAY, minutes: 25, source: "pomodoro" });
    await study.createSession(db, { courseId: null, date: "2026-11-25", minutes: 60, source: "manual" });
    expect((await study.listSessions(db, "2026-11-20")).map((s) => s.minutes)).toEqual([25, 60]);

    const m = await study.createMistake(db, { courseId: mat.id, blockId: mat.blocks[1].id, date: TODAY, description: "Signo mal distribuido" });
    await study.updateMistake(db, m.id, { fixed: true });
    expect(await study.listMistakes(db)).toMatchObject([{ fixed: true, description: "Signo mal distribuido" }]);

    await createTransaction(db, { date: TODAY, amountCents: 1_500_00, isIncome: false, paymentMethod: "contado", installmentsCount: 1, category: "Facultad", description: "Fotocopias", owedCents: 0 });
    await createTransaction(db, { date: TODAY, amountCents: 9_000_00, isIncome: false, paymentMethod: "contado", installmentsCount: 1, category: "Comida", owedCents: 0 });
    expect(await study.facultySpend(db, "2026-01-01")).toEqual([{ date: TODAY, amountCents: 1_500_00, description: "Fotocopias" }]);
  });

  it("anotador y tareas: crear, editar, marcar hecha y pasar temas a tareas sin duplicar", async () => {
    const [mat] = await study.listCourses(db);
    const n = await study.createNote(db, { courseId: mat.id, blockId: mat.blocks[1].id, kind: "duda", title: "¿Signo en la desigualdad?", body: "", pinned: false });
    await study.createNote(db, { kind: "apunte", title: "", body: "General", pinned: true });
    // Cambiar la materia borra el tema viejo.
    expect(await study.updateNote(db, n.id, { body: "Preguntar en la tutoría", resolved: true, courseId: null })).toMatchObject({ body: "Preguntar en la tutoría", resolved: true, courseId: null, blockId: null });
    expect((await study.listNotes(db)).map((x) => x.pinned)).toEqual([true, false]);

    const t = await study.createTask(db, { title: "Test 11", courseId: mat.id, plannedDate: TODAY, important: true });
    expect(await study.updateTask(db, t.id, { done: true }, TODAY)).toMatchObject({ done: true, doneOn: TODAY });
    expect(await study.updateTask(db, t.id, { done: false }, TODAY)).toMatchObject({ done: false, doneOn: null });
    await study.updateTask(db, t.id, { done: true }, "2026-10-01");
    // Las hechas hace mucho no se listan.
    expect((await study.listTasks(db, "2026-11-12")).some((x) => x.id === t.id)).toBe(false);

    const first = await study.createTasksFromBlocks(db, "2026-12-03", TODAY);
    expect(first.created).toBeGreaterThan(0);
    expect(await study.createTasksFromBlocks(db, "2026-12-03", TODAY)).toEqual({ created: 0 });
    const fromBlocks = (await study.listTasks(db, TODAY)).filter((x) => x.blockId);
    expect(fromBlocks.length).toBe(first.created);
    // Las atrasadas quedan sin día (para repartir); las demás, en su fecha objetivo. Ninguna de un tema aprobado.
    expect(fromBlocks.every((x) => x.title.startsWith("Estudiar ") && (x.dueDate! < TODAY ? x.plannedDate === null : x.plannedDate === x.dueDate))).toBe(true);
    expect(fromBlocks.some((x) => x.plannedDate === null)).toBe(true);
    const approved = new Set((await study.listCourses(db)).flatMap((c) => c.blocks).filter((b) => b.status === "aprobado").map((b) => b.id));
    expect(fromBlocks.some((x) => approved.has(x.blockId!))).toBe(false);
  });

  it("el backup incluye el estudio y se restaura", async () => {
    const backup = await createBackup(db);
    expect(backup.tables.studyBlocks.length).toBe(36);
    expect(backup.tables.studyNotes.length).toBe(2);
    expect(backup.tables.studyTasks.length).toBeGreaterThan(1);
    const check = parseBackup(JSON.parse(JSON.stringify(backup)));
    expect(check.ok).toBe(true);
    if (!check.ok) return;
    await restoreBackup(db, check.backup);
    expect((await study.listCourses(db)).map((c) => c.blocks.length)).toEqual([21, 15]);
    expect((await study.listNotes(db)).length).toBe(2);
  });

  it("borrar un curso se lleva sus temas, errores y su examen de plantilla", async () => {
    const [mat] = await study.listCourses(db);
    expect(await study.deleteCourse(db, mat.id)).toBe(true);
    expect(await study.listBlocks(db, mat.id)).toEqual([]);
    expect(await study.listMistakes(db)).toEqual([]);
    const evs = await study.listEvents(db);
    expect(evs.some((e) => e.title === "Examen ATI Matemática" && e.source === "plantilla")).toBe(false);
    // Las de Moodle quedan, sin curso.
    expect(evs.find((e) => e.source === "moodle")?.courseId).toBeNull();
    // Notas y tareas no se pierden: quedan como generales.
    expect((await study.listNotes(db)).length).toBe(2);
    expect((await study.listTasks(db, TODAY)).filter((t) => t.courseId === mat.id)).toEqual([]);
  });
});

describe("datos del aula virtual", () => {
  it("aplica el estado de Moodle sin bajar lo marcado y sin duplicar", async () => {
    const { MOODLE_SNAPSHOT } = await import("@/lib/study/moodle-snapshot");
    const db = await freshDb();
    // Sin cursos: carga la plantilla y aplica.
    const first = await study.applyMoodleSnapshot(db, MOODLE_SNAPSHOT, STUDY_TEMPLATES[0]);
    expect(first).toMatchObject({ coursesCreated: 2, blocksAdded: 4, notesAdded: 2 + 11, eventsAdded: 13 });
    // Un resumen por tema visible (6 de Matemática y 5 de ACP), atado a su tema.
    const summaries = (await study.listNotes(db)).filter((n) => n.title.startsWith("Resumen · "));
    expect(summaries).toHaveLength(11);
    expect(summaries.every((n) => n.blockId && n.kind === "resumen" && !n.pinned)).toBe(true);
    const [mat, acp] = await study.listCourses(db);
    expect(acp.blocks.slice(0, 5).map((b) => [b.status, b.completedOn, b.level])).toEqual([
      ["aprobado", "2026-10-08", 3],
      ["aprobado", "2026-10-20", 3],
      ["aprobado", "2026-10-28", 3],
      ["aprobado", "2026-11-19", 3],
      ["en_curso", null, 0],
    ]);
    expect(mat.blocks.at(-1)).toMatchObject({ name: "Cuestionario 4 · Trigonometría", position: 24 });
    expect(mat.moodleName).toBe("MATEMÁTICA - PREPARACIÓN PARA ATI AUTOGESTIONADA");
    const exam = (await study.listEvents(db)).find((e) => e.kind === "examen" && e.courseId === acp.id);
    expect(exam?.notes).toContain("Confirmado");

    // Lo que marcaste a mano no baja: el bloque 5 aprobado sigue aprobado.
    await study.updateBlock(db, acp.blocks[4].id, { status: "aprobado", level: 4 }, "2026-11-30");
    expect(await study.applyMoodleSnapshot(db, MOODLE_SNAPSHOT, STUDY_TEMPLATES[0])).toEqual({ coursesCreated: 0, blocksUpdated: 0, blocksAdded: 0, eventsAdded: 0, notesAdded: 0 });
    expect((await study.listCourses(db))[1].blocks[4]).toMatchObject({ status: "aprobado", level: 4 });
    expect((await study.listNotes(db)).filter((n) => n.pinned)).toHaveLength(2);
  });
});

describe("repetidos", () => {
  it("junta cursos con el mismo nombre en mayúsculas, sus temas, fechas y notas sin perder lo marcado", async () => {
    const db = await freshDb();
    await study.loadTemplate(db, STUDY_TEMPLATES[0]);
    // Lo que había armado a mano antes de cargar la plantilla.
    const [mat] = await db.insert(schema.studyCourses).values({ name: "MATEMÁTICA", moodleName: "MATEMÁTICA" }).returning();
    const [acp] = await db.insert(schema.studyCourses).values({ name: "ANÁLISIS Y COMPRENSIÓN DE PROBLEMAS" }).returning();
    await db.insert(schema.studyBlocks).values([
      { courseId: mat.id, position: 1, name: "Bloque 1: Aritmética", status: "en_curso", level: 3 },
      { courseId: mat.id, position: 2, name: "Cierre de curso" },
      { courseId: acp.id, position: 1, name: "Bloque 1", status: "aprobado", level: 3, completedOn: "2026-11-30" },
      { courseId: acp.id, position: 5, name: "Bloque 5", status: "en_curso", targetDate: "2026-12-02" },
    ]);
    const [b1] = await db.select().from(schema.studyBlocks).where(eqName("Bloque 1"));
    await db.insert(schema.studyEvents).values({ courseId: acp.id, kind: "examen", title: "Examen ANÁLISIS", date: "2026-12-17" });
    await db.insert(schema.studyNotes).values([
      { courseId: acp.id, blockId: b1.id, title: "Dudas", body: "<p>¿Qué es un dato implícito?</p>" },
      { courseId: acp.id, blockId: b1.id, title: "Dudas", body: "<p>¿Qué es un dato implícito?</p>", pinned: true },
    ]);

    expect(await study.findStudyDuplicates(db)).toMatchObject({ courses: 2, blocks: 3, events: 1, notes: 1 });
    await study.dedupeStudy(db);
    expect((await study.findStudyDuplicates(db)).total).toBe(0);

    const courses = await study.listCourses(db);
    expect(courses.map((c) => c.name)).toEqual(["Matemática", "Análisis y Comprensión de Problemas"]);
    const [m, a] = courses;
    // "Bloque 1: Aritmética" pasa su estado y nivel a los temas 1.1 a 1.6; "Cierre de curso" se suma al final.
    expect(m.blocks.filter((b) => b.groupName === "Bloque 1 · Aritmética").every((b) => b.status === "en_curso" && b.level === 3)).toBe(true);
    expect(m.blocks.at(-1)).toMatchObject({ name: "Cierre de curso", position: m.blocks.length });
    expect(a.blocks).toHaveLength(15);
    expect(a.blocks[0]).toMatchObject({ name: "Bloque 1 · Organización del curso", status: "aprobado", level: 3, completedOn: "2026-11-30" });
    expect(a.blocks[4]).toMatchObject({ status: "en_curso", targetDate: "2026-12-02" });
    const exams = (await study.listEvents(db)).filter((e) => e.kind === "examen" && e.courseId === a.id);
    expect(exams).toHaveLength(1);
    const notes = await study.listNotes(db);
    expect(notes).toEqual([expect.objectContaining({ courseId: a.id, blockId: a.blocks[0].id, pinned: true })]);
  });

  it("cargar la plantilla o los datos del aula reconoce el curso aunque esté en mayúsculas", async () => {
    const db = await freshDb();
    await db.insert(schema.studyCourses).values({ name: "MATEMÁTICA" });
    const { MOODLE_SNAPSHOT } = await import("@/lib/study/moodle-snapshot");
    expect((await study.applyMoodleSnapshot(db, MOODLE_SNAPSHOT, STUDY_TEMPLATES[0])).coursesCreated).toBe(1);
    expect(await study.loadTemplate(db, STUDY_TEMPLATES[0])).toEqual({ created: 0, skipped: 2 });
    expect(await study.listCourses(db)).toHaveLength(2);
  });
});

const eqName = (name: string) => sql`${schema.studyBlocks.name} = ${name}`;
