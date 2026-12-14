"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { MapPin, Pencil, Plus, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input, Select } from "@/components/ui/input";
import { send } from "@/lib/client-api";
import {
  CLASS_KINDS,
  CLASS_KIND_LABEL,
  PLAN_SUBJECTS,
  WEEKDAY_LABEL,
  classClashes,
  classHours,
  subjectName,
  type ClassKind,
  type StudyClass,
} from "@/lib/study/career";
import { shortDate } from "../format";

/**
 * Horario de cursada: clases semanales (día, horario y aula). Aparecen en Organizar → Semana y en
 * la agenda del inicio.
 */
export function ClassSchedule({ classes, suggested, canSave }: { classes: StudyClass[]; suggested: string[]; canSave: boolean }) {
  const [editing, setEditing] = useState<StudyClass | null>(null);
  const [adding, setAdding] = useState(false);
  const clashes = classClashes(classes);
  const clashIds = new Set(clashes.flat().map((k) => k.id));
  const days = [1, 2, 3, 4, 5, 6, 7].map((w) => ({ w, list: classes.filter((k) => k.weekday === w) })).filter((d) => d.list.length);

  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>Horarios de cursada</CardTitle>
          <CardDescription>Cargá la comisión de cada materia: se ven en Semana y en la agenda del inicio.</CardDescription>
        </div>
        {canSave && (
          <Button size="sm" variant="outline" onClick={() => setAdding(true)}>
            <Plus className="h-3.5 w-3.5" /> Clase
          </Button>
        )}
      </CardHeader>
      {days.length === 0 ? (
        <p className="text-xs text-ink-3">
          Todavía no cargaste horarios. Los de 2027 salen cerca de marzo: el Depto. de Matemática publica un PDF por cuatrimestre y las del DIEC suelen aparecer en Moodle o en la inscripción.
        </p>
      ) : (
        <div className="space-y-3">
          {days.map(({ w, list }) => (
            <div key={w}>
              <p className="mb-1 text-[11px] font-medium uppercase tracking-wide text-ink-3">{WEEKDAY_LABEL[w]}</p>
              <ul className="divide-y divide-border">
                {list.map((k) => (
                  <li key={k.id} className="flex items-center gap-2 py-2">
                    <span className="num w-24 shrink-0 text-xs">{classHours(k)}</span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm">{k.title}</p>
                      <p className="flex flex-wrap items-center gap-1.5 text-[11px] text-ink-3">
                        <span>{CLASS_KIND_LABEL[k.kind]}</span>
                        {k.place && (
                          <span className="inline-flex items-center gap-0.5">
                            <MapPin className="h-3 w-3" />
                            {k.place}
                          </span>
                        )}
                        {(k.startsOn || k.endsOn) && (
                          <span>
                            {k.startsOn ? shortDate(k.startsOn) : "…"} a {k.endsOn ? shortDate(k.endsOn) : "…"}
                          </span>
                        )}
                        {clashIds.has(k.id) && <Badge tone="warn">Se pisa con otra</Badge>}
                      </p>
                    </div>
                    {canSave && (
                      <Button size="sm" variant="ghost" aria-label="Editar" onClick={() => setEditing(k)} className="px-2">
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
      {(adding || editing) && <ClassDialog item={editing} suggested={suggested} onClose={() => (setAdding(false), setEditing(null))} />}
    </Card>
  );
}

function ClassDialog({ item, suggested, onClose }: { item: StudyClass | null; suggested: string[]; onClose: () => void }) {
  const router = useRouter();
  const [subjectCode, setSubjectCode] = useState(item?.subjectCode ?? suggested[0] ?? "");
  const [title, setTitle] = useState(item?.title ?? (suggested[0] ? subjectName(suggested[0]) : ""));
  const [kind, setKind] = useState<ClassKind>(item?.kind ?? "teorico_practica");
  const [weekday, setWeekday] = useState(item?.weekday ?? 1);
  const [startTime, setStart] = useState(item?.startTime ?? "18:00");
  const [endTime, setEnd] = useState(item?.endTime ?? "20:00");
  const [place, setPlace] = useState(item?.place ?? "");
  const [startsOn, setStartsOn] = useState(item?.startsOn ?? "");
  const [endsOn, setEndsOn] = useState(item?.endsOn ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Materias para elegir: primero las sugeridas (cursando o que ya podés cursar), después el resto.
  const rest = PLAN_SUBJECTS.filter((s) => !suggested.includes(s.code) && !s.code.startsWith("ATI"));

  function pickSubject(code: string) {
    setSubjectCode(code);
    if (code) setTitle(subjectName(code));
  }

  async function save() {
    setBusy(true);
    setError(null);
    const body = {
      subjectCode: subjectCode || null,
      title: title.trim(),
      kind,
      weekday,
      startTime,
      endTime,
      place: place.trim() || null,
      startsOn: startsOn || null,
      endsOn: endsOn || null,
    };
    const r = item ? await send(`/api/study/classes/${item.id}`, "PATCH", body) : await send("/api/study/classes", "POST", body);
    setBusy(false);
    if (!r.ok) return setError(r.error);
    onClose();
    router.refresh();
  }

  async function remove() {
    if (!item) return;
    setBusy(true);
    const r = await send(`/api/study/classes/${item.id}`, "DELETE");
    setBusy(false);
    if (!r.ok) return setError(r.error);
    onClose();
    router.refresh();
  }

  return (
    <Dialog title={item ? "Editar clase" : "Nueva clase"} onClose={onClose}>
      <div className="grid gap-3">
        <Field label="Materia">
          <Select value={subjectCode} onChange={(e) => pickSubject(e.target.value)}>
            <option value="">Otra (escribí el nombre)</option>
            {suggested.length > 0 && (
              <optgroup label="Este cuatrimestre">
                {suggested.map((c) => (
                  <option key={c} value={c}>
                    {subjectName(c)}
                  </option>
                ))}
              </optgroup>
            )}
            <optgroup label="Resto del plan">
              {rest.map((s) => (
                <option key={s.code} value={s.code}>
                  {s.name}
                </option>
              ))}
            </optgroup>
          </Select>
        </Field>
        <Field label="Nombre">
          <Input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Día">
            <Select value={weekday} onChange={(e) => setWeekday(Number(e.target.value))}>
              {[1, 2, 3, 4, 5, 6, 7].map((w) => (
                <option key={w} value={w}>
                  {WEEKDAY_LABEL[w]}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Tipo">
            <Select value={kind} onChange={(e) => setKind(e.target.value as ClassKind)}>
              {CLASS_KINDS.map((k) => (
                <option key={k} value={k}>
                  {CLASS_KIND_LABEL[k]}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Desde">
            <Input type="time" value={startTime} onChange={(e) => setStart(e.target.value)} />
          </Field>
          <Field label="Hasta">
            <Input type="time" value={endTime} onChange={(e) => setEnd(e.target.value)} />
          </Field>
        </div>
        <Field label="Aula (opcional)">
          <Input value={place} onChange={(e) => setPlace(e.target.value)} maxLength={120} placeholder="Aula 25, Palihue" />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Empieza (opcional)">
            <Input type="date" value={startsOn} onChange={(e) => setStartsOn(e.target.value)} />
          </Field>
          <Field label="Termina (opcional)">
            <Input type="date" value={endsOn} min={startsOn || undefined} onChange={(e) => setEndsOn(e.target.value)} />
          </Field>
        </div>
        <p className="text-[11px] text-ink-3">Sin fechas, la clase se repite todas las semanas hasta que la borres.</p>
      </div>
      {error && <p className="mt-3 text-xs text-bad">{error}</p>}
      <div className="mt-5 flex items-center gap-2">
        <Button disabled={busy || !title.trim()} onClick={save}>
          {item ? "Guardar" : "Agregar"}
        </Button>
        {item && (
          <Button variant="ghost" disabled={busy} onClick={remove} className="ml-auto text-bad">
            <Trash2 className="h-3.5 w-3.5" /> Borrar
          </Button>
        )}
      </div>
    </Dialog>
  );
}
