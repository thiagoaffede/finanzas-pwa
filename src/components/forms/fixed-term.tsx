"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input, Select } from "@/components/ui/input";
import { MoneyInput } from "./money-input";
import { send } from "@/lib/client-api";
import { formatARS, formatUSD } from "@/lib/finance/money";
import { todayAR } from "@/lib/finance/dates";
import { dailyYield, fixedTerm, formatRateBps, parseRatePct, rateInputText } from "@/lib/finance/interest";
import type { AccountView } from "@/lib/data/repository";

/** Tipos de cuenta que pueden pagar interés. */
export const RATE_KINDS = ["banco", "billetera", "reserva", "plazo_fijo"] as const;
export const hasRate = (kind: string) => (RATE_KINDS as readonly string[]).includes(kind);

const money = (cur?: "ARS" | "USD") => (cur === "USD" ? formatUSD : formatARS);
export const fmtDay = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;

/** Input de tasa en %, acepta "32,5" o "32.5". */
export function RateInput({ value, onChange, id }: { value: string; onChange: (v: string) => void; id?: string }) {
  return (
    <div className="relative">
      <Input id={id} inputMode="decimal" className="num pr-8" value={value} placeholder="Ej. 32,5" onChange={(e) => onChange(e.target.value)} />
      <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-ink-3">%</span>
    </div>
  );
}

/** "Cobrás $ 1.030.000 el 03/01/2027 (+$ 30.000 de intereses)". */
export function FixedTermPreview({
  principalCents,
  rateText,
  termDays,
  startDate,
  currency,
}: {
  principalCents: number;
  rateText: string;
  termDays: number;
  startDate: string;
  currency?: "ARS" | "USD";
}) {
  const bps = parseRatePct(rateText);
  if (!principalCents || bps === null || !termDays || !startDate) return null;
  const r = fixedTerm({ principalCents, annualRateBps: bps, startDate, termDays }, todayAR());
  const fmt = money(currency);
  return (
    <p className="rounded-xl bg-good/10 px-3 py-2 text-xs text-ink-2">
      Cobrás <span className="num font-semibold text-ink">{fmt(r.totalCents)}</span> el {fmtDay(r.maturityDate)}{" "}
      <span className="text-good">(+{fmt(r.interestCents)} de intereses)</span>
    </p>
  );
}

/** Lo que muestra cada cuenta con interés debajo del nombre. */
export function interestLines(a: AccountView, today: string): { main: string; extra?: string; matured?: boolean } | null {
  const fmt = money(a.currency);
  if (a.kind === "plazo_fijo" && a.startDate && a.termDays) {
    const r = fixedTerm({ principalCents: a.balanceCents, annualRateBps: a.annualRateBps ?? 0, startDate: a.startDate, termDays: a.termDays }, today);
    const when = r.daysLeft > 1 ? `en ${r.daysLeft} días` : r.daysLeft === 1 ? "mañana" : r.daysLeft === 0 ? "hoy" : "ya venció";
    return {
      main: `${a.annualRateBps ? `TNA ${formatRateBps(a.annualRateBps)} · ` : ""}vence ${fmtDay(r.maturityDate)} (${when})`,
      extra: `Cobrás ${fmt(r.totalCents)} · +${fmt(r.interestCents)} de intereses`,
      matured: r.daysLeft <= 0,
    };
  }
  if (a.annualRateBps && a.balanceCents > 0) {
    const y = dailyYield(a.balanceCents, a.annualRateBps);
    return { main: `TNA ${formatRateBps(a.annualRateBps)}`, extra: `Rinde ~${fmt(y.dayCents)} por día · ~${fmt(y.monthCents)} en 30 días` };
  }
  if (a.annualRateBps) return { main: `TNA ${formatRateBps(a.annualRateBps)}` };
  return null;
}

