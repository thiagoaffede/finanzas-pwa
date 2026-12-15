"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { MoneyInput } from "@/components/forms/money-input";
import { send } from "@/lib/client-api";
import { toast } from "@/lib/ui/toast";
import { formatARS } from "@/lib/finance/money";

/**
 * Cuánto pensás gastar por mes en el día a día, para proyectar los meses que vienen.
 * Sin cargarlo, la proyección usa lo que venís gastando (un mes de muchos gastos la infla).
 */
const MONTHS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

export function PlannedSpend({
  plannedCents,
  observedCents,
  canSave,
  thisMonth,
}: {
  plannedCents: number | null;
  observedCents: number;
  canSave: boolean;
  /** Cómo se estima lo que queda del mes en curso. */
  thisMonth?: { month: string; spentCents: number; paceCents: number; restCents: number };
}) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(plannedCents ?? 0);
  const [busy, setBusy] = useState(false);

  async function save(next: number | null) {
    setBusy(true);
    const r = await send("/api/settings", "PUT", { plannedVariableCents: next });
    setBusy(false);
    if (!r.ok) return toast(r.error, "bad");
    toast(next === null ? "Vuelvo a usar lo que venís gastando" : "Gasto previsto guardado");
    setEditing(false);
    router.refresh();
  }

  return (
    <div className="mt-3 rounded-xl border border-border px-3 py-2.5 text-xs text-ink-2">
      {thisMonth && (
        <p className="mb-2 border-b border-border pb-2">
          <span className="font-medium text-ink">Día a día de {MONTHS[Number(thisMonth.month.slice(5, 7)) - 1]} (estimado):</span>{" "}
          ya gastaste <span className="num font-medium text-ink">{formatARS(thisMonth.spentCents)}</span>.{" "}
          {thisMonth.restCents > 0 ? (
            <>
              A tu ritmo ({formatARS(thisMonth.paceCents)} por mes) estimo{" "}
              <span className="num font-medium text-ink">{formatARS(thisMonth.restCents)}</span> más hasta fin de mes. Es una proyección, no un gasto seguro.
            </>
          ) : (
            <>Ya pasaste tu ritmo de {formatARS(thisMonth.paceCents)} por mes, así que no proyecto más gasto este mes.</>
          )}
        </p>
      )}
      {!editing ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="min-w-0">
            {plannedCents !== null ? (
              <>
                Desde el mes que viene proyecto <span className="num font-medium text-ink">{formatARS(plannedCents)}</span> por mes de gastos del día a día, como planeaste. A tu ritmo actual serían {formatARS(observedCents)}.
              </>
            ) : (
              <>
                Proyecto <span className="num font-medium text-ink">{formatARS(observedCents)}</span> por mes de gastos del día a día, según lo que venís gastando. Si pensás gastar distinto, cargalo.
              </>
            )}
          </p>
          {canSave && (
            <Button variant="outline" size="sm" onClick={() => setEditing(true)}>
              {plannedCents !== null ? "Cambiar" : "Cargar lo que pienso gastar"}
            </Button>
          )}
        </div>
      ) : (
        <div className="grid gap-2">
          <p>¿Cuánto pensás gastar por mes en el día a día? Sin vencimientos fijos (gimnasio, internet, línea): esos ya se suman aparte.</p>
          <div className="flex flex-wrap items-center gap-2">
            <div className="w-40">
              <MoneyInput valueCents={value} onChange={setValue} />
            </div>
            <Button size="sm" disabled={busy} onClick={() => save(value)}>
              Guardar
            </Button>
            {plannedCents !== null && (
              <Button size="sm" variant="ghost" disabled={busy} onClick={() => save(null)}>
                Usar lo que vengo gastando
              </Button>
            )}
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => setEditing(false)}>
              Cancelar
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
