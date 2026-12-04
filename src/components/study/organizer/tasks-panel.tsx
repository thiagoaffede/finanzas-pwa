"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CircleCheck, CornerDownLeft, Inbox, Layers, ListChecks, ListPlus, Plus, SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/input";
import { CollapsibleSection, TODO_LIST } from "@/components/ui/section";
import { cn } from "@/lib/utils";
import { send } from "@/lib/client-api";
import { addDays } from "@/lib/finance/dates";
import { groupTasks } from "@/lib/study/organizer";
import type { StudyTask } from "@/lib/study/types";
import type { ISODate } from "@/types/finance";
import { shortDate } from "../format";
import { TaskDialog, TaskRow, type CourseOpt } from "./tasks";

const GROUPS = [
  { key: "overdue", label: "Atrasadas", tone: "text-bad", open: true },
  { key: "today", label: "Hoy", tone: undefined, open: true },
  { key: "week", label: "Próximos 7 días", tone: undefined, open: true },
  { key: "later", label: "Más adelante", tone: undefined, open: false },
  { key: "undated", label: "Sin fecha", tone: undefined, open: true },
] as const;

/** Filtro de arriba, como "Unplanned / Planned / All" en la referencia: por si la tarea ya tiene día para hacerla. */
const FILTERS = [
  { key: "sin-dia", label: "Sin día", icon: Inbox, test: (t: StudyTask) => !t.plannedDate },
  { key: "planificadas", label: "Planificadas", icon: CircleCheck, test: (t: StudyTask) => Boolean(t.plannedDate) },
  { key: "todas", label: "Todas", icon: Layers, test: () => true },
] as const;
type FilterKey = (typeof FILTERS)[number]["key"];

