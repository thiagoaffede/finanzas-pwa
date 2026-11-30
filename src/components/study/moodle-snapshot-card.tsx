"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { send } from "@/lib/client-api";
import { shortDate } from "./format";

type Result = { coursesCreated: number; blocksUpdated: number; blocksAdded: number; eventsAdded: number; notesAdded: number };

/** Ofrece aplicar lo que se leyó del aula virtual (una vez; después desaparece). */
export function MoodleSnapshotCard({ takenOn, items }: { takenOn: string; items: string[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function apply() {
    setBusy(true);
    setError(null);
    const r = await send<Result>("/api/study/moodle-snapshot", "POST");
    setBusy(false);
    if (!r.ok) return setError(r.error);
    router.refresh();
  }

  return (
    <Card className="border-accent/40 bg-accent-soft/40">
      <CardHeader>
        <div>
          <CardTitle>Datos del aula virtual ({shortDate(takenOn)})</CardTitle>
          <CardDescription>Lo que había en Moodle para tus dos cursos. No pisa lo que marcaste a mano: solo suma.</CardDescription>
        </div>
      </CardHeader>
      <ul className="mb-4 list-disc space-y-1 pl-5 text-xs text-ink-2">
        {items.map((i) => (
          <li key={i}>{i}</li>
        ))}
      </ul>
      <Button size="sm" onClick={apply} disabled={busy}>
        <RefreshCw className={`h-3.5 w-3.5 ${busy ? "animate-spin" : ""}`} /> {busy ? "Aplicando…" : "Aplicar"}
      </Button>
      {error && <p className="mt-2 text-xs text-bad">{error}</p>}
    </Card>
  );
}