/** Editar una cuenta: saldo, tasa y, si es plazo fijo, plazo y fecha. */
export function AccountEditDialog({ account: a, onClose }: { account: AccountView; onClose: () => void }) {
  const router = useRouter();
  const pf = a.kind === "plazo_fijo";
  const [name, setName] = useState(a.name);
  const [balance, setBalance] = useState(Math.abs(a.balanceCents));
  const [rate, setRate] = useState(rateInputText(a.annualRateBps));
  const [days, setDays] = useState(String(a.termDays ?? 30));
  const [start, setStart] = useState(a.startDate ?? todayAR());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    const bps = rate.trim() ? parseRatePct(rate) : null;
    if (rate.trim() && bps === null) return setError("La tasa tiene que ser un número, ej. 32,5.");
    const term = Number(days);
    if (pf && (!Number.isInteger(term) || term < 1)) return setError("Poné el plazo en días.");
    setBusy(true);
    setError(null);
    const body: Record<string, unknown> = { name: name.trim() || a.name };
    const target = a.kind === "tarjeta" ? -balance : balance;
    if (target !== a.balanceCents) body.balanceCents = target;
    if (hasRate(a.kind)) body.annualRateBps = bps;
    if (pf) Object.assign(body, { termDays: term, startDate: start });
    const r = await send(`/api/accounts/${a.id}`, "PATCH", body);
    setBusy(false);
    if (!r.ok) return setError(r.error);
    onClose();
    router.refresh();
  }

  async function archive() {
    if (!window.confirm(`¿Archivar "${a.name}"? Deja de aparecer y de sumar en tus saldos.`)) return;
    setBusy(true);
    const r = await send(`/api/accounts/${a.id}`, "PATCH", { archived: true });
    setBusy(false);
    if (!r.ok) return setError(r.error);
    onClose();
    router.refresh();
  }

  return (
    <Dialog title={`Editar ${a.name}`} onClose={onClose}>
      <div className="grid gap-3">
        <Field label="Nombre">
          <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} />
        </Field>
        <Field label={a.kind === "tarjeta" ? "Deuda actual" : pf ? "Capital" : "Saldo real de hoy"} hint={pf ? undefined : "Si no coincide con el banco, poné el real."}>
          <MoneyInput valueCents={balance} onChange={setBalance} currency={a.currency} />
        </Field>
        {hasRate(a.kind) && (
          <Field label={pf ? "Tasa (TNA)" : "Tasa anual (TNA, opcional)"} hint={pf ? undefined : "Si la cuenta rinde, ej. reservas o cuenta remunerada."}>
            <RateInput value={rate} onChange={setRate} />
          </Field>
        )}
        {pf && (
          <div className="grid grid-cols-2 gap-3">
            <Field label="Plazo (días)">
              <Input inputMode="numeric" className="num" value={days} onChange={(e) => setDays(e.target.value.replace(/\D/g, ""))} />
            </Field>
            <Field label="Constituido el">
              <Input type="date" value={start} onChange={(e) => setStart(e.target.value)} />
            </Field>
          </div>
        )}
        {pf && <FixedTermPreview principalCents={balance} rateText={rate} termDays={Number(days)} startDate={start} currency={a.currency} />}
      </div>
      {error && <p className="mt-3 text-xs text-bad">{error}</p>}
      <div className="mt-5 flex items-center gap-2">
        <Button disabled={busy} onClick={save}>
          Guardar cambios
        </Button>
        <Button variant="ghost" disabled={busy} onClick={archive} className="ml-auto text-bad">
          <Trash2 className="h-3.5 w-3.5" /> Archivar
        </Button>
      </div>
    </Dialog>
  );
}

