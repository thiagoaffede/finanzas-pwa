"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { FileText, Lock } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Select } from "@/components/ui/input";
import { send } from "@/lib/client-api";
import { cn } from "@/lib/utils";
import {
  SUBJECT_STATUSES,
  SUBJECT_STATUS_LABEL,
  TERM_LABEL,
  careerSummary,
  subjectName,
  type Availability,
  type Statuses,
  type SubjectState,
  type SubjectStatus,
  type Term,
} from "@/lib/study/career";

const AVAIL: Record<Availability, { label: string; tone: "good" | "accent" | "warn" | "neutral" }> = {
  aprobada: { label: "Aprobada", tone: "good" },
  cursada: { label: "Falta el final", tone: "warn" },
  cursando: { label: "Cursando", tone: "accent" },
  puede_cursar: { label: "Ya la podés cursar", tone: "accent" },
  bloqueada: { label: "Bloqueada", tone: "neutral" },
};

const YEAR_LABEL = ["Nivelación (ATI)", "Primer año", "Segundo año", "Tercer año"];
const TERMS: Term[] = ["anual", "1c", "2c"];

/** Plan de la carrera: cada materia con su estado, lo que falta para cursarla o rendirla y el programa. */
export function CareerPlan({ statuses: initial, canSave }: { statuses: Statuses; canSave: boolean }) {
  const router = useRouter();
  const [statuses, setStatuses] = useState(initial);
  const [seen, setSeen] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  if (seen !== initial) {
    setSeen(initial);
    setStatuses(initial);
  }
  const summary = careerSummary(statuses);

  async function setStatus(code: string, status: SubjectStatus) {
    const before = statuses[code];
    setStatuses((s) => ({ ...s, [code]: status }));
    setError(null);
    const r = await send(`/api/study/subjects/${encodeURIComponent(code)}`, "PUT", { status });
    if (!r.ok) {
      setStatuses((s) => ({ ...s, [code]: before }));
      return setError(r.error);
    }
    router.refresh();
  }

  const core = summary.states.filter((s) => !s.subject.group);
  const optativas = summary.states.filter((s) => s.subject.group === "optativa");
  const ingles = summary.states.filter((s) => s.subject.group === "ingles");
  const pct = summary.total ? Math.round((summary.approved / summary.total) * 100) : 0;

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Cómo vas</CardTitle>
            <CardDescription>
              <strong className="font-medium text-ink">
                {summary.approved} de {summary.total}
              </strong>{" "}
              materias aprobadas{summary.cursando.length > 0 && ` · cursando ${summary.cursando.length}`}
            </CardDescription>
          </div>
          <span className="num text-lg font-semibold">{pct}%</span>
        </CardHeader>
        <div className="h-2 overflow-hidden rounded-full bg-ink/[0.06]">
          <div className="h-full rounded-full bg-accent" style={{ width: `${pct}%` }} />
        </div>
        {summary.canTake.length > 0 && (
          <div className="mt-4">
            <p className="mb-1.5 text-xs font-medium text-ink-2">Ya las podés cursar</p>
            <div className="flex flex-wrap gap-1.5">
              {summary.canTake.map((s) => (
                <span key={s.subject.code} className="rounded-full bg-accent-soft px-2.5 py-1 text-[11px] text-accent">
                  {s.subject.name} <span className="opacity-70">· {TERM_LABEL[s.subject.term].replace(" cuatrimestre", " cuat.")}</span>
                </span>
              ))}
            </div>
          </div>
        )}
        {error && <p className="mt-3 text-xs text-bad">{error}</p>}
      </Card>

      {[0, 1, 2, 3].map((year) => {
        const list = core.filter((s) => s.subject.year === year);
        return (
          <Card key={year}>
            <CardHeader>
              <CardTitle>{YEAR_LABEL[year]}</CardTitle>
            </CardHeader>
            <div className="space-y-4">
              {TERMS.map((term) => {
                const rows = list.filter((s) => s.subject.term === term);
                if (!rows.length) return null;
                return (
                  <div key={term}>
                    {year > 0 && <p className="mb-1 text-[11px] font-medium uppercase tracking-wide text-ink-3">{TERM_LABEL[term]}</p>}
                    <ul className="divide-y divide-border">
                      {rows.map((s) => (
                        <SubjectRow key={s.subject.code} state={s} onChange={setStatus} canSave={canSave} />
                      ))}
                    </ul>
                  </div>
                );
              })}
              {year === 2 && <p className="text-xs text-ink-3">+ Optativa I (2do cuatrimestre): elegila de la lista de optativas.</p>}
              {year === 3 && <p className="text-xs text-ink-3">+ Optativa II (1er cuatrimestre).</p>}
            </div>
          </Card>
        );
      })}

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Optativas</CardTitle>
            <CardDescription>Hacés dos de estas.</CardDescription>
          </div>
        </CardHeader>
        <ul className="divide-y divide-border">
          {optativas.map((s) => (
            <SubjectRow key={s.subject.code} state={s} onChange={setStatus} canSave={canSave} />
          ))}
        </ul>
      </Card>

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Inglés</CardTitle>
            <CardDescription>Requisito para recibirte.</CardDescription>
          </div>
        </CardHeader>
        <ul className="divide-y divide-border">
          {ingles.map((s) => (
            <SubjectRow key={s.subject.code} state={s} onChange={setStatus} canSave={canSave} />
          ))}
        </ul>
      </Card>
    </div>
  );
}

