import { htmlToText } from "./rich-text";

/**
 * Plan para juntar lo repetido de Estudio (cursos con el mismo nombre, temas repetidos dentro de un
 * curso, fechas, notas, tareas y errores iguales). Es una función pura: recibe las filas y devuelve
 * qué actualizar y qué borrar, sin perder lo que marcaste (se queda con el mejor estado y nivel, y
 * pasa notas, tareas, sesiones y errores al que queda).
 */

type Course = { id: string; name: string; archived: boolean; moodleName: string | null; notes: string | null; createdAt: Date };
type Block = {
  id: string;
  courseId: string;
  position: number;
  name: string;
  groupName: string | null;
  detail: string | null;
  level: number;
  status: string;
  targetDate: string | null;
  completedOn: string | null;
  createdAt: Date;
};
type Event = {
  id: string;
  courseId: string | null;
  kind: string;
  title: string;
  date: string;
  endDate: string | null;
  time: string | null;
  place: string | null;
  link: string | null;
  notes: string | null;
  result: string | null;
  externalUid: string | null;
  createdAt: Date;
};
type Note = { id: string; courseId: string | null; blockId: string | null; kind: string; title: string; body: string; pinned: boolean; resolved: boolean; updatedAt: Date };
type Task = { id: string; courseId: string | null; blockId: string | null; title: string; dueDate: string | null; plannedDate: string | null; important: boolean; done: boolean; doneOn: string | null; createdAt: Date };
type Mistake = { id: string; courseId: string | null; blockId: string | null; date: string; description: string; fixed: boolean; createdAt: Date };
type Session = { id: string; courseId: string | null };

export interface StudyRows {
  courses: Course[];
  blocks: Block[];
  events: Event[];
  notes: Note[];
  tasks: Task[];
  mistakes: Mistake[];
  sessions: Session[];
}

type Patch<T> = { id: string; set: Partial<T> };

export interface DedupePlan {
  courses: { drop: string[]; update: Patch<Course>[] };
  blocks: { drop: string[]; update: Patch<Block>[] };
  events: { drop: string[]; update: Patch<Event>[] };
  notes: { drop: string[]; update: Patch<Note>[] };
  tasks: { drop: string[]; update: Patch<Task>[] };
  mistakes: { drop: string[]; update: Patch<Mistake>[] };
  sessions: { update: Patch<Session>[] };
  /** Cuántas cosas repetidas se juntan, por tipo. */
  summary: { courses: number; blocks: number; events: number; notes: number; tasks: number; mistakes: number; total: number };
}

const RANK: Record<string, number> = { pendiente: 0, en_curso: 1, aprobado: 2 };
const STATUS = ["pendiente", "en_curso", "aprobado"];

