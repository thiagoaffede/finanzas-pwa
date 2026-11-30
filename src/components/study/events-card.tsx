"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, ExternalLink, MapPin, Plus, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input, Select } from "@/components/ui/input";
import { send } from "@/lib/client-api";
import { diffDays } from "@/lib/finance/dates";
import { EVENT_KIND_LABEL, EVENT_KINDS, isAttendable, type EventKind, type ExamResult, type StudyEvent } from "@/lib/study/types";
import { cn } from "@/lib/utils";
import type { ISODate } from "@/types/finance";
import { relativeDays, shortDate } from "./format";

const KIND_TONE: Record<EventKind, "bad" | "accent" | "warn" | "neutral" | "good"> = {
  examen: "bad",
  tramite: "warn",
  entrega: "warn",
  autoevaluacion: "accent",
  consulta: "good",
  otro: "neutral",
};

const RESULT_LABEL: Record<ExamResult, string> = { aprobado: "Aprobado", desaprobado: "Desaprobado", ausente: "Ausente" };

type CourseOpt = { id: string; name: string };

/**
 * Próximas fechas: examen, trámites, consultas, autoevaluaciones. Y los exámenes pasados sin resultado.
 * Exámenes, consultas y "otros" se tildan con "Voy": solo esos van al tablero, a los avisos y al ritmo.
 */