/** Cobrar un plazo fijo: la plata (con intereses) pasa a una cuenta, o se renueva. */
export function CollectDialog({ account: a, accounts, onClose }: { account: AccountView; accounts: AccountView[]; onClose: () => void }) {
  const router = useRouter();
  const today = todayAR();
  const r = fixedTerm({ principalCents: a.balanceCents, annualRateBps: a.annualRateBps ?? 0, startDate: a.startDate ?? today, termDays: a.termDays ?? 0 }, today);
  const targets = accounts.filter((x) => x.id !== a.id && x.kind !== "tarjeta" && x.kind !== "plazo_fijo" && x.currency === a.currency);
  const [received, setReceived] = useState(r.totalCents);
  const [date, setDate] = useState(r.daysLeft > 0 ? today : r.maturityDate);
  const [mode, setMode] = useState<"cuenta" | "renovar">("cuenta");
  const [to, setTo] = useState(targets[0]?.id ?? "");
  const [rate, setRate] = useState(rateInputText(a.annualRateBps));
  const [days, setDays] = useState(String(a.termDays ?? 30));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fmt = money(a.currency);
  const interest = received - a.balanceCents;

  async function save() {
    if (received <= 0) return setError("Poné cuánto cobraste.");
    const body: Record<string, unknown> = { date, receivedCents: received };
    if (mode === "cuenta") {
      if (!to) return setError("Elegí a qué cuenta va la plata.");
      body.toAccountId = to;
    } else {
      const bps = parseRatePct(rate);
      const term = Number(days);
      if (bps === null) return setError("Poné la tasa nueva, ej. 32,5.");
      if (!Number.isInteger(term) || term < 1) return setError("Poné el plazo en días.");
      body.renew = { termDays: term, annualRateBps: bps };
    }
    setBusy(true);
    setError(null);
    const res = await send(`/api/accounts/${a.id}/cobrar`, "POST", body);
    setBusy(false);
    if (!res.ok) return setError(res.error);
    onClose();
    router.refresh();
  }

  return (
    <Dialog title={`Cobrar ${a.name}`} onClose={onClose}>
      <div className="grid gap-3">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Cobraste en total" hint={`Capital ${fmt(a.balanceCents)}`}>
            <MoneyInput valueCents={received} onChange={setReceived} currency={a.currency} />
          </Field>
          <Field label="Fecha">
            <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
        </div>
        {interest !== 0 && (
          <p className="text-xs text-ink-2">
            {interest > 0 ? (
              <>
                Entran <span className="num font-medium text-good">{fmt(interest)}</span> de intereses como ingreso.
              </>
            ) : (
              <>Cobraste {fmt(-interest)} menos que el capital.</>
            )}
          </p>
        )}

        <div className="flex gap-1 rounded-xl bg-surface-muted p-1 text-xs" role="tablist" aria-label="Qué hacés con la plata">
          {(
            [
              ["cuenta", "Pasar a una cuenta"],
              ["renovar", "Renovar"],
            ] as const
          ).map(([v, label]) => (
            <button
              key={v}
              type="button"
              role="tab"
              aria-selected={mode === v}
              onClick={() => setMode(v)}
              className={`flex-1 rounded-lg px-3 py-1.5 font-medium ${mode === v ? "bg-surface text-ink shadow-sm" : "text-ink-3"}`}
            >
              {label}
            </button>
          ))}
        </div>

        {mode === "cuenta" ? (
          <Field label="¿A qué cuenta va?" hint="El plazo fijo se archiva.">
            <Select value={to} onChange={(e) => setTo(e.target.value)}>
              <option value="" disabled>
                Elegí una cuenta
              </option>
              {targets.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name}
                </option>
              ))}
            </Select>
          </Field>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Tasa nueva (TNA)">
                <RateInput value={rate} onChange={setRate} />
              </Field>
              <Field label="Plazo (días)">
                <Input inputMode="numeric" className="num" value={days} onChange={(e) => setDays(e.target.value.replace(/\D/g, ""))} />
              </Field>
            </div>
            <FixedTermPreview principalCents={received} rateText={rate} termDays={Number(days)} startDate={date} currency={a.currency} />
          </>
        )}
      </div>
      {error && <p className="mt-3 text-xs text-bad">{error}</p>}
      <div className="mt-5">
        <Button disabled={busy} onClick={save}>
          {mode === "cuenta" ? "Cobrar" : "Renovar"}
        </Button>
      </div>
    </Dialog>
  );
}