/** Normaliza para comparar: sin tildes, sin mayúsculas, espacios simples. */
export const norm = (s: string | null | undefined) =>
  (s ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();

/**
 * Clave de un tema para compararlo: "Bloque 3", "Bloque 3 · Analizar…" y "bloque 3: analizar" son el
 * mismo tema. El resto se compara por nombre normalizado.
 */
export function blockKey(name: string | null | undefined): string {
  const n = norm(name);
  const m = /^bloque (\d+)(?!\d|\.)/.exec(n);
  return m ? `bloque ${m[1]}` : n;
}

function groupBy<T>(rows: T[], key: (r: T) => string): T[][] {
  const m = new Map<string, T[]>();
  for (const r of rows) {
    const k = key(r);
    const g = m.get(k);
    if (g) g.push(r);
    else m.set(k, [r]);
  }
  return [...m.values()];
}

const older = (a: { createdAt: Date }, b: { createdAt: Date }) => a.createdAt.getTime() - b.createdAt.getTime();
const first = <T>(xs: (T | null | undefined)[]) => xs.find((x) => x != null && x !== "") ?? null;
const minDate = (xs: (string | null)[]) => xs.filter((x): x is string => !!x).sort()[0] ?? null;

/** Diferencias entre la fila y los valores nuevos (solo lo que cambia). */
function diff<T extends object>(row: T, next: Partial<T>): Partial<T> | null {
  const out: Partial<T> = {};
  for (const k of Object.keys(next) as (keyof T)[]) if (next[k] !== row[k]) out[k] = next[k];
  return Object.keys(out).length ? out : null;
}

export function planStudyDedupe(rows: StudyRows): DedupePlan {
  const plan: DedupePlan = {
    courses: { drop: [], update: [] },
    blocks: { drop: [], update: [] },
    events: { drop: [], update: [] },
    notes: { drop: [], update: [] },
    tasks: { drop: [], update: [] },
    mistakes: { drop: [], update: [] },
    sessions: { update: [] },
    summary: { courses: 0, blocks: 0, events: 0, notes: 0, tasks: 0, mistakes: 0, total: 0 },
  };

  // 1. Cursos: los activos con el mismo nombre (sin importar mayúsculas ni tildes) son uno solo. Queda el que
  //    tiene más temas (el más armado); si empatan, el de más avance y después el más viejo.
  const score = (c: Course) =>
    rows.blocks.filter((b) => b.courseId === c.id).reduce((a, b) => a + (RANK[b.status] ?? 0) * 10 + b.level, 0) +
    [rows.notes, rows.tasks, rows.sessions, rows.mistakes].reduce((a, list) => a + list.filter((x) => x.courseId === c.id).length, 0);
  const courseTo = new Map<string, string>();
  for (const g of groupBy(rows.courses, (c) => (c.archived ? `archivado:${c.id}` : norm(c.name)))) {
    const count = (c: Course) => rows.blocks.filter((b) => b.courseId === c.id).length;
    const [keep, ...rest] = [...g].sort((a, b) => count(b) - count(a) || score(b) - score(a) || older(a, b));
    for (const c of g) courseTo.set(c.id, keep.id);
    if (!rest.length) continue;
    plan.courses.drop.push(...rest.map((c) => c.id));
    plan.summary.courses += rest.length;
    const set = diff(keep, { moodleName: first([keep.moodleName, ...rest.map((c) => c.moodleName)]), notes: first([keep.notes, ...rest.map((c) => c.notes)]) });
    if (set) plan.courses.update.push({ id: keep.id, set });
  }
  const course = (id: string | null) => (id ? (courseTo.get(id) ?? id) : null);

  // 2. Temas: dentro del curso que queda, los que son el mismo tema se juntan con el mejor estado y nivel.
  //    Un tema de un curso repetido que en el curso que queda es un grupo ("Bloque 1: Aritmética" frente a
  //    los temas 1.1 a 1.6 del grupo "Bloque 1 · Aritmética") pasa su estado a los temas del grupo.
  const blockTo = new Map<string, string>();
  const nextPos = new Map<string, number>();
  const isHome = (b: Block) => course(b.courseId) === b.courseId;
  for (const b of rows.blocks) if (isHome(b)) nextPos.set(b.courseId, Math.max(nextPos.get(b.courseId) ?? 0, b.position));
  const updates = new Map<string, Partial<Block>>();
  const touch = (b: Block, set: Partial<Block>) => updates.set(b.id, { ...updates.get(b.id), ...set });
  const live = (b: Block): Block => ({ ...b, ...updates.get(b.id) });
  const groups = groupBy(rows.blocks, (b) => `${course(b.courseId)}|${blockKey(b.name)}`);
  // Primero los grupos que ya están en el curso que queda, así lo que llega de afuera se ubica al final.
  groups.sort((a, b) => Number(!a.some(isHome)) - Number(!b.some(isHome)));
  for (const g of groups) {
    const target = course(g[0].courseId)!;
    const homeless = !g.some(isHome);
    if (homeless) {
      const topics = rows.blocks.filter((b) => b.courseId === target && blockKey(b.groupName) === blockKey(g[0].name) && blockKey(g[0].name).startsWith("bloque "));
      if (topics.length) {
        const best = Math.max(...g.map((b) => RANK[b.status] ?? 0));
        const level = Math.max(...g.map((b) => b.level));
        for (const b of g) blockTo.set(b.id, topics[0].id);
        plan.blocks.drop.push(...g.map((b) => b.id));
        plan.summary.blocks += g.length;
        for (const t of topics) {
          const cur = live(t);
          if (best > (RANK[cur.status] ?? 0)) touch(t, { status: STATUS[best], ...(best === 2 ? { completedOn: cur.completedOn ?? minDate(g.map((b) => b.completedOn)) } : {}) });
          if (level > cur.level) touch(t, { level });
        }
        continue;
      }
    }
    const [keep, ...rest] = [...g].sort(
      (a, b) => Number(isHome(b)) - Number(isHome(a)) || (RANK[b.status] ?? 0) - (RANK[a.status] ?? 0) || b.level - a.level || older(a, b),
    );
    for (const b of g) blockTo.set(b.id, keep.id);
    plan.blocks.drop.push(...rest.map((b) => b.id));
    plan.summary.blocks += rest.length;
    const status = STATUS[Math.max(...g.map((b) => RANK[b.status] ?? 0))];
    // Fecha objetivo: la más tardía (las de la plantilla suelen haber quedado atrás).
    const targets = g.map((b) => b.targetDate).filter((x): x is string => !!x).sort();
    const next: Partial<Block> = {
      status,
      level: Math.max(...g.map((b) => b.level)),
      completedOn: status === "aprobado" ? minDate(g.filter((b) => b.status === "aprobado").map((b) => b.completedOn)) : keep.completedOn,
      targetDate: targets.at(-1) ?? null,
      detail: first([keep.detail, ...rest.map((b) => b.detail)]),
      groupName: first([keep.groupName, ...rest.map((b) => b.groupName)]),
    };
    if (!isHome(keep)) {
      const pos = (nextPos.get(target) ?? 0) + 1;
      nextPos.set(target, pos);
      next.courseId = target;
      next.position = pos;
    }
    if (rest.length || !isHome(keep)) touch(keep, next);
  }
  for (const [id, set] of updates) {
    const row = rows.blocks.find((b) => b.id === id)!;
    const d = diff(row, set);
    if (d) plan.blocks.update.push({ id, set: d });
  }
  const block = (id: string | null) => (id ? (blockTo.get(id) ?? id) : null);

  // 3. Lo que cuelga de cursos y temas: se repunta y, si queda igual a otro, se junta.
  function merge<T extends { id: string; courseId: string | null }>(
    list: T[],
    key: (r: T, c: string | null) => string,
    pick: (a: T, b: T) => number,
    combine: (keep: T, g: T[]) => Partial<T>,
    out: { drop: string[]; update: Patch<T>[] },
    kind: keyof DedupePlan["summary"],
  ) {
    for (const g of groupBy(list, (r) => key(r, course(r.courseId)))) {
      const [keep, ...rest] = [...g].sort(pick);
      out.drop.push(...rest.map((r) => r.id));
      plan.summary[kind] += rest.length;
      const next = { courseId: course(keep.courseId), ...("blockId" in keep ? { blockId: block(keep.blockId as string | null) } : {}), ...combine(keep, g) } as Partial<T>;
      const set = diff(keep, next);
      if (set) out.update.push({ id: keep.id, set });
    }
  }

  merge(
    rows.events,
    // Un examen por materia y día, aunque el título sea distinto.
    (e, c) => (e.kind === "examen" && c ? [c, e.kind, e.date] : [c, e.kind, norm(e.title), e.date, e.time ?? ""]).join("|"),
    (a, b) => Number(!!b.result) - Number(!!a.result) || Number(!!b.externalUid) - Number(!!a.externalUid) || older(a, b),
    (k, g) => ({
      endDate: first([k.endDate, ...g.map((e) => e.endDate)]),
      place: first([k.place, ...g.map((e) => e.place)]),
      link: first([k.link, ...g.map((e) => e.link)]),
      notes: first([k.notes, ...g.map((e) => e.notes)]),
      result: first([k.result, ...g.map((e) => e.result)]),
    }),
    plan.events,
    "events",
  );
  merge(
    rows.notes,
    (n, c) => [c, block(n.blockId), n.kind, norm(n.title), norm(htmlToText(n.body))].join("|"),
    (a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt.getTime() - a.updatedAt.getTime(),
    (_, g) => ({ pinned: g.some((n) => n.pinned), resolved: g.some((n) => n.resolved) }),
    plan.notes,
    "notes",
  );
  merge(
    rows.tasks,
    (t, c) => [c, block(t.blockId), norm(t.title), t.dueDate ?? "", t.plannedDate ?? "", t.done].join("|"),
    (a, b) => Number(b.important) - Number(a.important) || older(a, b),
    (k, g) => ({ important: g.some((t) => t.important), doneOn: minDate(g.map((t) => t.doneOn)) ?? k.doneOn }),
    plan.tasks,
    "tasks",
  );
  merge(
    rows.mistakes,
    (m, c) => [c, block(m.blockId), m.date, norm(m.description)].join("|"),
    (a, b) => Number(b.fixed) - Number(a.fixed) || older(a, b),
    (_, g) => ({ fixed: g.some((m) => m.fixed) }),
    plan.mistakes,
    "mistakes",
  );
  for (const x of rows.sessions) if (course(x.courseId) !== x.courseId) plan.sessions.update.push({ id: x.id, set: { courseId: course(x.courseId) } });

  const sm = plan.summary;
  sm.total = sm.courses + sm.blocks + sm.events + sm.notes + sm.tasks + sm.mistakes;
  return plan;
}
