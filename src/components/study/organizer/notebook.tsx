"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, CheckCircle2, Circle, NotebookPen, Pin, PinOff, Plus, Search, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, Input, Select } from "@/components/ui/input";
import { send } from "@/lib/client-api";
import { cn } from "@/lib/utils";
import { matchesNote, noteTitle } from "@/lib/study/organizer";
import { htmlToText } from "@/lib/study/rich-text";
import { RichEditor } from "./rich-editor";
import { NOTE_BODY_MAX } from "@/lib/study/schemas";
import { NOTE_KIND_LABEL, NOTE_KINDS, SUMMARY_PREFIX, type BlockStatus, type NoteKind, type StudyNote } from "@/lib/study/types";
import type { CourseOpt } from "./tasks";

const KIND_TONE: Record<NoteKind, "neutral" | "accent" | "good" | "warn"> = { apunte: "neutral", resumen: "accent", formula: "good", duda: "warn" };
const KIND_FILTERS: { v: NoteKind | ""; l: string }[] = [
  { v: "", l: "Todo" },
  { v: "apunte", l: "Apuntes" },
  { v: "resumen", l: "Resúmenes" },
  { v: "formula", l: "Fórmulas" },
  { v: "duda", l: "Dudas" },
];

type Patch = Partial<Pick<StudyNote, "courseId" | "blockId" | "kind" | "title" | "body" | "pinned" | "resolved">>;

const words = (body: string) => htmlToText(body).split(/\s+/).filter(Boolean).length;

/** "hace 5 min", "ayer 18:20", "12/11". */
function edited(iso: string): string {
  const d = new Date(iso);
  const mins = Math.round((Date.now() - d.getTime()) / 60000);
  if (mins < 1) return "recién";
  if (mins < 60) return `hace ${mins} min`;
  const fmt = (o: Intl.DateTimeFormatOptions) => d.toLocaleString("es-AR", { timeZone: "America/Argentina/Buenos_Aires", ...o });
  if (mins < 60 * 24) return `hoy ${fmt({ hour: "2-digit", minute: "2-digit" })}`;
  return fmt({ day: "2-digit", month: "2-digit" });
}

/**
 * Anotador: notas por materia (apuntes, resúmenes, fórmulas y dudas para la consulta).
 * Se guarda solo mientras escribís.
 */
