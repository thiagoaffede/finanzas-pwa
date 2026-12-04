"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown, Pencil, PiggyBank, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input, Select } from "@/components/ui/input";
import { MoneyInput } from "./money-input";
import { send } from "@/lib/client-api";
import { formatARS, formatUSD } from "@/lib/finance/money";
import { todayAR } from "@/lib/finance/dates";
import { cn } from "@/lib/utils";
import { parseRatePct } from "@/lib/finance/interest";
import { FixedTermPreview, RateInput } from "./fixed-term";
import type { GoalContributionView } from "@/lib/data/repository";
import { Segmented } from "@/components/ui/segmented";
import { toast } from "@/lib/ui/toast";
import { confetti } from "@/lib/ui/confetti";

type Currency = "ARS" | "USD";
type Account = { id: string; name: string; kind: string; balanceCents: number; currency?: Currency };
type Goal = { id: string; name: string; currency?: Currency; contributions: GoalContributionView[]; savedCents?: number; targetCents?: number };

/** Lugares comunes donde queda la plata de un objetivo cuando no es una cuenta cargada. */
const PLACES = ["FCI / inversión", "Efectivo guardado"];
const NONE = "none";
const OTHER = "other";
const NEW_FIXED = "new-fixed";

const money = (cur: Currency | undefined) => (cur === "USD" ? formatUSD : formatARS);
const fmtDate = (d: string) => d.slice(8, 10) + "/" + d.slice(5, 7);

/** "Banco → Plazo fijo", o lo que se sepa del aporte. */
function route(c: GoalContributionView) {
  const to = c.toAccountName ?? c.destination;
  const from = c.fromAccountName;
  if (c.amountCents < 0) return [to && `De ${to}`, from && `vuelve a ${from}`].filter(Boolean).join(", ") || "Retiro";
  if (from && to) return `${from} → ${to}`;
  if (from) return `Sale de ${from}`;
  if (to) return `En ${to}`;
  return "Sin cuenta de origen";
}

/** Botón "Aportar" y la lista de aportes del objetivo, cada uno editable y borrable. */
export function GoalContributions({ goal, accounts, canSave }: { goal: Goal; accounts: Account[]; canSave: boolean }) {
  const [dialog, setDialog] = useState<GoalContributionView | "new" | null>(null);
  const [showAll, setShowAll] = useState(false);
  const fmt = money(goal.currency);
  const list = showAll ? goal.contributions : goal.contributions.slice(0, 3);

  return (
    <div className="mt-4 border-t border-border pt-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-medium text-ink-3">
          Aportes{goal.contributions.length ? ` (${goal.contributions.length})` : ""}
        </p>
        {canSave && (
          <Button variant="outline" size="sm" onClick={() => setDialog("new")}>
            <PiggyBank className="h-3.5 w-3.5" /> Aportar
          </Button>
        )}
      </div>

      {goal.contributions.length === 0 ? (
        <p className="mt-2 text-xs text-ink-3">Todavía no cargaste aportes.</p>
      ) : (
        <ul className="mt-1 divide-y divide-border">
          {list.map((c) => (
            <li key={c.id}>
              <button
                type="button"
                disabled={!canSave}
                onClick={() => setDialog(c)}
                className="flex w-full min-w-0 items-center gap-3 py-2 text-left text-sm disabled:cursor-default"
              >
                <span className="num w-10 shrink-0 text-xs text-ink-3">{fmtDate(c.date)}</span>
                <div className="min-w-0 flex-1">
                  <p className="truncate">{route(c)}</p>
                  {c.note && <p className="truncate text-[11px] text-ink-3">{c.note}</p>}
                </div>
                <span className={cn("num shrink-0 font-medium", c.amountCents < 0 ? "text-bad" : "text-good")}>
                  {c.amountCents < 0 ? "−" : "+"}
                  {fmt(Math.abs(c.amountCents))}
                </span>
                {canSave && <Pencil className="h-3.5 w-3.5 shrink-0 text-ink-3" aria-label="Editar aporte" />}
              </button>
            </li>
          ))}
        </ul>
      )}
      {goal.contributions.length > 3 && (
        <Button variant="ghost" size="sm" className="mt-1 w-full text-ink-3" onClick={() => setShowAll((x) => !x)}>
          <ChevronDown className={cn("h-3.5 w-3.5 transition-transform", showAll && "rotate-180")} />
          {showAll ? "Ver menos" : `Ver los ${goal.contributions.length}`}
        </Button>
      )}

      {dialog && (
        <ContributionDialog goal={goal} accounts={accounts} contribution={dialog === "new" ? undefined : dialog} onClose={() => setDialog(null)} />
      )}
    </div>
  );
}

