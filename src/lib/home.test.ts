import { describe, expect, it } from "vitest";
import { alertKey, buildAgenda, consultaClashes, pruneDismissed, sortAlerts, studyAlerts, studyOverview, todayTitle, visibleAlerts, type HomeAlert } from "./home";
import type { StudyBlock, StudyCourse, StudyEvent, StudyTask } from "./study/types";

const TODAY = "2026-11-30"; // lunes

const ev = (p: Partial<StudyEvent> & Pick<StudyEvent, "id" | "kind" | "title" | "date">): StudyEvent => ({
  courseId: null,
  endDate: null,
  time: null,
  place: null,
  link: null,
  notes: null,
  result: null,
  attending: true,
  source: "manual",
  externalCourse: null,
  ...p,
});

const task = (p: Partial<StudyTask> & Pick<StudyTask, "id" | "title">): StudyTask => ({
  courseId: null,
  blockId: null,
  dueDate: null,
  plannedDate: null,
  important: false,
  done: false,
  doneOn: null,
  ...p,
});

const blocks = (courseId: string, n: number, approved: number): StudyBlock[] =>
  Array.from({ length: n }, (_, i) => ({
    id: `${courseId}-b${i}`,
    courseId,
    position: i + 1,
    name: `Tema ${i + 1}`,
    groupName: null,
    detail: null,
    level: i < approved ? 4 : 0,
    status: i < approved ? "aprobado" : "pendiente",
    targetDate: null,
    completedOn: null,
  }));

const course = (id: string, name: string, n: number, approved: number): StudyCourse => ({
  id,
  name,
  kind: "ati",
  status: "cursando",
  moodleName: null,
  reviewDays: 3,
  notes: null,
  blocks: blocks(id, n, approved),
});

const consultas = [
  ev({ id: "a1", kind: "consulta", title: "Consulta ACP · P6", date: "2026-12-01", time: "18:00", courseId: "acp" }),
  ev({ id: "a2", kind: "consulta", title: "Consulta ACP · P6", date: "2026-12-04", time: "18:00", courseId: "acp" }),
  ev({ id: "m1", kind: "consulta", title: "Consulta Matemática · M18", date: "2026-12-04", time: "18:00", courseId: "mat" }),
];

describe("agenda de los próximos días", () => {
  it("mezcla vencimientos, cobro y estudio por día, y lo vencido va a hoy", () => {
    const days = buildAgenda({
      today: TODAY,
      due: [
        { id: "p", label: "Personal", amountCents: 24_990_00, dueDate: TODAY, paid: false, kind: "bill" },
        { id: "v", label: "Gas", amountCents: 10_00, dueDate: "2026-11-20", paid: false, kind: "bill" },
        { id: "x", label: "Agua", amountCents: 10_00, dueDate: "2026-11-29", paid: true, kind: "bill" },
        { id: "l", label: "Lejos", amountCents: 10_00, dueDate: "2026-12-20", paid: false, kind: "bill" },
      ],
      salary: { date: "2026-12-03", amountCents: 1_100_000_00 },
      events: [...consultas, ev({ id: "ex", kind: "examen", title: "Examen ACP", date: "2026-12-17", courseId: "acp" })],
      tasks: [task({ id: "t1", title: "Test 5", plannedDate: TODAY }), task({ id: "t2", title: "Leer 1.7", plannedDate: "2026-12-02" })],
    });
    expect(days.map((d) => d.date)).toEqual([TODAY, "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04"]);
    const today = days[0].items;
    expect(today.map((i) => i.label)).toEqual(["Gas", "Personal", "1 tarea de estudio"]);
    expect(today[0].badge?.text).toBe("Vencido");
    expect(today[1].badge?.text).toBe("Vence hoy");
    expect(days[3].items[0]).toMatchObject({ side: "cobro", amountCents: 1_100_000_00 });
    expect(days[4].items.every((i) => i.badge?.text === "Se pisa con otra")).toBe(true);
    expect(days[1].items[0].badge).toBeUndefined();
  });

  it("detecta consultas de cursos distintos a la misma hora", () => {
    expect(consultaClashes(consultas, TODAY, "2026-12-06")).toEqual([
      { date: "2026-12-04", time: "18:00", titles: ["Consulta ACP · P6", "Consulta Matemática · M18"] },
    ]);
  });
});