export function Notebook({
  notes: initial,
  courses,
  canSave,
  initialCourse,
  summaries,
}: {
  notes: StudyNote[];
  courses: CourseOpt[];
  canSave: boolean;
  initialCourse?: string;
  /** Con esto, la lista de la izquierda pasa a ser el índice de resúmenes por bloque. */
  summaries?: SummaryCourse[];
}) {
  const router = useRouter();
  const [notes, setNotes] = useState(initial);
  const [openId, setOpenId] = useState<string | null>(null);
  const [seen, setSeen] = useState(initial);
  if (seen !== initial) {
    // Datos nuevos del servidor: se toman, salvo la nota abierta (que puede tener cambios sin guardar).
    setSeen(initial);
    setNotes((cur) => initial.map((n) => (n.id === openId ? (cur.find((c) => c.id === n.id) ?? n) : n)));
  }
  const [course, setCourse] = useState(initialCourse ?? "");
  const [kind, setKind] = useState<NoteKind | "">("");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const pending = useRef<{ id: string; patch: Patch } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const courseName = new Map(courses.map((c) => [c.id, c.name]));
  const visible = notes.filter(
    (n) => (course === "" || (course === "general" ? n.courseId === null : n.courseId === course)) && (kind === "" || n.kind === kind) && matchesNote(n, query),
  );
  const openDoubts = notes.filter((n) => n.kind === "duda" && !n.resolved).length;
  const open = notes.find((n) => n.id === openId) ?? null;

  const flush = useCallback(async () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    const p = pending.current;
    if (!p) return;
    pending.current = null;
    setStatus("saving");
    const r = await send(`/api/study/notes/${p.id}`, "PATCH", p.patch);
    if (!r.ok) {
      setStatus("error");
      setError(r.error);
      return;
    }
    setStatus("saved");
    setError(null);
  }, []);

  // Si cerrás la pestaña con algo sin guardar, se manda igual.
  useEffect(() => {
    const onHide = () => {
      const p = pending.current;
      if (!p) return;
      pending.current = null;
      void fetch(`/api/study/notes/${p.id}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify(p.patch), keepalive: true });
    };
    const onVis = () => document.visibilityState === "hidden" && onHide();
    window.addEventListener("pagehide", onHide);
    document.addEventListener("visibilitychange", onVis);
    return () => {
      window.removeEventListener("pagehide", onHide);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, []);

  function change(id: string, patch: Patch, immediate = false) {
    setNotes((ns) => ns.map((n) => (n.id === id ? { ...n, ...patch, ...(patch.courseId !== undefined && patch.blockId === undefined ? { blockId: null } : {}), updatedAt: new Date().toISOString() } : n)));
    if (!canSave) return;
    if (pending.current && pending.current.id !== id) void flush();
    pending.current = { id, patch: { ...(pending.current?.id === id ? pending.current.patch : {}), ...patch } };
    setStatus("saving");
    if (timer.current) clearTimeout(timer.current);
    if (immediate) void flush();
    else timer.current = setTimeout(() => void flush(), 800);
  }

  async function select(id: string | null) {
    await flush();
    setOpenId(id);
    setStatus("idle");
  }

  async function create(preset?: { courseId: string; blockId: string | null; title: string }) {
    if (creating) return;
    setCreating(true);
    await flush();
    setError(null);
    const courseId = course && course !== "general" ? course : null;
    const r = await send<StudyNote>("/api/study/notes", "POST", preset ? { ...preset, kind: "resumen" } : { courseId, kind: kind || "apunte" });
    setCreating(false);
    if (!r.ok) return setError(r.error);
    setNotes((ns) => [r.data, ...ns]);
    setQuery("");
    setOpenId(r.data.id);
    setStatus("idle");
    router.refresh();
  }

  async function remove(n: StudyNote) {
    if (!window.confirm(`¿Borrar "${noteTitle(n)}"?`)) return;
    if (pending.current?.id === n.id) pending.current = null;
    const r = await send(`/api/study/notes/${n.id}`, "DELETE");
    if (!r.ok) return setError(r.error);
    setNotes((ns) => ns.filter((x) => x.id !== n.id));
    setOpenId(null);
    router.refresh();
  }

  const sorted = [...visible].sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt.localeCompare(a.updatedAt));

  return (
    <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,320px)_minmax(0,1fr)]">
      {summaries ? (
        <SummaryIndex
          courses={summaries}
          notes={notes}
          openId={openId}
          canSave={canSave}
          creating={creating}
          error={open ? null : error}
          initialCourse={initialCourse}
          hidden={!!open}
          onOpen={(id) => select(id)}
          onCreate={(preset) => create(preset)}
        />
      ) : (
      /* Lista */
      <Card className={cn("min-w-0 p-4", open && "hidden lg:block")}>
        <div className="mb-3 flex items-center gap-2">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-3" />
            <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar en las notas" className="pl-8" aria-label="Buscar" />
          </div>
          {canSave && (
            <Button size="icon" onClick={() => create()} disabled={creating} aria-label="Nueva nota" title="Nueva nota">
              <Plus className="h-4 w-4" />
            </Button>
          )}
        </div>
        <Select value={course} onChange={(e) => setCourse(e.target.value)} className="mb-2 h-9 text-xs" aria-label="Materia">
          <option value="">Todas las materias</option>
          {courses.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
          <option value="general">General</option>
        </Select>
        <div className="mb-3 flex flex-wrap gap-1">
          {KIND_FILTERS.map((f) => (
            <button
              key={f.v}
              type="button"
              aria-pressed={kind === f.v}
              onClick={() => setKind(f.v)}
              className={cn("rounded-full px-2.5 py-1 text-[11px]", kind === f.v ? "bg-ink text-white" : "bg-surface-muted text-ink-2 hover:bg-border")}
            >
              {f.l}
              {f.v === "duda" && openDoubts > 0 && ` · ${openDoubts}`}
            </button>
          ))}
        </div>
        {error && !open && <p className="mb-2 text-xs text-bad">{error}</p>}
        {sorted.length === 0 ? (
          <div className="py-8 text-center text-xs text-ink-3">
            <NotebookPen className="mx-auto mb-2 h-6 w-6" />
            {notes.length === 0 ? "Todavía no hay notas. Tocá + para la primera: un resumen, las fórmulas de un bloque o una duda para la tutoría." : "Nada coincide con el filtro."}
          </div>
        ) : (
          <ul className="-mx-1 space-y-0.5">
            {sorted.map((n) => (
              <li key={n.id}>
                <button
                  type="button"
                  onClick={() => select(n.id)}
                  className={cn("w-full rounded-xl px-2.5 py-2 text-left hover:bg-surface-muted", n.id === openId && "bg-accent-soft hover:bg-accent-soft")}
                >
                  <div className="flex items-center gap-1.5">
                    {n.pinned && <Pin className="h-3 w-3 shrink-0 text-accent" />}
                    <span className={cn("min-w-0 flex-1 truncate text-sm font-medium", n.kind === "duda" && n.resolved && "text-ink-3 line-through")}>{noteTitle(n)}</span>
                    <Badge tone={KIND_TONE[n.kind]} className="shrink-0">
                      {NOTE_KIND_LABEL[n.kind]}
                    </Badge>
                  </div>
                  <p className="mt-0.5 truncate text-[11px] text-ink-3">
                    {n.courseId ? (courseName.get(n.courseId) ?? "General") : "General"} · {edited(n.updatedAt)}
                    {n.body && n.title.trim() && ` · ${htmlToText(n.body).replace(/\s+/g, " ").slice(0, 60)}`}
                  </p>
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card>
      )}

      {/* Editor */}
      {open ? (
        <NoteEditor
          key={open.id}
          note={open}
          courses={courses}
          canSave={canSave}
          status={status}
          error={error}
          onChange={(p, now) => change(open.id, p, now)}
          onBack={() => select(null)}
          onDelete={() => remove(open)}
        />
      ) : (
        <Card className="hidden min-h-64 items-center justify-center text-center text-sm text-ink-3 lg:flex">
          <div>
            <NotebookPen className="mx-auto mb-2 h-6 w-6" />
            {summaries ? "Elegí un bloque para leer o escribir su resumen." : "Elegí una nota o creá una nueva."}
          </div>
        </Card>
      )}
    </div>
  );
}

function NoteEditor({
  note,
  courses,
  canSave,
  status,
  error,
  onChange,
  onBack,
  onDelete,
}: {
  note: StudyNote;
  courses: CourseOpt[];
  canSave: boolean;
  status: "idle" | "saving" | "saved" | "error";
  error: string | null;
  onChange: (p: Patch, immediate?: boolean) => void;
  onBack: () => void;
  onDelete: () => void;
}) {
  const course = courses.find((c) => c.id === note.courseId);

  return (
    <Card className="min-w-0 p-4">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Button variant="ghost" size="sm" onClick={onBack} className="lg:hidden">
          <ArrowLeft className="h-3.5 w-3.5" /> Notas
        </Button>
        <span className="text-[11px] text-ink-3" aria-live="polite">
          {!canSave ? "Modo demo: no se guarda" : status === "saving" ? "Guardando…" : status === "saved" ? "Guardado" : ""}
        </span>
        {error && <span className="text-[11px] text-bad">{error}</span>}
        <div className="ml-auto flex items-center gap-1">
          {note.kind === "duda" && (
            <Button variant={note.resolved ? "outline" : "ghost"} size="sm" onClick={() => onChange({ resolved: !note.resolved }, true)} disabled={!canSave}>
              {note.resolved ? <CheckCircle2 className="h-3.5 w-3.5 text-good" /> : <Circle className="h-3.5 w-3.5" />}
              {note.resolved ? "Resuelta" : "Marcar resuelta"}
            </Button>
          )}
          <Button variant="ghost" size="icon" onClick={() => onChange({ pinned: !note.pinned }, true)} disabled={!canSave} aria-label={note.pinned ? "Desfijar" : "Fijar arriba"} title={note.pinned ? "Desfijar" : "Fijar arriba"}>
            {note.pinned ? <PinOff className="h-4 w-4" /> : <Pin className="h-4 w-4" />}
          </Button>
          {canSave && (
            <Button variant="ghost" size="icon" onClick={onDelete} aria-label="Borrar nota" title="Borrar nota">
              <Trash2 className="h-4 w-4 text-ink-3" />
            </Button>
          )}
        </div>
      </div>
      <div className="mb-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
        <Field label="Tipo">
          <Select aria-label="Tipo" value={note.kind} onChange={(e) => onChange({ kind: e.target.value as NoteKind }, true)} disabled={!canSave}>
            {NOTE_KINDS.map((k) => (
              <option key={k} value={k}>
                {NOTE_KIND_LABEL[k]}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Materia">
          <Select aria-label="Materia de la nota" value={note.courseId ?? ""} onChange={(e) => onChange({ courseId: e.target.value || null }, true)} disabled={!canSave}>
            <option value="">General</option>
            {courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Tema" className="col-span-2 sm:col-span-1">
          <Select aria-label="Tema de la nota" value={note.blockId ?? ""} onChange={(e) => onChange({ blockId: e.target.value || null }, true)} disabled={!canSave || !course}>
            <option value="">—</option>
            {course?.blocks.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <input
        value={note.title}
        onChange={(e) => onChange({ title: e.target.value })}
        readOnly={!canSave}
        maxLength={160}
        placeholder={note.kind === "duda" ? "¿Qué querés preguntar?" : "Título"}
        aria-label="Título"
        className="mb-2 w-full min-w-0 border-0 bg-transparent p-0 text-lg font-semibold text-ink placeholder:text-ink-3 focus:outline-none"
      />
      <RichEditor
        value={note.body}
        onChange={(html) => onChange({ body: html })}
        readOnly={!canSave}
        placeholder={
          note.kind === "duda"
            ? "Contexto: qué ejercicio, qué probaste, dónde te trabaste. Después anotá la respuesta de la tutoría."
            : note.kind === "formula"
              ? "Una fórmula o propiedad por línea. Usá x² y x₁ de la barra para exponentes y subíndices."
              : "Escribí acá. Se guarda solo."
        }
      />
      <p className={cn("mt-1 text-right text-[10px]", note.body.length > NOTE_BODY_MAX ? "text-bad" : "text-ink-3")}>
        {note.body.length > NOTE_BODY_MAX ? "La nota es demasiado larga para guardarse: partila en dos." : `${words(note.body)} palabras`}
      </p>
    </Card>
  );
}

export type SummaryCourse = { id: string; name: string; blocks: { id: string; name: string; groupName: string | null; status: BlockStatus; level: number }[] };

const STATUS_DOT: Record<BlockStatus, string> = { pendiente: "bg-border", en_curso: "bg-accent", aprobado: "bg-good" };

/**
 * Índice de resúmenes: cada materia con sus bloques (agrupados como en el curso) y, para cada uno,
 * su resumen o un botón para empezarlo. Arriba de todo, el resumen general de la materia.
 */
function SummaryIndex({
  courses,
  notes,
  openId,
  canSave,
  creating,
  error,
  initialCourse,
  hidden,
  onOpen,
  onCreate,
}: {
  courses: SummaryCourse[];
  notes: StudyNote[];
  openId: string | null;
  canSave: boolean;
  creating: boolean;
  error: string | null;
  initialCourse?: string;
  hidden: boolean;
  onOpen: (id: string) => void;
  onCreate: (preset: { courseId: string; blockId: string | null; title: string }) => void;
}) {
  const [courseId, setCourseId] = useState(courses.find((c) => c.id === initialCourse)?.id ?? courses[0]?.id ?? "");
  const course = courses.find((c) => c.id === courseId);
  const summaries = notes.filter((n) => n.kind === "resumen" && n.courseId === courseId).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const byBlock = new Map<string, StudyNote[]>();
  for (const n of summaries) {
    const k = n.blockId ?? "general";
    byBlock.set(k, [...(byBlock.get(k) ?? []), n]);
  }
  const done = course ? course.blocks.filter((b) => byBlock.has(b.id)).length : 0;
  const groups: { name: string | null; blocks: SummaryCourse["blocks"] }[] = [];
  for (const b of course?.blocks ?? []) {
    const last = groups.at(-1);
    if (last && last.name === b.groupName) last.blocks.push(b);
    else groups.push({ name: b.groupName, blocks: [b] });
  }

  const row = (key: string, title: string, blockId: string | null, sub?: React.ReactNode, dot?: string) => {
    const list = byBlock.get(key) ?? [];
    const first = list[0];
    return (
      <li key={key} className="flex items-center gap-2">
        {dot && <span className={cn("h-2 w-2 shrink-0 rounded-full", dot)} />}
        <button
          type="button"
          disabled={!first && (!canSave || creating)}
          onClick={() => (first ? onOpen(first.id) : onCreate({ courseId, blockId, title: blockId ? `${SUMMARY_PREFIX}${title}` : `Resumen general · ${course?.name ?? ""}` }))}
          className={cn(
            "min-w-0 flex-1 rounded-xl px-2 py-1.5 text-left hover:bg-surface-muted disabled:opacity-60",
            first && first.id === openId && "bg-accent-soft hover:bg-accent-soft",
          )}
        >
          <span className="block truncate text-sm">{title}</span>
          <span className="block truncate text-[11px] text-ink-3">
            {first ? (
              <>
                {list.length > 1 ? `${list.length} resúmenes · ` : ""}
                {words(first.body)} palabras · {edited(first.updatedAt)}
              </>
            ) : canSave ? (
              <span className="text-accent">+ Escribir resumen</span>
            ) : (
              "Sin resumen"
            )}
            {sub}
          </span>
        </button>
        {first && canSave && (
          <button
            type="button"
            title="Otro resumen para este bloque"
            aria-label={`Otro resumen para ${title}`}
            disabled={creating}
            onClick={() => onCreate({ courseId, blockId, title: blockId ? `${SUMMARY_PREFIX}${title}` : `Resumen general · ${course?.name ?? ""}` })}
            className="rounded p-1 text-ink-3 hover:bg-surface-muted"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
        )}
      </li>
    );
  };

  return (
    <Card className={cn("min-w-0 p-4", hidden && "hidden lg:block")}>
      {courses.length === 0 ? (
        <p className="py-8 text-center text-xs text-ink-3">Cargá tus cursos en Estudio para armar los resúmenes por bloque.</p>
      ) : (
        <>
          <div className="mb-3 flex flex-wrap gap-1" role="tablist" aria-label="Materia">
            {courses.map((c) => (
              <button
                key={c.id}
                type="button"
                role="tab"
                aria-selected={c.id === courseId}
                onClick={() => setCourseId(c.id)}
                className={cn("max-w-full truncate rounded-full px-3 py-1 text-xs", c.id === courseId ? "bg-ink text-white" : "bg-surface-muted text-ink-2 hover:bg-border")}
              >
                {c.name}
              </button>
            ))}
          </div>
          {course && (
            <>
              <div className="mb-3">
                <div className="mb-1 flex justify-between text-[11px] text-ink-3">
                  <span>Bloques con resumen</span>
                  <span className="num">
                    {done}/{course.blocks.length}
                  </span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-surface-muted">
                  <div className="h-full rounded-full bg-accent" style={{ width: `${course.blocks.length ? (done / course.blocks.length) * 100 : 0}%` }} />
                </div>
              </div>
              {error && <p className="mb-2 text-xs text-bad">{error}</p>}
              <ul className="-mx-1 mb-2">{row("general", "Resumen general de la materia", null)}</ul>
              {groups.map((g, i) => (
                <section key={`${g.name}-${i}`} className="mt-2">
                  {g.name && <h3 className="mb-0.5 px-1 text-[11px] font-semibold uppercase tracking-wide text-ink-3">{g.name}</h3>}
                  <ul className="-mx-1">
                    {g.blocks.map((b) => row(b.id, b.name, b.id, null, STATUS_DOT[b.status]))}
                  </ul>
                </section>
              ))}
              <p className="mt-3 flex flex-wrap gap-3 text-[10px] text-ink-3">
                <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-good" /> aprobado</span>
                <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-accent" /> en curso</span>
                <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-border" /> pendiente</span>
              </p>
            </>
          )}
        </>
      )}
    </Card>
  );
}
