"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ListPlus, Plus, SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { send } from "@/lib/client-api";
import { addDays } from "@/lib/finance/dates";
import { groupTasks } from "@/lib/study/organizer";
import type { StudyTask } from "@/lib/study/types";
import type { ISODate } from "@/types/finance";
import { shortDate } from "../format";
import { TaskDialog, TaskRow, type CourseOpt } from "./tasks";

const GROUPS = [
  { key: "overdue", label: "Atrasadas", tone: "text-bad" },
  { key: "today", label: "Hoy", tone: "text-accent" },
  { key: "week", label: "Próximos 7 días", tone: "text-ink-2" },
  { key: "later", label: "Más adelante", tone: "text-ink-2" },
  { key: "undated", label: "Sin fecha", tone: "text-ink-2" },
] as const;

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
  const [showDone, setShowDone] = useState(false);
  const g = groupTasks(tasks, today);
  const pending = tasks.length - g.done.length;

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
    <Card>
      <CardHeader>
        <div>
          <CardTitle>Tareas</CardTitle>
          <CardDescription>
            {pending ? `${pending} pendientes` : "Nada pendiente."}
            {g.overdue.length > 0 && <span className="text-bad"> · {g.overdue.length} atrasadas</span>}
            {g.today.length > 0 && ` · ${g.today.length} para hoy`}
          </CardDescription>
        </div>
      </CardHeader>

      {canSave && (
        <form onSubmit={add} className="mb-3 grid gap-2">
          <div className="flex gap-2">
            <Input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} placeholder="Nueva tarea: ej. hacer el test 11" aria-label="Nueva tarea" />
            <Button type="submit" size="icon" aria-label="Agregar tarea" disabled={busy || !title.trim()}>
              <Plus className="h-4 w-4" />
            </Button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Select value={courseId} onChange={(e) => setCourseId(e.target.value)} className="h-8 w-auto flex-1 text-xs" aria-label="Materia">
              <option value="">General</option>
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
            <div className="flex rounded-xl border border-border p-0.5 text-xs" role="radiogroup" aria-label="Para cuándo">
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
                  className={`rounded-lg px-2.5 py-1 ${when === v ? "bg-ink text-white" : "text-ink-2 hover:bg-surface-muted"}`}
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

      {GROUPS.map(({ key, label, tone }) =>
        g[key].length ? (
          <section key={key} className="mt-2 first:mt-0">
            <h3 className={`text-[11px] font-semibold uppercase tracking-wide ${tone}`}>
              {label} · {g[key].length}
            </h3>
            <ul className="divide-y divide-border">
              {g[key].map((t) => (
                <TaskRow key={t.id} task={t} courses={courses} today={today} canSave={canSave} />
              ))}
            </ul>
          </section>
        ) : null,
      )}
      {tasks.length === 0 && <p className="py-4 text-center text-xs text-ink-3">Anotá lo que tenés que hacer y para cuándo. Las de hoy aparecen también en Estudio.</p>}
      {g.done.length > 0 && (
        <>
          <Button variant="ghost" size="sm" className="mt-2" onClick={() => setShowDone((v) => !v)}>
            {showDone ? "Ocultar las hechas" : `Ver las ${g.done.length} hechas (últimas 2 semanas)`}
          </Button>
          {showDone && (
            <ul className="divide-y divide-border">
              {g.done.map((t) => (
                <TaskRow key={t.id} task={t} courses={courses} today={today} canSave={canSave} />
              ))}
            </ul>
          )}
        </>
      )}
      {full && <TaskDialog defaults={{ title, courseId: courseId || null, plannedDate: when === "hoy" ? today : when === "manana" ? addDays(today, 1) : null }} courses={courses} today={today} onClose={() => setFull(false)} />}
    </Card>
  );
}
