import { describe, expect, it } from "vitest";
import { PLAN_SUBJECTS, careerSummary, classClashes, classHours, classesOn, isoWeekday, planSubject, subjectState, type StudyClass } from "./career";

const k = (id: string, o: Partial<StudyClass> = {}): StudyClass => ({
  id,
  subjectCode: id,
  title: id,
  kind: "teorico_practica",
  weekday: 5,
  startTime: "18:00",
  endTime: "22:00",
  place: null,
  startsOn: null,
  endsOn: null,
  notes: null,
  ...o,
});

describe("plan de la carrera", () => {
  it("tiene códigos únicos y correlativas que existen", () => {
    const codes = PLAN_SUBJECTS.map((s) => s.code);
    expect(new Set(codes).size).toBe(codes.length);
    for (const s of PLAN_SUBJECTS) for (const r of [...s.cursar, ...s.rendir]) expect(planSubject(r.code), `${s.code} → ${r.code}`).not.toBeNull();
  });

  it("sin las ATI, las de primer cuatrimestre quedan bloqueadas salvo Introducción", () => {
    const sum = careerSummary({});
    expect(sum.canTake.map((s) => s.subject.code)).toEqual(["2513"]);
    expect(subjectState(planSubject("8121")!, {}).missing).toEqual(["ATI: Matemática aprobada"]);
  });

  it("con las dos ATI aprobadas se habilita el 1er cuatrimestre", () => {
    const sum = careerSummary({ "ATI-MAT": "aprobada", "ATI-ACP": "aprobada" });
    expect(sum.canTake.map((s) => s.subject.code).sort()).toEqual(["2513", "2820", "2904", "8121"]);
  });

  it("una cursada alcanza para cursar la correlativa, y la cuenta de aprobadas", () => {
    const st = { "8121": "cursada", "2904": "aprobada" } as const;
    expect(subjectState(planSubject("3062")!, st).availability).toBe("puede_cursar");
    expect(subjectState(planSubject("2537")!, st).availability).toBe("puede_cursar");
    expect(subjectState(planSubject("6635")!, st).missing).toEqual(["9 materias aprobadas (tenés 1)"]);
    expect(careerSummary(st).approved).toBe(1);
  });

  it("cursada: muestra lo que falta para rendir", () => {
    const s = subjectState(planSubject("2568")!, { "2568": "cursada", "2537": "cursada", "2643": "cursada" });
    expect(s.availability).toBe("cursada");
    expect(s.missing).toEqual(["Computadoras Digitales T aprobada"]);
  });
});

describe("horarios", () => {
  it("ubica las clases por día de la semana y dentro del cuatrimestre", () => {
    expect(isoWeekday("2027-03-12")).toBe(5);
    expect(isoWeekday("2027-03-14")).toBe(7);
    const list = [k("a"), k("b", { startsOn: "2027-03-15" }), k("c", { weekday: 3 }), k("d", { startTime: "14:00", endTime: "16:00" })];
    expect(classesOn(list, "2027-03-12").map((x) => x.id)).toEqual(["d", "a"]);
    expect(classesOn(list, "2027-03-19").map((x) => x.id)).toEqual(["d", "a", "b"]);
    expect(classHours(k("x", { startTime: "18:30" }))).toBe("18:30 a 22 h");
  });

  it("marca las que se pisan", () => {
    const clashes = classClashes([k("a"), k("b", { startTime: "21:00", endTime: "23:00" }), k("c", { startTime: "22:00", endTime: "23:00" }), k("a2", { subjectCode: "a", startTime: "19:00" })]);
    expect(clashes.map(([x, y]) => `${x.id}-${y.id}`)).toEqual(["a-b", "b-c", "b-a2"]);
  });
});