function SubjectRow({ state, onChange, canSave }: { state: SubjectState; onChange: (code: string, s: SubjectStatus) => void; canSave: boolean }) {
  const { subject, status, availability, missing } = state;
  const avail = AVAIL[availability];
  const reqs = subject.cursar.length ? subject.cursar.map((r) => `${subjectName(r.code)} (${r.need})`).join(", ") : null;
  return (
    <li className="flex flex-col gap-2 py-2.5 sm:flex-row sm:items-center">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className={cn("text-sm font-medium", availability === "bloqueada" && "text-ink-2")}>{subject.name}</span>
          {!subject.code.startsWith("ATI") && <span className="text-[11px] text-ink-3">{subject.code}</span>}
          {availability === "bloqueada" ? <Lock className="h-3 w-3 text-ink-3" aria-label="Bloqueada" /> : <Badge tone={avail.tone}>{avail.label}</Badge>}
        </div>
        {(subject.hours || ((reqs || subject.minApproved) && !missing.length)) && (
          <p className="mt-0.5 text-[11px] text-ink-3">
            {[subject.hours ? `${subject.hours} h` : null, !missing.length && reqs ? `Pide: ${reqs}` : null, !missing.length && subject.minApproved ? `Pide ${subject.minApproved} materias aprobadas` : null]
              .filter(Boolean)
              .join(" · ")}
          </p>
        )}
        {missing.length > 0 && (
          <p className="mt-0.5 text-[11px] text-warn">
            {availability === "cursada" ? "Para rendir te falta" : "Te falta"}: {missing.join(", ")}
          </p>
        )}
      </div>
      <div className="flex shrink-0 items-center gap-2">
        {subject.programUrl && (
          <a href={subject.programUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-accent hover:bg-accent-soft">
            <FileText className="h-3.5 w-3.5" /> Programa
          </a>
        )}
        <Select
          value={status}
          disabled={!canSave}
          onChange={(e) => onChange(subject.code, e.target.value as SubjectStatus)}
          aria-label={`Estado de ${subject.name}`}
          className="h-8 w-32 text-xs"
        >
          {SUBJECT_STATUSES.map((s) => (
            <option key={s} value={s}>
              {SUBJECT_STATUS_LABEL[s]}
            </option>
          ))}
        </Select>
      </div>
    </li>
  );
}
