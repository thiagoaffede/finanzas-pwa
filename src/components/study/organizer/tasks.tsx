"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Pencil, Star, Trash2, Undo2 } from "lucide-react";
import { Strike, Tick } from "@/components/ui/tick";
import { SwipeRow } from "@/components/ui/swipe-row";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input, Select } from "@/components/ui/input";
import { send } from "@/lib/client-api";
import { addDays } from "@/lib/finance/dates";
import { cn } from "@/lib/utils";
import type { StudyTask } from "@/lib/study/types";
import type { ISODate } from "@/types/finance";
import { relativeDays, shortDate } from "../format";

export type CourseOpt = { id: string; name: string; blocks: { id: string; name: string }[] };

/** Nombres de materia y tema por id, para las filas. */
export function useNames(courses: CourseOpt[]) {
  const course = new Map(courses.map((c) => [c.id, c.name]));
  const block = new Map(courses.flatMap((c) => c.blocks.map((b) => [b.id, b.name] as const)));
  return { course, block };
}

/**
 * Una tarea: tilde para marcarla hecha, estrella de importante y lápiz para editarla.
 * `compact` la achica para el plan de la semana.
 */
export function TaskRow({ task, courses, today, canSave, compact = false }: { task: StudyTask; courses: CourseOpt[]; today: ISODate; canSave: boolean; compact?: boolean }) {
  const router = useRouter();
  const [t, setT] = useState(task);
  const [seen, setSeen] = useState(task);
  // Recién marcada como importante: la estrella salta (no al cargar la lista).
  const [starred, setStarred] = useState(false);
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (seen !== task) {
    setSeen(task);
    setT(task);
  }
  const names = useNames(courses);

  async function patch(change: Partial<StudyTask>) {
    if (!canSave) return;
    const prev = t;
    setT({ ...t, ...change, ...(change.done !== undefined ? { doneOn: change.done ? today : null } : {}) });
    setError(null);
    const r = await send(`/api/study/tasks/${t.id}`, "PATCH", change);
    if (!r.ok) {
      setT(prev);
      return setError(r.error);
    }
    router.refresh();
  }

  const due = t.dueDate && !t.done ? t.dueDate : null;
  const late = due != null && due < today;
  const meta = [
    t.courseId ? names.course.get(t.courseId) : null,
    // El tema, salvo que ya esté en el título ("Estudiar 1.3 …").
    t.blockId && !t.title.includes(names.block.get(t.blockId) ?? "\u0000") ? names.block.get(t.blockId) : null,
    !compact && t.plannedDate && t.plannedDate !== t.dueDate ? `la hago ${relativeDays(today, t.plannedDate)}` : null,
  ].filter(Boolean);

  return (
    <li>
      <SwipeRow
        id={`task-${t.id}`}
        actions={
          canSave
            ? [
                { label: t.done ? "Pendiente" : "Hecha", icon: t.done ? Undo2 : Check, tone: t.done ? "neutral" : "good", onAction: () => patch({ done: !t.done }) },
                { label: "Editar", icon: Pencil, tone: "accent", onAction: () => setEditing(true) },
              ]
            : []
        }
      >
        <div className={cn("flex items-start gap-2", compact ? "py-1.5" : "py-2.5")}>
          <button
            type="button"
            role="checkbox"
            aria-checked={t.done}
            aria-label={t.done ? "Marcar como pendiente" : "Marcar como hecha"}
            disabled={!canSave}
            onClick={() => patch({ done: !t.done })}
            className={cn(
              "mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-[color,background-color,border-color,transform] active:scale-90",
              t.done ? "border-good bg-good text-white" : "border-border bg-surface hover:border-accent",
            )}
          >
            <Tick on={t.done} className="h-3.5 w-3.5" />
          </button>
          <div className="min-w-0 flex-1">
            <p className={cn(compact ? "text-xs" : "text-sm", "break-words transition-colors duration-300", t.done && "text-ink-3")}>
              <Strike on={t.done}>{t.title}</Strike>
            </p>
            {(meta.length > 0 || due) && (
              <p className="text-[11px] text-ink-3">
                {meta.join(" · ")}
                {due && (
                  <span className={cn(late ? "font-medium text-bad" : due <= addDays(today, 2) ? "text-warn" : "")}>
                    {meta.length > 0 && " · "}
                    {late ? `venció ${shortDate(due)}` : `límite ${shortDate(due)}`}
                  </span>
                )}
              </p>
            )}
            {error && <p className="text-[11px] text-bad">{error}</p>}
          </div>
          <button
            type="button"
            aria-label={t.important ? "Quitar importante" : "Marcar importante"}
            aria-pressed={t.important}
            disabled={!canSave}
            onClick={() => {
              setStarred(!t.important);
              patch({ important: !t.important });
            }}
            className="rounded p-1 hover:bg-surface-muted"
          >
            <Star className={cn("h-3.5 w-3.5", t.important ? "fill-warn text-warn" : "text-ink-3", starred && "animate-bump")} />
          </button>
          {canSave && (
            <button type="button" aria-label="Editar tarea" onClick={() => setEditing(true)} className="rounded p-1 text-ink-3 hover:bg-surface-muted">
              <Pencil className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </SwipeRow>
      {editing && <TaskDialog task={t} courses={courses} today={today} onClose={() => setEditing(false)} />}
    </li>
  );
}

/** Crear o editar una tarea, con todas las opciones. */
export function TaskDialog({
  task,
  defaults,
  courses,
  today,
  onClose,
}: {
  task?: StudyTask;
  defaults?: Partial<StudyTask>;
  courses: CourseOpt[];
  today: ISODate;
  onClose: () => void;
}) {
  const router = useRouter();
  const init = { ...defaults, ...task };
  const [title, setTitle] = useState(init.title ?? "");
  const [courseId, setCourseId] = useState(init.courseId ?? "");
  const [blockId, setBlockId] = useState(init.blockId ?? "");
  const [plannedDate, setPlanned] = useState(init.plannedDate ?? "");
  const [dueDate, setDue] = useState(init.dueDate ?? "");
  const [important, setImportant] = useState(init.important ?? false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const course = courses.find((c) => c.id === courseId);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    setBusy(true);
    setError(null);
    const body = { title: title.trim(), courseId: courseId || null, blockId: blockId || null, plannedDate: plannedDate || null, dueDate: dueDate || null, important };
    const r = task ? await send(`/api/study/tasks/${task.id}`, "PATCH", body) : await send("/api/study/tasks", "POST", body);
    setBusy(false);
    if (!r.ok) return setError(r.error);
    onClose();
    router.refresh();
  }

  async function remove() {
    if (!task || !window.confirm("¿Borrar esta tarea?")) return;
    setBusy(true);
    const r = await send(`/api/study/tasks/${task.id}`, "DELETE");
    setBusy(false);
    if (!r.ok) return setError(r.error);
    onClose();
    router.refresh();
  }

  const quick = [
    { label: "Hoy", d: today },
    { label: "Mañana", d: addDays(today, 1) },
    { label: "Pasado", d: addDays(today, 2) },
  ];

  return (
    <Dialog title={task ? "Editar tarea" : "Nueva tarea"} onClose={onClose}>
      <form onSubmit={save} className="grid gap-3">
        <Field label="Qué hay que hacer">
          <Input autoFocus value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} placeholder="Ej.: actividades de la pág. 120" />
        </Field>
        <div className="grid grid-cols-2 gap-2">
          <Field label="Materia">
            <Select
              value={courseId}
              onChange={(e) => {
                setCourseId(e.target.value);
                setBlockId("");
              }}
            >
              <option value="">General</option>
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Tema (opcional)">
            <Select value={blockId} onChange={(e) => setBlockId(e.target.value)} disabled={!course}>
              <option value="">—</option>
              {course?.blocks.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <Field label="Qué día la hago" hint="Así aparece en el plan de la semana.">
          <div className="flex flex-wrap gap-1.5">
            {quick.map((q) => (
              <Button key={q.label} type="button" size="sm" variant={plannedDate === q.d ? "accent" : "outline"} onClick={() => setPlanned(plannedDate === q.d ? "" : q.d)}>
                {q.label}
              </Button>
            ))}
            <Input type="date" value={plannedDate} onChange={(e) => setPlanned(e.target.value)} className="h-8 w-auto flex-1 text-xs" aria-label="Otro día" />
          </div>
        </Field>
        <Field label="Fecha límite (opcional)">
          <Input type="date" value={dueDate} onChange={(e) => setDue(e.target.value)} />
        </Field>
        <label className="flex items-center justify-between gap-3 rounded-xl bg-surface-muted px-3 py-2.5 text-sm">
          Importante
          <input type="checkbox" role="switch" className="switch" checked={important} onChange={(e) => setImportant(e.target.checked)} />
        </label>
        {error && <p className="text-xs text-bad">{error}</p>}
        <div className="flex items-center gap-2">
          <Button type="submit" disabled={busy || !title.trim()}>
            {task ? "Guardar" : "Agregar"}
          </Button>
          {task && (
            <Button type="button" variant="ghost" onClick={remove} disabled={busy} className="ml-auto text-bad">
              <Trash2 className="h-4 w-4" /> Borrar
            </Button>
          )}
        </div>
      </form>
    </Dialog>
  );
}