describe("resumen de estudio", () => {
  const events = [
    ev({ id: "e1", kind: "examen", title: "Examen ACP", date: "2026-12-17", courseId: "acp" }),
    ev({ id: "e2", kind: "examen", title: "Examen Matemática", date: "2026-12-18", courseId: "mat" }),
    ev({ id: "tr", kind: "tramite", title: "Inscripción al examen", date: "2026-12-15" }),
    ...consultas,
  ];
  const courses = [course("acp", "ACP", 15, 4), course("mat", "Matemática", 4, 0)];

  it("toma el examen más cercano y el ritmo para llegar", () => {
    const o = studyOverview(courses, events, [], [], TODAY);
    expect(o.firstExam).toEqual({ date: "2026-12-17", days: 17, courses: ["ACP"] });
    expect(o.paceLine).toBe("Un tema por día para llegar con 3 días de repaso");
    expect(o.courses[1]).toMatchObject({ hintTone: "bad", hint: "Sin temas cerrados: arrancá por Tema 1" });
  });

  it("arma las alertas de estudio: curso frenado, consultas que se pisan e inscripción", () => {
    const o = studyOverview(courses, events, [], [], TODAY);
    const alerts = studyAlerts(o, events, [task({ id: "v", title: "Vieja", dueDate: "2026-11-25" })], TODAY);
    expect(alerts.map((a) => a.title)).toEqual([
      "Matemática: sin temas cerrados",
      "El viernes 4/12 se pisan las consultas",
      "1 tarea vencida sin día",
      "Inscripción al examen: el martes 15/12",
    ]);
    expect(alerts[0].text).toBe("Arrancá por Tema 1. Faltan 18 días para el examen.");
  });

  it("ordena lo urgente primero sin desordenar el resto", () => {
    const sorted = sortAlerts([
      { id: "1", tone: "neutral", title: "a", text: "" },
      { id: "2", tone: "warn", title: "b", text: "" },
      { id: "3", tone: "bad", title: "c", text: "" },
      { id: "4", tone: "warn", title: "d", text: "" },
    ]);
    expect(sorted.map((a) => a.id)).toEqual(["3", "2", "4", "1"]);
  });

  it("título del día", () => {
    expect(todayTitle(TODAY)).toBe("Lunes 30 de noviembre");
  });
});

describe("avisos descartados", () => {
  const a = (id: string, title: string, dismissKey?: string): HomeAlert => ({ id, tone: "warn", title, text: "", dismissKey });

  it("oculta lo descartado y cuenta cuántos quedaron ocultos", () => {
    const list = [a("rent", "Aumento el 1/1"), a("backup", "Tu último backup es del 1/11")];
    const r = visibleAlerts(list, { [alertKey(list[0])]: "2026-12-14" });
    expect(r.alerts.map((x) => x.id)).toEqual(["backup"]);
    expect(r.hidden).toBe(1);
  });

  it("si el aviso cambia (otro título), vuelve a aparecer", () => {
    const dismissed = { [alertKey(a("rent", "Aumento el 1/1"))]: "2026-12-14" };
    expect(visibleAlerts([a("rent", "Aumento el 1/4")], dismissed).hidden).toBe(0);
  });

  it("con dismissKey, el título puede cambiar sin que vuelva", () => {
    const k = "budget-Super-2026-12-warn";
    const dismissed = { [k]: "2026-12-14" };
    expect(visibleAlerts([a("budget-Super", "Super: 85 % del presupuesto", k)], dismissed).hidden).toBe(1);
    expect(visibleAlerts([a("budget-Super", "Te pasaste en Super", "budget-Super-2026-12-over")], dismissed).hidden).toBe(0);
  });

  it("olvida los descartes de hace más de 90 días", () => {
    expect(pruneDismissed({ viejo: "2026-08-01", nuevo: "2026-12-01" }, "2026-12-14")).toEqual({ nuevo: "2026-12-01" });
  });
});