/** Cargar o editar un aporte: cuánto, de qué cuenta sale y adónde va a parar. */
function ContributionDialog({
  goal,
  accounts,
  contribution: c,
  onClose,
}: {
  goal: Goal;
  accounts: Account[];
  contribution?: GoalContributionView;
  onClose: () => void;
}) {
  const router = useRouter();
  const goalCur: Currency = goal.currency ?? "ARS";
  const [withdraw, setWithdraw] = useState(c ? c.amountCents < 0 : false);
  const [amount, setAmount] = useState(c ? Math.abs(c.amountCents) : 0);
  const [from, setFrom] = useState(c ? (c.fromAccountId ?? NONE) : "");
  const [fromAmount, setFromAmount] = useState(c?.fromAmountCents ? Math.abs(c.fromAmountCents) : 0);
  const initialPlace = c?.toAccountId
    ? `acc:${c.toAccountId}`
    : c?.destination
      ? PLACES.includes(c.destination)
        ? c.destination
        : OTHER
      : c
        ? NONE
        : "";
  const [place, setPlace] = useState(initialPlace);
  const [otherPlace, setOtherPlace] = useState(initialPlace === OTHER ? (c?.destination ?? "") : "");
  const [date, setDate] = useState(c?.date ?? todayAR());
  const [pfName, setPfName] = useState("Plazo fijo");
  const [pfRate, setPfRate] = useState("");
  const [pfDays, setPfDays] = useState("30");
  const [note, setNote] = useState(c?.note ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const usable = accounts.filter((a) => a.kind !== "tarjeta");
  const fromAcc = usable.find((a) => a.id === from);
  const fromCur: Currency = fromAcc?.currency ?? "ARS";
  const fx = Boolean(fromAcc && fromCur !== goalCur);
  const toAccounts = usable.filter((a) => a.id !== from && (a.currency ?? "ARS") === goalCur);

  async function save() {
    if (amount <= 0) return setError("Poné un monto.");
    if (!from) return setError(withdraw ? "Elegí a qué cuenta vuelve la plata." : "Elegí de qué cuenta sale la plata.");
    if (!place) return setError(withdraw ? "Elegí de dónde sacás la plata." : "Elegí adónde va la plata.");
    if (place === OTHER && !otherPlace.trim()) return setError("Escribí adónde va (ej. cuenta del broker).");
    const newFixed = place === NEW_FIXED && !withdraw;
    const pfBps = parseRatePct(pfRate);
    if (newFixed && (pfBps === null || !Number(pfDays))) return setError("Poné la tasa y los días del plazo fijo.");
    if (fx && fromAmount <= 0) return setError(`Poné cuántos ${fromCur === "USD" ? "dólares" : "pesos"} ${withdraw ? "volvieron a" : "salieron de"} la cuenta.`);
    setBusy(true);
    setError(null);
    let toAccountId = place.startsWith("acc:") ? place.slice(4) : null;
    if (newFixed) {
      // El plazo fijo arranca en cero: el aporte le pasa la plata desde la cuenta elegida.
      const created = await send<{ id: string }>("/api/accounts", "POST", {
        name: pfName.trim() || "Plazo fijo",
        kind: "plazo_fijo",
        currency: goalCur,
        balanceCents: 0,
        annualRateBps: pfBps,
        termDays: Number(pfDays),
        startDate: date,
      });
      if (!created.ok) {
        setBusy(false);
        return setError(created.error);
      }
      toAccountId = created.data.id;
    }
    const body = {
      date,
      amountCents: withdraw ? -amount : amount,
      fromAccountId: from === NONE ? null : from,
      fromAmountCents: fx ? fromAmount : null,
      toAccountId,
      destination: toAccountId || place === NONE ? null : place === OTHER ? otherPlace.trim() : place,
      note: note.trim() || null,
    };
    const url = `/api/goals/${goal.id}/contributions`;
    const r = c ? await send(`${url}/${c.id}`, "PATCH", body) : await send(url, "POST", body);
    setBusy(false);
    if (!r.ok) return setError(r.error);
    const saved = goal.savedCents ?? 0;
    const after = saved + body.amountCents - (c?.amountCents ?? 0);
    if (goal.targetCents && saved < goal.targetCents && after >= goal.targetCents) {
      confetti();
      toast(`¡Llegaste a la meta de ${goal.name}!`);
    } else toast(withdraw ? "Retiro guardado" : "Aporte guardado");
    onClose();
    router.refresh();
  }

  async function remove() {
    if (!c) return;
    const back = c.fromAccountName ? ` La plata vuelve a ${c.fromAccountName}.` : "";
    if (!window.confirm(`¿Borrar este aporte de ${money(goalCur)(Math.abs(c.amountCents))}?${back}`)) return;
    setBusy(true);
    const r = await send(`/api/goals/${goal.id}/contributions/${c.id}`, "DELETE");
    setBusy(false);
    if (!r.ok) return setError(r.error);
    onClose();
    router.refresh();
  }

  const fromHint =
    from === NONE
      ? withdraw
        ? "No vuelve a ninguna cuenta (ej. lo gastaste directo)."
        : "Plata que ya tenías ahorrada aparte: no se descuenta de ninguna cuenta."
      : fromAcc
        ? withdraw
          ? `Se suma al saldo de ${fromAcc.name}.`
          : `Se descuenta del saldo de ${fromAcc.name}.`
        : undefined;
  const placeHint = place === NEW_FIXED
    ? "Se crea el plazo fijo en tus cuentas con esta plata, y te avisa cuánto cobrás."
    : place.startsWith("acc:")
    ? withdraw
      ? "Sale del saldo de esa cuenta."
      : "Se suma al saldo de esa cuenta (como una transferencia)."
    : place && place !== NONE
      ? "Queda anotado para que sepas dónde está la plata."
      : undefined;

  return (
    <Dialog title={c ? "Editar aporte" : `Aportar a ${goal.name}`} onClose={onClose}>
      <div className="grid gap-3">
        <Segmented
          label="Tipo de movimiento"
          size="sm"
          value={withdraw}
          onChange={setWithdraw}
          options={[
            { value: false, label: "Poner plata" },
            { value: true, label: "Sacar plata" },
          ]}
        />

        <div className="grid grid-cols-2 gap-3">
          <Field label="Monto">
            <MoneyInput key={`a${goalCur}`} valueCents={amount} onChange={setAmount} currency={goalCur} />
          </Field>
          <Field label="Fecha">
            <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
        </div>

        <Field label={withdraw ? "¿A qué cuenta vuelve?" : "¿De qué cuenta sale?"} hint={fromHint}>
          <Select value={from} onChange={(e) => setFrom(e.target.value)}>
            <option value="" disabled>
              Elegí una cuenta
            </option>
            {usable.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name} ({money(a.currency)(a.balanceCents)})
              </option>
            ))}
            <option value={NONE}>{withdraw ? "No vuelve a ninguna cuenta" : "No sale de una cuenta (ya lo tenía aparte)"}</option>
          </Select>
        </Field>

        {fx && (
          <Field label={withdraw ? `¿Cuánto entró en ${fromAcc?.name}?` : `¿Cuánto salió de ${fromAcc?.name}?`}>
            <MoneyInput key={`f${fromCur}`} valueCents={fromAmount} onChange={setFromAmount} currency={fromCur} />
          </Field>
        )}

        <Field label={withdraw ? "¿De dónde sacás la plata?" : "¿Adónde va la plata?"} hint={placeHint}>
          <Select value={place} onChange={(e) => setPlace(e.target.value)}>
            <option value="" disabled>
              Elegí un destino
            </option>
            {!withdraw && <option value={NEW_FIXED}>Nuevo plazo fijo…</option>}
            {PLACES.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
            {toAccounts.length > 0 && (
              <optgroup label="Mis cuentas">
                {toAccounts.map((a) => (
                  <option key={a.id} value={`acc:${a.id}`}>
                    {a.name}
                  </option>
                ))}
              </optgroup>
            )}
            <option value={OTHER}>Otro lugar…</option>
            <option value={NONE}>Sin especificar</option>
          </Select>
        </Field>
        {place === NEW_FIXED && !withdraw && (
          <>
            <Field label="Nombre del plazo fijo">
              <Input value={pfName} onChange={(e) => setPfName(e.target.value)} maxLength={60} placeholder="Ej. Plazo fijo Nación" />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Tasa (TNA)">
                <RateInput value={pfRate} onChange={setPfRate} />
              </Field>
              <Field label="Plazo (días)">
                <Input inputMode="numeric" className="num" value={pfDays} onChange={(e) => setPfDays(e.target.value.replace(/\D/g, ""))} />
              </Field>
            </div>
            <FixedTermPreview principalCents={amount} rateText={pfRate} termDays={Number(pfDays)} startDate={date} currency={goalCur} />
          </>
        )}
        {place === OTHER && (
          <Field label="¿Cuál?">
            <Input value={otherPlace} onChange={(e) => setOtherPlace(e.target.value)} maxLength={80} placeholder="Ej. Cuenta del broker" />
          </Field>
        )}

        <Field label="Nota (opcional)">
          <Input value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} placeholder="Ej. Plazo fijo a 30 días, vence el 3/1" />
        </Field>
      </div>
      {error && <p className="mt-3 text-xs text-bad">{error}</p>}
      <div className="mt-5 flex items-center gap-2">
        <Button disabled={busy} onClick={save}>
          {c ? "Guardar cambios" : withdraw ? "Sacar" : "Aportar"}
        </Button>
        {c && (
          <Button variant="ghost" disabled={busy} onClick={remove} className="ml-auto text-bad">
            <Trash2 className="h-3.5 w-3.5" /> Borrar
          </Button>
        )}
      </div>
    </Dialog>
  );
}