export function EventsCard({ events: initial, courses, today, canSave }: { events: StudyEvent[]; courses: CourseOpt[]; today: ISODate; canSave: boolean }) {
  const router = useRouter();
  const [editing, setEditing] = useState<StudyEvent | null>(null);
  const [adding, setAdding] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [onlyMine, setOnlyMine] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Tildes optimistas: se descartan cuando la página trae datos nuevos.
  const [events, setEvents] = useState(initial);
  const [seen, setSeen] = useState(initial);
  if (seen !== initial) {
    setSeen(initial);
    setEvents(initial);
  }
  const names = new Map(courses.map((c) => [c.id, c.name]));

  async function toggleAttending(e: StudyEvent) {
    const attending = !e.attending;
    setEvents((list) => list.map((x) => (x.id === e.id ? { ...x, attending } : x)));
    setError(null);
    const r = await send(`/api/study/events/${e.id}`, "PATCH", { attending });
    if (!r.ok) {
      setEvents((list) => list.map((x) => (x.id === e.id ? { ...x, attending: e.attending } : x)));
      return setError(r.error);
    }
    router.refresh();
  }

  const pendingResult = events.filter((e) => e.kind === "examen" && e.attending && !e.result && e.date < today);
  const upcomingAll = events.filter((e) => (e.endDate ?? e.date) >= today).sort((a, b) => a.date.localeCompare(b.date) || (a.time ?? "").localeCompare(b.time ?? ""));
  const pendingChoice = upcomingAll.filter((e) => isAttendable(e) && !e.attending).length;
  const upcoming = onlyMine ? upcomingAll.filter((e) => !isAttendable(e) || e.attending) : upcomingAll;
  const shown = showAll ? upcoming : upcoming.slice(0, 8);

  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>Próximas fechas</CardTitle>
          <CardDescription>
            {upcomingAll.length
              ? "Tildá “Voy” en los exámenes y consultas a los que vas: solo esos aparecen en el tablero y en los avisos. Los trámites cuentan siempre."
              : "No hay fechas cargadas para adelante."}
          </CardDescription>
        </div>
        {canSave && (
          <Button variant="outline" size="sm" onClick={() => setAdding(true)}>
            <Plus className="h-3.5 w-3.5" /> Fecha
          </Button>
        )}
      </CardHeader>

      {pendingChoice > 0 && (
        <div className="mb-3 flex gap-1 rounded-xl bg-surface-muted p-1 text-xs" role="tablist" aria-label="Qué fechas mostrar">
          {[
            { id: false, label: "Todas" },
            { id: true, label: "Solo a las que voy" },
          ].map((o) => (
            <button
              key={o.label}
              type="button"
              role="tab"
              aria-selected={onlyMine === o.id}
              onClick={() => setOnlyMine(o.id)}
              className={cn("flex-1 rounded-lg px-3 py-1.5 font-medium", onlyMine === o.id ? "bg-surface text-ink shadow-sm" : "text-ink-3")}
            >
              {o.label}
            </button>
          ))}
        </div>
      )}
      {error && <p className="mb-2 text-xs text-bad">{error}</p>}

      {pendingResult.length > 0 && (
        <div className="mb-3 space-y-2">
          {pendingResult.map((e) => (
            <ResultPrompt key={e.id} event={e} canSave={canSave} />
          ))}
        </div>
      )}

      <ul className="divide-y divide-border">
        {shown.map((e) => {
          const ongoing = e.date < today;
          const d = diffDays(today, e.date);
          const course = e.courseId ? names.get(e.courseId) : null;
          const optional = isAttendable(e);
          const skipped = optional && !e.attending;
          return (
            <li key={e.id} className="flex items-start gap-2">
              <div className={cn("min-w-0 flex-1", skipped && "opacity-55")}>
              <button type="button" className="flex w-full items-start gap-3 py-2.5 text-left disabled:cursor-default" disabled={!canSave} onClick={() => setEditing(e)}>
                <div className="w-14 shrink-0 text-center">
                  <p className="text-[11px] uppercase text-ink-3">{shortDate(e.date).split(" ")[0]}</p>
                  <p className="num text-sm font-semibold">{shortDate(e.date).split(" ")[1]}</p>
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium leading-snug">{e.title}</p>
                  <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-ink-3">
                    <Badge tone={KIND_TONE[e.kind]}>{EVENT_KIND_LABEL[e.kind]}</Badge>
                    {course && !e.title.includes(course) && <span>{course}</span>}
                    {e.time && <span>{e.time} h</span>}
                    {e.endDate && <span>hasta el {shortDate(e.endDate)}</span>}
                    {e.place && (
                      <span className="inline-flex items-center gap-0.5">
                        <MapPin className="h-3 w-3" />
                        {e.place}
                      </span>
                    )}
                    {e.source === "moodle" && <span>Moodle</span>}
                  </p>
                </div>
                <span className={`shrink-0 text-[11px] ${d <= 1 && !ongoing ? "font-medium text-bad" : "text-ink-3"}`}>{ongoing ? "en curso" : relativeDays(today, e.date)}</span>
              </button>
              {e.link && (
                <a href={e.link} target="_blank" rel="noreferrer" className="-mt-1 mb-2 ml-[4.25rem] inline-flex items-center gap-1 text-[11px] text-accent">
                  <ExternalLink className="h-3 w-3" /> Abrir link
                </a>
              )}
              </div>
              {optional && (
                <button
                  type="button"
                  disabled={!canSave}
                  aria-pressed={e.attending}
                  aria-label={e.attending ? `Voy a ${e.title}. Tocá para sacarlo` : `No voy a ${e.title}. Tocá si vas`}
                  onClick={() => toggleAttending(e)}
                  className={cn(
                    "mt-2 inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border px-2 text-[11px] font-medium disabled:cursor-default",
                    e.attending ? "border-good bg-good-soft text-good" : "border-border text-ink-3 hover:bg-surface-muted",
                  )}
                >
                  <span className={cn("flex h-3.5 w-3.5 items-center justify-center rounded border", e.attending ? "border-good bg-good text-white" : "border-ink-3/60")}>
                    {e.attending && <Check className="h-2.5 w-2.5" strokeWidth={3} />}
                  </span>
                  Voy
                </button>
              )}
            </li>
          );
        })}
      </ul>
      {upcoming.length > shown.length && (
        <Button variant="ghost" size="sm" className="mt-2" onClick={() => setShowAll(true)}>
          Ver las {upcoming.length} fechas
        </Button>
      )}
      {editing && <EventEditor event={editing} courses={courses} onClose={() => setEditing(null)} />}
      {adding && <EventEditor courses={courses} onClose={() => setAdding(false)} />}
    </Card>
  );
}

