import { describe, expect, it } from "vitest";
import { buildWeek, groupTasks, matchesNote, noteTitle, unplannedTasks } from "./organizer";
import type { StudyEvent, StudyTask } from "./types";

const T = "2026-11-30"; // lunes
const task = (id: string, o: Partial<StudyTask> = {}): StudyTask => ({ id, courseId: null, blockId: null, title: id, dueDate: null, plannedDate: null, important: false, done: false, doneOn: null, ...o });

describe("organizador de estudio", () => {
  it("agrupa por día planificado o, si no, por fecha límite", () => {
    const g = groupTasks(
      [
        task("atrasada", { plannedDate: "2026-11-28" }),
        task("hoy-limite", { dueDate: T }),
        task("hoy", { plannedDate: T, dueDate: "2026-12-10" }),
        task("semana", { plannedDate: "2026-12-07" }),
        task("despues", { dueDate: "2026-12-20" }),
        task("sin"),
        task("hecha", { plannedDate: "2026-11-28", done: true, doneOn: "2026-11-28" }),
      ],
      T,
    );
    expect(g.overdue.map((t) => t.id)).toEqual(["atrasada"]);
    expect(g.today.map((t) => t.id).sort()).toEqual(["hoy", "hoy-limite"]);
    expect(g.week.map((t) => t.id)).toEqual(["semana"]);
    expect(g.later.map((t) => t.id)).toEqual(["despues"]);
    expect(g.undated.map((t) => t.id)).toEqual(["sin"]);
    expect(g.done.map((t) => t.id)).toEqual(["hecha"]);
  });

  it("arma la semana con fechas de varios días, metas y tareas", () => {
    const ev = { id: "e", courseId: null, kind: "consulta", title: "Tutorías", date: "2026-11-30", endDate: "2026-12-11", time: null, place: null, link: null, notes: null, result: null, source: "plantilla", externalCourse: null } as StudyEvent;
    const block = { id: "b", courseId: "c", position: 1, name: "1.3", groupName: null, detail: null, level: 0, status: "pendiente", targetDate: "2026-12-02", completedOn: null } as const;
    const week = buildWeek(T, {
      events: [ev],
      courses: [{ id: "c", name: "Matemática", blocks: [block, { ...block, id: "b2", status: "aprobado" }] }],
      tasks: [task("a", { plannedDate: "2026-12-01" }), task("b", { dueDate: "2026-12-01", plannedDate: "2026-12-03" })],
      sessions: [{ date: T, minutes: 25 }, { date: T, minutes: 50 }],
    });
    expect(week).toHaveLength(7);
    expect(week.every((d) => d.events.length === 1)).toBe(true);
    expect(week[0].minutes).toBe(75);
    expect(week[1].tasks.map((t) => t.id)).toEqual(["a"]);
    expect(week[3].tasks.map((t) => t.id)).toEqual(["b"]);
    expect(week[2].targets.map((b) => [b.id, b.courseName])).toEqual([["b", "Matemática"]]);
  });

  it("sin día: las que no tienen día ni vencen esta semana", () => {
    const list = unplannedTasks([task("x"), task("vence-esta", { dueDate: "2026-12-03" }), task("vence-luego", { dueDate: "2026-12-15", important: true }), task("plan", { plannedDate: T })], T);
    expect(list.map((t) => t.id)).toEqual(["vence-luego", "x"]);
  });

  it("busca sin tildes y arma el título", () => {
    expect(matchesNote({ title: "Ecuación", body: "" }, "ecuacion")).toBe(true);
    expect(matchesNote({ title: "", body: "Fórmula" }, "integral")).toBe(false);
    expect(noteTitle({ title: " ", body: "\n  Primera línea\nsegunda" })).toBe("Primera línea");
    expect(noteTitle({ title: "", body: "" })).toBe("Sin título");
  });
});

describe("texto con formato del anotador", () => {
  it("convierte las notas viejas en texto plano a párrafos", async () => {
    const { toEditorHtml, isHtml } = await import("./rich-text");
    expect(toEditorHtml("a < b\n\nfin")).toBe("<p>a &lt; b</p><p></p><p>fin</p>");
    expect(isHtml("<h1>Hola</h1>")).toBe(true);
    expect(isHtml("1 < 2")).toBe(false);
  });

  it("saca el texto del HTML para buscar y titular", async () => {
    const { htmlToText } = await import("./rich-text");
    const html = '<h1>Potencias</h1><ul><li><p><strong>a</strong><sup>n</sup> &amp; más</p></li></ul>';
    expect(htmlToText(html)).toBe("Potencias\nan & más");
    expect(noteTitle({ title: "", body: html })).toBe("Potencias");
    expect(matchesNote({ title: "", body: "<p><mark>Ecuación</mark></p>" }, "ecuacion")).toBe(true);
    expect(matchesNote({ title: "", body: "<p>strong</p>" }, "mark")).toBe(false);
  });
});
