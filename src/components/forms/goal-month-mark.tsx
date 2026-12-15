"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Segmented } from "@/components/ui/segmented";
import { send } from "@/lib/client-api";
import { toast } from "@/lib/ui/toast";

type Mark = "pending" | "done" | "skip";

/**
 * El aporte de este mes de un objetivo: "Voy a aportar" (se resta como pendiente),
 * "Ya aporté" (ya está hecho, no se resta) o "Este mes no" (este mes no se aporta).
 */
export function GoalMonthMark({
  goalId,
  month,
  monthName,
  mark,
  pendingText,
  canSave,
}: {
  goalId: string;
  month: string;
  /** "diciembre" */
  monthName: string;
  mark: "done" | "skip" | null;
  /** Qué pasa con el aporte si queda como "voy a aportar" (cuánto falta y de qué plata sale). */
  pendingText: string;
  canSave: boolean;
}) {
  const router = useRouter();
  const [value, setValue] = useState<Mark>(mark ?? "pending");
  const [busy, setBusy] = useState(false);

  async function change(v: Mark) {
    if (v === value || busy) return;
    const prev = value;
    setValue(v);
    setBusy(true);
    const r = await send(`/api/goals/${goalId}`, "PATCH", { markMonth: { month, mark: v === "pending" ? null : v } });
    setBusy(false);
    if (!r.ok) {
      setValue(prev);
      return toast(r.error);
    }
    router.refresh();
  }

  const hint =
    value === "done"
      ? `Ya está hecho: no lo resto de tu plata. Para que sume a lo ahorrado, cargalo con "Aportar".`
      : value === "skip"
        ? `En ${monthName} no lo resto ni en "Cuánto podés gastar" ni en el flujo de caja. El mes que viene vuelve a contar.`
        : pendingText;

  return (
    <div className="mt-4 rounded-xl border border-border p-3">
      <p className="mb-2 text-xs font-medium text-ink-3">Aporte de {monthName}</p>
      {canSave ? (
        <Segmented<Mark>
          label={`Aporte de ${monthName}`}
          size="sm"
          value={value}
          onChange={change}
          options={[
            { value: "pending", label: "Voy a aportar" },
            { value: "done", label: "Ya aporté" },
            { value: "skip", label: "Este mes no" },
          ]}
        />
      ) : null}
      <p className="mt-2 text-xs text-ink-2">{hint}</p>
    </div>
  );
}