/** Lista de tareas con alta rápida, agrupada como una agenda. */
export function TasksPanel({ tasks, courses, today, canSave, pendingTargets }: { tasks: StudyTask[]; courses: CourseOpt[]; today: ISODate; canSave: boolean; pendingTargets: number }) {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [when, setWhen] = useState<"hoy" | "manana" | "">("hoy");
  const [courseId, setCourseId] = useState(courses[0]?.id ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [full, setFull] = useState(false);
    const [filter, setFilter] = useState<FilterKey>("todas");
  const all = groupTasks(tasks, today);
  const pending = tasks.length - all.done.length;
  const pendingTasks = tasks.filter((t) => !t.done);
  const test = FILTERS.find((f) => f.key === filter)!.test;
  const g = groupTasks(tasks.filter(test), today);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    setBusy(true);
    setError(null);
    const plannedDate = when === "hoy" ? today : when === "manana" ? addDays(today, 1) : null;
    const r = await send("/api/study/tasks", "POST", { title: title.trim(), courseId: courseId || null, plannedDate });
    setBusy(false);
    if (!r.ok) return setError(r.error);
    setTitle("");
    router.refresh();
  }

  async function fromBlocks() {
    setBusy(true);
    setError(null);
    setMsg(null);
    const r = await send<{ created: number }>("/api/study/tasks/from-blocks", "POST", { until: addDays(today, 7) });
    setBusy(false);
    if (!r.ok) return setError(r.error);
    setMsg(r.data.created ? `Listo: ${r.data.created} ${r.data.created === 1 ? "tarea nueva" : "tareas nuevas"}.` : "Esos temas ya tenían su tarea.");
    router.refresh();
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,5fr)_minmax(0,8fr)] lg:items-start">
      {/* Panel izquierdo: el filtro, como "Planner" en la referencia */}
      <nav aria-label="Qué tareas ver" className="grid grid-cols-3 gap-1.5 lg:panel lg:flex lg:flex-col lg:gap-1.5">
        <p className="hidden px-2 pb-2 text-xl font-medium tracking-tight lg:block">Tareas</p>
        {FILTERS.map(({ key, label, icon: Icon, test: t }) => {
          const n = pendingTasks.filter(t).length;
          const active = filter === key;
          return (
            <button
              key={key}
              type="button"
              aria-pressed={active}
              onClick={() => setFilter(key)}
              className={cn(
                "flex min-w-0 items-center justify-center gap-1.5 rounded-2xl border border-transparent px-2 py-2.5 text-[13px] text-ink-2 transition-colors hover:bg-glass/50 lg:justify-start lg:gap-2.5 lg:px-4 lg:py-3.5 lg:text-[15px]",
                active && "border border-glass/80 bg-glass/70 text-ink shadow-[0_1px_2px_rgba(30,52,84,0.06)] stripes",
              )}
            >
              <Icon className="hidden h-[18px] w-[18px] shrink-0 sm:block lg:h-5 lg:w-5" strokeWidth={1.6} />
              <span className="truncate">{label}</span>
              <span className={cn("num rounded-md px-1.5 py-0.5 text-xs font-semibold lg:ml-auto", active ? "bg-ink/[0.08] text-ink" : "bg-ink/[0.04] text-ink-3")}>{n}</span>
            </button>
          );
        })}
      </nav>

      {/* Panel derecho: la lista, como "Todo's" */}
      <section className="min-w-0 lg:panel">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 px-1">
          <h2 className="flex items-center gap-2 text-[15px] text-ink">
            <ListChecks className="h-5 w-5 text-ink-2" strokeWidth={1.7} />
            Tareas <span className="font-semibold">{FILTERS.find((f) => f.key === filter)!.label}</span>
          </h2>
          <p className="text-xs text-ink-3">
            {pending ? `${pending} pendientes` : "Nada pendiente."}
            {all.overdue.length > 0 && <span className="text-bad"> · {all.overdue.length} atrasadas</span>}
            {all.today.length > 0 && ` · ${all.today.length} para hoy`}
          </p>
        </div>

      {canSave && (
        <form onSubmit={add} className="mb-4 grid gap-2">
          <label className="flex h-14 items-center gap-3 rounded-2xl border border-glass/80 bg-glass/45 px-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.8)] focus-within:bg-glass/80 focus-within:ring-4 focus-within:ring-ink/[0.05]">
            <Plus className="h-5 w-5 shrink-0 text-ink-2" strokeWidth={1.7} />
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={200}
              placeholder="Agregar tarea"
              aria-label="Nueva tarea"
              enterKeyHint="done"
              className="h-full min-w-0 flex-1 bg-transparent text-[15px] text-ink placeholder:text-ink-2 focus:outline-none"
            />
            <span className="hidden shrink-0 items-center gap-1.5 text-xs text-ink-3 sm:flex">
              <kbd className="flex h-5 w-5 items-center justify-center rounded-md bg-ink/[0.07]">
                <CornerDownLeft className="h-3 w-3" />
              </kbd>
              Enter para guardar
            </span>
            <button type="submit" aria-label="Agregar tarea" disabled={busy || !title.trim()} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-ink text-paper disabled:opacity-30 sm:hidden">
              <CornerDownLeft className="h-4 w-4" />
            </button>
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <Select value={courseId} onChange={(e) => setCourseId(e.target.value)} className="h-8 w-auto flex-1 text-xs" aria-label="Materia">
              <option value="">General</option>
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
            <div className="flex rounded-xl border border-glass/80 bg-glass/40 p-0.5 text-xs" role="radiogroup" aria-label="Para cuándo">
              {(
                [
                  ["hoy", "Hoy"],
                  ["manana", "Mañana"],
                  ["", "Sin día"],
                ] as const
              ).map(([v, l]) => (
                <button
                  key={v}
                  type="button"
                  role="radio"
                  aria-checked={when === v}
                  onClick={() => setWhen(v)}
                  className={`rounded-lg px-2.5 py-1 ${when === v ? "bg-ink text-paper" : "text-ink-2 hover:bg-glass/60"}`}
                >
                  {l}
                </button>
              ))}
            </div>
            <Button type="button" variant="ghost" size="sm" onClick={() => setFull(true)}>
              <SlidersHorizontal className="h-3.5 w-3.5" /> Más opciones
            </Button>
          </div>
        </form>
      )}
      {canSave && pendingTargets > 0 && (
        <div className="mb-3 flex flex-wrap items-center gap-2 rounded-xl bg-accent-soft px-3 py-2 text-xs text-ink-2">
          <span className="min-w-0 flex-1">
            Tenés {pendingTargets} {pendingTargets === 1 ? "tema" : "temas"} para aprobar hasta el {shortDate(addDays(today, 7))} (o atrasados). Los atrasados quedan sin día, para que los repartas en la semana.
          </span>
          <Button size="sm" variant="outline" onClick={fromBlocks} disabled={busy}>
            <ListPlus className="h-3.5 w-3.5" /> Pasarlos a tareas
          </Button>
        </div>
      )}
      {msg && <p className="mb-2 text-xs text-good">{msg}</p>}
      {error && <p className="mb-2 text-xs text-bad">{error}</p>}

      {GROUPS.map(({ key, label, tone, open }) =>
        g[key].length ? (
          <CollapsibleSection key={key} title={label} count={g[key].length} tone={tone} open={open}>
            <ul className={TODO_LIST}>
              {g[key].map((t) => (
                <TaskRow key={t.id} task={t} courses={courses} today={today} canSave={canSave} />
              ))}
            </ul>
          </CollapsibleSection>
        ) : null,
      )}
      {tasks.length === 0 && <p className="py-4 text-center text-xs text-ink-3">Anotá lo que tenés que hacer y para cuándo. Las de hoy aparecen también en Estudio.</p>}
      {tasks.length > 0 && g.done.length === tasks.filter(test).length && filter !== "todas" && (
        <p className="py-4 text-center text-xs text-ink-3">{filter === "sin-dia" ? "Todas tus tareas tienen día." : "Ninguna tarea tiene día todavía."}</p>
      )}
      {g.done.length > 0 && (
        <CollapsibleSection title="Hechas" sub="últimas 2 semanas" count={g.done.length}>
          <ul className={TODO_LIST}>
            {g.done.map((t) => (
              <TaskRow key={t.id} task={t} courses={courses} today={today} canSave={canSave} />
            ))}
          </ul>
        </CollapsibleSection>
      )}
      {full && <TaskDialog defaults={{ title, courseId: courseId || null, plannedDate: when === "hoy" ? today : when === "manana" ? addDays(today, 1) : null }} courses={courses} today={today} onClose={() => setFull(false)} />}
      </section>
    </div>
  );
}