function ResultPrompt({ event, canSave }: { event: StudyEvent; canSave: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  if (!canSave) return null;
  async function set(result: ExamResult) {
    setBusy(true);
    await send(`/api/study/events/${event.id}`, "PATCH", { result });
    setBusy(false);
    router.refresh();
  }
  return (
    <div className="rounded-xl border border-accent/30 bg-accent-soft/40 p-3 text-xs">
      <p className="mb-2">
        ¿Cómo te fue en <strong className="font-medium">{event.title}</strong> ({shortDate(event.date)})?
      </p>
      <div className="flex flex-wrap gap-2">
        {(Object.keys(RESULT_LABEL) as ExamResult[]).map((r) => (
          <Button key={r} size="sm" variant={r === "aprobado" ? "default" : "outline"} disabled={busy} onClick={() => set(r)}>
            {RESULT_LABEL[r]}
          </Button>
        ))}
      </div>
      <p className="mt-2 text-ink-3">Si no salió, cargá la próxima fecha con “+ Fecha”.</p>
    </div>
  );
}

function EventEditor({ event, courses, onClose }: { event?: StudyEvent; courses: CourseOpt[]; onClose: () => void }) {
  const router = useRouter();
  const [kind, setKind] = useState<EventKind>(event?.kind ?? "examen");
  const [title, setTitle] = useState(event?.title ?? "");
  const [courseId, setCourseId] = useState(event?.courseId ?? "");
  const [date, setDate] = useState(event?.date ?? "");
  const [endDate, setEndDate] = useState(event?.endDate ?? "");
  const [time, setTime] = useState(event?.time ?? "");
  const [place, setPlace] = useState(event?.place ?? "");
  const [link, setLink] = useState(event?.link ?? "");
  const [notes, setNotes] = useState(event?.notes ?? "");
  const [result, setResult] = useState<ExamResult | "">(event?.result ?? "");
  const [attending, setAttending] = useState(event?.attending ?? true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    const t = title.trim() || (kind === "examen" && courseId ? `Examen ${courses.find((c) => c.id === courseId)?.name ?? ""}`.trim() : "");
    if (!t || !date) return setError("Poné un título y una fecha.");
    if (link && !/^https?:\/\//i.test(link.trim())) return setError("El link tiene que empezar con https://");
    setBusy(true);
    setError(null);
    const body = {
      kind,
      title: t,
      courseId: courseId || null,
      date,
      endDate: endDate || null,
      time: time || null,
      place: place.trim() || null,
      link: link.trim() || null,
      notes: notes.trim() || null,
      attending,
      ...(event ? { result: kind === "examen" && result ? result : null } : {}),
    };
    const r = event ? await send(`/api/study/events/${event.id}`, "PATCH", body) : await send("/api/study/events", "POST", body);
    setBusy(false);
    if (!r.ok) return setError(r.error);
    onClose();
    router.refresh();
  }

  async function remove() {
    if (!event || !window.confirm(`¿Borrar "${event.title}"?`)) return;
    setBusy(true);
    const r = await send(`/api/study/events/${event.id}`, "DELETE");
    setBusy(false);
    if (!r.ok) return setError(r.error);
    onClose();
    router.refresh();
  }

  return (
    <Dialog title={event ? "Editar fecha" : "Nueva fecha"} onClose={onClose}>
      <div className="grid gap-3">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Tipo">
            <Select value={kind} onChange={(e) => setKind(e.target.value as EventKind)}>
              {EVENT_KINDS.map((k) => (
                <option key={k} value={k}>
                  {EVENT_KIND_LABEL[k]}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Curso">
            <Select value={courseId} onChange={(e) => setCourseId(e.target.value)}>
              <option value="">General</option>
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <Field label="Título">
          <Input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={160} placeholder={kind === "examen" ? "Examen ATI Matemática" : ""} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Fecha">
            <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <Field label="Hora (opcional)">
            <Input type="time" value={time} onChange={(e) => setTime(e.target.value)} />
          </Field>
        </div>
        <Field label="Hasta (si dura varios días)">
          <Input type="date" value={endDate} min={date || undefined} onChange={(e) => setEndDate(e.target.value)} />
        </Field>
        <Field label="Lugar o aula (opcional)">
          <Input value={place} onChange={(e) => setPlace(e.target.value)} maxLength={160} />
        </Field>
        <Field label="Link (opcional)" hint="Videoconferencia, formulario de inscripción, etc.">
          <Input type="url" inputMode="url" value={link} onChange={(e) => setLink(e.target.value)} maxLength={500} placeholder="https://" />
        </Field>
        <Field label="Notas (opcional)">
          <Input value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={1000} />
        </Field>
        {isAttendable({ kind }) && (
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" className="h-4 w-4 accent-[var(--color-good)]" checked={attending} onChange={(e) => setAttending(e.target.checked)} />
            Voy (aparece en el tablero, los avisos y el ritmo)
          </label>
        )}
        {event && kind === "examen" && (
          <Field label="Resultado">
            <Select value={result} onChange={(e) => setResult(e.target.value as ExamResult | "")}>
              <option value="">Todavía no</option>
              {(Object.keys(RESULT_LABEL) as ExamResult[]).map((r) => (
                <option key={r} value={r}>
                  {RESULT_LABEL[r]}
                </option>
              ))}
            </Select>
          </Field>
        )}
        {event?.source === "moodle" && <p className="text-[11px] text-ink-3">Viene de Moodle: si cambia allá, se actualizan el título y la fecha.</p>}
      </div>
      {error && <p className="mt-3 text-xs text-bad">{error}</p>}
      <div className="mt-5 flex items-center gap-2">
        <Button disabled={busy} onClick={save}>
          {event ? "Guardar" : "Agregar"}
        </Button>
        {event && (
          <Button variant="ghost" disabled={busy} onClick={remove} className="ml-auto text-bad">
            <Trash2 className="h-3.5 w-3.5" /> Borrar
          </Button>
        )}
      </div>
    </Dialog>
  );
}
