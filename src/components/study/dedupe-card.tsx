"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CopyX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { send } from "@/lib/client-api";

export type DuplicateSummary = { courses: number; blocks: number; events: number; notes: number; tasks: number; mistakes: number; total: number };

const LABELS: [keyof DuplicateSummary, string, string][] = [
  ["courses", "materia repetida", "materias repetidas"],
  ["blocks", "tema repetido", "temas repetidos"],
  ["events", "fecha repetida", "fechas repetidas"],
  ["notes", "nota repetida", "notas repetidas"],
  ["tasks", "tarea repetida", "tareas repetidas"],
  ["mistakes", "error repetido", "errores repetidos"],
];

/** Aparece solo si hay cosas repetidas en Estudio, con un botón para juntarlas. */
export function DedupeCard({ summary }: { summary: DuplicateSummary }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const items = LABELS.filter(([k]) => summary[k] > 0).map(([k, one, many]) => `${summary[k]} ${summary[k] === 1 ? one : many}`);

  async function clean() {
    setBusy(true);
    setError(null);
    const r = await send<DuplicateSummary>("/api/study/dedupe", "POST");
    setBusy(false);
    if (!r.ok) return setError(r.error);
    router.refresh();
  }

  return (
    <Card className="border-warn/40 bg-warn/5">
      <CardHeader>
        <div>
          <CardTitle>Hay cosas repetidas</CardTitle>
          <CardDescription>
            {items.join(", ")}. Se juntan en una sola sin perder lo que marcaste: queda el mejor estado y nivel de cada tema, y tus notas, tareas y sesiones pasan a lo que queda.
          </CardDescription>
        </div>
      </CardHeader>
      <Button size="sm" onClick={clean} disabled={busy}>
        <CopyX className="h-3.5 w-3.5" /> {busy ? "Limpiando…" : "Limpiar repetidos"}
      </Button>
      {error && <p className="mt-2 text-xs text-bad">{error}</p>}
    </Card>
  );
}
