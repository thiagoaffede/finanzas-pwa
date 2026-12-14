"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Pencil } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Progress } from "@/components/ui/progress";
import { MoneyInput } from "./money-input";
import { CATEGORIES } from "./quick-expense";
import { send } from "@/lib/client-api";
import { formatARS } from "@/lib/finance/money";
import { scaleBudgets, type BudgetRow } from "@/lib/finance/budget";
import { dateLabel, isLoan } from "@/lib/labels";

/** Lo que entra este mes y cuánto alcanza para los topes (ver incomeBudget). */
export interface IncomeBudget {
  receivedCents: number;
  pendingSalary: { date: string; amountCents: number; late: boolean } | null;
  totalCents: number;
  availableCents: number;
  savingsPct: number;
  fixedCents: number;
}

/** Los topes se consideran "acordes al ingreso" si no se pasan ni quedan cortos por más de un 5 %. */
const fitsIncome = (total: number, available: number) => Math.abs(total - available) <= available * 0.05;

const TONE = { ok: "good", warn: "warn", over: "bad" } as const;

/** Presupuesto del mes por categoría: cuánto llevás gastado contra el tope. */
export function BudgetManager({
  rows,
  unbudgeted,
  limits,
  canSave,
  daysLeft,
  income,
  fixed = {},
}: {
  /** Gastos fijos mensuales por categoría: el tope no debería ser menor. */
  fixed?: Record<string, { cents: number; labels: string[] }>;
  rows: BudgetRow[];
  unbudgeted: { category: string; spentCents: number }[];
  limits: Record<string, number>;
  canSave: boolean;
  daysLeft: number;
  income: IncomeBudget;
}) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const totalLimit = rows.reduce((s, r) => s + r.limitCents, 0);
  const totalSpent = rows.reduce((s, r) => s + r.spentCents, 0);
  const totalPct = totalLimit ? totalSpent / totalLimit : 0;
  const hasIncome = income.totalCents > 0 && income.availableCents > 0;
  const mismatch = hasIncome && rows.length > 0 && !fitsIncome(totalLimit, income.availableCents);
  // Topes que ni siquiera cubren lo fijo de esa categoría (p. ej. Deporte $ 19.000 con gimnasio de $ 50.000).
  const short = Object.entries(fixed).filter(([c, f]) => limits[c] !== undefined && limits[c] > 0 && limits[c] < f.cents);

  async function coverFixed() {
    setBusy(true);
    setError(null);
    const next = { ...limits };
    for (const [c, f] of short) next[c] = Math.ceil(f.cents / 100_000) * 100_000;
    const r = await send("/api/settings", "PUT", { budgets: next });
    setBusy(false);
    if (!r.ok) return setError(r.error);
    router.refresh();
  }

  async function adjust() {
    setBusy(true);
    setError(null);
    const r = await send("/api/settings", "PUT", { budgets: scaleBudgets(limits, income.availableCents) });
    setBusy(false);
    if (!r.ok) return setError(r.error);
    router.refresh();
  }

  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>Presupuesto del mes</CardTitle>
          <CardDescription>
            {rows.length
              ? `Gastaste ${formatARS(totalSpent)} de ${formatARS(totalLimit)} · quedan ${daysLeft} días. Las compras en cuotas cuentan de a una cuota por mes. Te avisamos al llegar al 80 % y si te pasás.`
              : "Poné un tope por categoría (comida, salidas, ropa…) y te avisamos cuando te acerques."}
          </CardDescription>
        </div>
        {canSave && (
          <Button variant="outline" size="sm" onClick={() => setEditing(true)}>
            <Pencil className="h-3.5 w-3.5" /> {rows.length ? "Editar topes" : "Armar presupuesto"}
          </Button>
        )}
      </CardHeader>

      {hasIncome && (
        <div className={`mb-5 rounded-xl border p-3 text-sm ${mismatch ? "border-warn/30 bg-warn-soft" : "border-border"}`}>
          <p>
            Este mes entran <span className="num font-medium">{formatARS(income.totalCents)}</span>
            {income.pendingSalary
              ? income.receivedCents > 0
                ? ` (${formatARS(income.receivedCents)} que ya cobraste + ${formatARS(income.pendingSalary.amountCents)} del sueldo del ${dateLabel(income.pendingSalary.date)})`
                : ` (el sueldo del ${dateLabel(income.pendingSalary.date)}${income.pendingSalary.late ? ", todavía sin registrar" : ""})`
              : " que ya cobraste"}
            . Sacando alquiler, servicios y cuotas ({formatARS(income.fixedCents)}) y el {Math.round(income.savingsPct * 100)} % de ahorro, para los gastos del mes te alcanzan{" "}
            <span className="num font-medium">{formatARS(income.availableCents)}</span>.
          </p>
          {mismatch && (
            <p className="mt-1 text-xs text-ink-2">
              Tus topes suman {formatARS(totalLimit)}: {totalLimit > income.availableCents ? `${formatARS(totalLimit - income.availableCents)} más` : `${formatARS(income.availableCents - totalLimit)} menos`} de lo que te alcanza.
            </p>
          )}
          {mismatch && canSave && (
            <Button className="mt-3" size="sm" disabled={busy} onClick={adjust}>
              Ajustar los topes a mi ingreso
            </Button>
          )}
          {error && <p className="mt-2 text-xs text-bad">{error}</p>}
        </div>
      )}

      {short.length > 0 && (
        <div className="mb-5 rounded-xl border border-warn/30 bg-warn-soft p-3 text-sm">
          <p>
            {short.length === 1 ? "Este tope no alcanza" : "Estos topes no alcanzan"} ni para tus gastos fijos:{" "}
            {short.map(([c, f]) => `${c} (${f.labels.join(" + ")}: ${formatARS(f.cents)}, tope ${formatARS(limits[c])})`).join("; ")}. Te vas a pasar aunque gastes lo previsto.
          </p>
          {canSave && (
            <Button className="mt-3" size="sm" variant="outline" disabled={busy} onClick={coverFixed}>
              Subirlos hasta cubrir lo fijo
            </Button>
          )}
        </div>
      )}

      {rows.length > 0 && (
        <>
          <Progress value={totalPct} tone={totalPct > 1 ? "bad" : totalPct >= 0.8 ? "warn" : "accent"} className="mb-5 h-2.5" />
          <ul className="space-y-4">
            {rows.map((r) => (
              <li key={r.category}>
                <div className="mb-1.5 flex items-baseline justify-between gap-2 text-sm">
                  <span className="font-medium">{r.category}</span>
                  <span className="num text-xs text-ink-2">
                    {formatARS(r.spentCents)} <span className="text-ink-3">de {formatARS(r.limitCents)}</span>
                  </span>
                </div>
                <Progress value={r.pct} tone={TONE[r.status] === "good" ? "accent" : TONE[r.status]} />
                <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-[11px] text-ink-3">
                  <span>
                    {r.remainingCents >= 0 ? `Quedan ${formatARS(r.remainingCents)} · ${formatARS(r.perDayCents)} por día` : `Te pasaste ${formatARS(-r.remainingCents)}`}
                  </span>
                  {r.status !== "over" && r.projectedCents > r.limitCents && r.spentCents > 0 ? (
                    <Badge tone="warn">A este ritmo: {formatARS(r.projectedCents)}</Badge>
                  ) : (
                    <Badge tone={TONE[r.status]}>{Math.round(r.pct * 100)} %</Badge>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </>
      )}

      {unbudgeted.length > 0 && (
        <div className="mt-5 border-t border-border pt-4">
          <p className="mb-2 text-xs font-medium text-ink-2">Sin tope este mes</p>
          <ul className="space-y-1 text-sm">
            {unbudgeted.map((u) => (
              <li key={u.category} className="flex justify-between gap-2">
                <span>{u.category}</span>
                <span className="num text-ink-2">{formatARS(u.spentCents)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {editing && <BudgetEditor fixed={fixed} availableCents={hasIncome ? income.availableCents : 0} limits={limits} spent={Object.fromEntries([...rows.map((r) => [r.category, r.spentCents]), ...unbudgeted.map((u) => [u.category, u.spentCents])])} onClose={() => setEditing(false)} />}
    </Card>
  );
}

function BudgetEditor({
  limits,
  spent,
  availableCents,
  fixed,
  onClose,
}: {
  limits: Record<string, number>;
  spent: Record<string, number>;
  availableCents: number;
  fixed: Record<string, { cents: number; labels: string[] }>;
  onClose: () => void;
}) {
  const router = useRouter();
  const cats = [...new Set([...CATEGORIES.filter((c) => c !== "Otros"), ...Object.keys(limits), ...Object.keys(spent), "Otros"])].filter((c) => !isLoan(c));
  const [values, setValues] = useState<Record<string, number>>(() => Object.fromEntries(cats.map((c) => [c, limits[c] ?? 0])));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const total = Object.values(values).reduce((s, v) => s + v, 0);

  async function save() {
    setBusy(true);
    const budgets = Object.fromEntries(Object.entries(values).filter(([, v]) => v > 0));
    const r = await send("/api/settings", "PUT", { budgets });
    setBusy(false);
    if (!r.ok) return setError(r.error);
    onClose();
    router.refresh();
  }

  return (
    <Dialog title="Topes por categoría" onClose={onClose}>
      <p className="mb-4 text-xs text-ink-3">Dejá en 0 las categorías que no quieras controlar. Lo de este mes es lo que ya gastaste.</p>
      <div className="grid gap-3">
        {cats.map((c) => (
          <div key={c} className="grid grid-cols-[1fr_9rem] items-center gap-3">
            <div className="min-w-0">
              <p className="truncate text-sm">{c}</p>
              {spent[c] ? <p className="text-[11px] text-ink-3">Este mes: {formatARS(spent[c])}</p> : null}
              {fixed[c] ? (
                <p className={`text-[11px] ${values[c] > 0 && values[c] < fixed[c].cents ? "text-bad" : "text-ink-3"}`}>
                  Fijo: {formatARS(fixed[c].cents)} ({fixed[c].labels.join(" + ")})
                </p>
              ) : null}
            </div>
            <MoneyInput valueCents={values[c]} onChange={(v) => setValues((x) => ({ ...x, [c]: v }))} />
          </div>
        ))}
      </div>
      <p className="mt-4 text-sm">
        Total: <span className="num font-medium">{formatARS(total)}</span>
        {availableCents > 0 && (
          <span className={total > availableCents * 1.05 ? "text-bad" : "text-ink-3"}> · con tu ingreso del mes te alcanzan {formatARS(availableCents)}</span>
        )}
      </p>
      {error && <p className="mt-2 text-xs text-bad">{error}</p>}
      <Button className="mt-4" disabled={busy} onClick={save}>
        Guardar presupuesto
      </Button>
    </Dialog>
  );
}
