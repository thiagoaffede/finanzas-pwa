"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRightLeft, HandCoins, Pencil, Plus } from "lucide-react";
import { TransferDialog } from "./transfer-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, Input, Select } from "@/components/ui/input";
import { MoneyInput } from "./money-input";
import { send } from "@/lib/client-api";
import { formatARS, formatUSD } from "@/lib/finance/money";
import type { AccountKind, AccountView } from "@/lib/data/repository";
import { todayAR } from "@/lib/finance/dates";
import { parseRatePct } from "@/lib/finance/interest";
import { isSpendableAccount } from "@/lib/data/account-kinds";
import { AccountEditDialog, CollectDialog, FixedTermPreview, RateInput, hasRate, interestLines } from "./fixed-term";

export const ACCOUNT_KIND_LABEL: Record<AccountKind, string> = {
  banco: "Banco",
  billetera: "Billetera virtual",
  efectivo: "Efectivo",
  reserva: "Ahorro / reserva",
  plazo_fijo: "Plazo fijo",
  tarjeta: "Tarjeta de crédito",
};

/** Cuentas con su saldo: alta, ajuste de saldo y archivo. */
export function AccountsManager({ accounts, canSave }: { accounts: AccountView[]; canSave: boolean }) {
  const router = useRouter();
  const [editing, setEditing] = useState<AccountView | null>(null);
  const [collecting, setCollecting] = useState<AccountView | null>(null);
  const [rate, setRate] = useState("");
  const [termDays, setTermDays] = useState("30");
  const [startDate, setStartDate] = useState(todayAR());
  const [from, setFrom] = useState("");
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [kind, setKind] = useState<AccountKind>("banco");
  const [balance, setBalance] = useState(0);
  const [currency, setCurrency] = useState<"ARS" | "USD">("ARS");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [transferring, setTransferring] = useState(false);

  const today = todayAR();
  const cash = accounts.filter(isSpendableAccount);
  const total = cash.reduce((s, a) => s + a.balanceCents, 0);
  const fixed = accounts.filter((a) => a.kind === "plazo_fijo" && a.currency !== "USD").reduce((s, a) => s + a.balanceCents, 0);
  const pf = kind === "plazo_fijo";
  const usd = accounts.filter((a) => a.currency === "USD").reduce((s, a) => s + a.balanceCents, 0);
  const hasUsd = accounts.some((a) => a.currency === "USD");

  async function run(url: string, method: string, body: unknown) {
    setBusy(true);
    setError(null);
    const r = await send(url, method, body);
    setBusy(false);
    if (!r.ok) {
      setError(r.error);
      return false;
    }
    router.refresh();
    return true;
  }

  return (
    <Card id="cuentas">
      <CardHeader>
        <div>
          <CardTitle>Cuentas</CardTitle>
          <CardDescription>
            {cash.length ? (
              <>
                Total disponible <span className="num font-medium text-ink">{formatARS(total)}</span>
                {hasUsd && (
                  <>
                    {" "}
                    y <span className="num font-medium text-ink">{formatUSD(usd)}</span>
                  </>
                )}
                {fixed > 0 && (
                  <span className="block">
                    En plazo fijo <span className="num font-medium text-ink">{formatARS(fixed)}</span>
                  </span>
                )}
              </>
            ) : (
              "Cargá dónde tenés la plata (banco, billetera, efectivo) para seguir el saldo de cada una."
            )}
          </CardDescription>
        </div>
        {canSave && !adding && (
          <div className="flex shrink-0 items-center gap-1">
            {accounts.length >= 2 && (
              <Button variant="outline" size="sm" onClick={() => setTransferring(true)}>
                <ArrowRightLeft className="h-3.5 w-3.5" /> Transferir
              </Button>
            )}
            <Button variant="ghost" size="sm" onClick={() => setAdding(true)}>
              <Plus className="h-3.5 w-3.5" /> Nueva
            </Button>
          </div>
        )}
      </CardHeader>

      {accounts.length > 0 && (
        <ul className="divide-y divide-border text-sm">
          {accounts.map((a) => {
            const info = interestLines(a, today);
            return (
              <li key={a.id} className="flex items-center gap-3 py-2.5">
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{a.name}</p>
                  <p className="text-[11px] text-ink-3">
                    {ACCOUNT_KIND_LABEL[a.kind]}
                    {a.currency === "USD" ? " · dólares" : ""}
                    {info ? ` · ${info.main}` : ""}
                  </p>
                  {info?.extra && <p className="text-[11px] text-good">{info.extra}</p>}
                  {canSave && info?.matured && (
                    <Button size="sm" variant="accent" className="mt-1.5" onClick={() => setCollecting(a)}>
                      <HandCoins className="h-3.5 w-3.5" /> Cobrar
                    </Button>
                  )}
                </div>
                <span className={`num shrink-0 font-medium ${a.balanceCents < 0 ? "text-bad" : ""}`}>
                  {a.kind === "tarjeta" && a.balanceCents < 0 ? `Debés ${formatARS(-a.balanceCents)}` : (a.currency === "USD" ? formatUSD : formatARS)(a.balanceCents)}
                </span>
                {canSave && (
                  <Button size="sm" variant="ghost" aria-label={`Editar ${a.name}`} title="Editar o ajustar el saldo" onClick={() => setEditing(a)}>
                    <Pencil className="h-3.5 w-3.5" />
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {adding && (
        <div className="mt-3 grid gap-3 border-t border-border pt-4 sm:grid-cols-4">
          <Field label="Nombre">
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder={pf ? "Ej. Plazo fijo Nación" : "Ej. Banco Nación"} maxLength={60} />
          </Field>
          <Field label="Tipo">
            <Select value={kind} onChange={(e) => setKind(e.target.value as AccountKind)}>
              {Object.entries(ACCOUNT_KIND_LABEL).map(([k, l]) => (
                <option key={k} value={k}>
                  {l}
                </option>
              ))}
            </Select>
          </Field>
          {kind !== "tarjeta" && (
            <Field label="Moneda">
              <Select value={currency} onChange={(e) => setCurrency(e.target.value as "ARS" | "USD")}>
                <option value="ARS">Pesos</option>
                <option value="USD">Dólares</option>
              </Select>
            </Field>
          )}
          <Field label={kind === "tarjeta" ? "Deuda actual" : pf ? "Monto" : "Saldo actual"}>
            <MoneyInput key={currency} valueCents={balance} onChange={setBalance} currency={kind === "tarjeta" ? "ARS" : currency} />
          </Field>
          {hasRate(kind) && (
            <Field label={pf ? "Tasa (TNA)" : "Tasa anual (TNA, opcional)"} hint={pf ? undefined : kind === "efectivo" ? undefined : "Si rinde: reservas, cuenta remunerada."}>
              <RateInput value={rate} onChange={setRate} />
            </Field>
          )}
          {pf && (
            <>
              <Field label="Plazo (días)">
                <Input inputMode="numeric" className="num" value={termDays} onChange={(e) => setTermDays(e.target.value.replace(/\D/g, ""))} />
              </Field>
              <Field label="Constituido el">
                <Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
              </Field>
              <Field label="¿De qué cuenta sale?" className="sm:col-span-2" hint={from ? "Se descuenta de esa cuenta." : undefined}>
                <Select value={from} onChange={(e) => setFrom(e.target.value)}>
                  <option value="">Ya lo tenía hecho (no descontar)</option>
                  {accounts
                    .filter((a) => a.kind !== "tarjeta" && a.kind !== "plazo_fijo" && a.currency === currency)
                    .map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name} ({(a.currency === "USD" ? formatUSD : formatARS)(a.balanceCents)})
                      </option>
                    ))}
                </Select>
              </Field>
              <div className="sm:col-span-4">
                <FixedTermPreview principalCents={balance} rateText={rate} termDays={Number(termDays)} startDate={startDate} currency={currency} />
              </div>
            </>
          )}
          <div className="flex items-center gap-2 sm:col-span-4">
            <Button
              disabled={busy || !name.trim()}
              onClick={async () => {
                const bps = rate.trim() ? parseRatePct(rate) : null;
                if (rate.trim() && bps === null) return setError("La tasa tiene que ser un número, ej. 32,5.");
                if (pf && (bps === null || !Number(termDays) || balance <= 0)) return setError("Para el plazo fijo poné monto, tasa y días.");
                const ok = await run("/api/accounts", "POST", {
                  name: name.trim(),
                  kind,
                  currency: kind === "tarjeta" ? "ARS" : currency,
                  balanceCents: kind === "tarjeta" ? -Math.abs(balance) : balance,
                  annualRateBps: hasRate(kind) ? bps : null,
                  ...(pf ? { termDays: Number(termDays), startDate, fromAccountId: from || null, date: startDate } : {}),
                });
                if (ok) {
                  setAdding(false);
                  setName("");
                  setBalance(0);
                  setRate("");
                  setFrom("");
                }
              }}
            >
              Agregar cuenta
            </Button>
            <Button variant="ghost" onClick={() => setAdding(false)}>
              Cancelar
            </Button>
          </div>
        </div>
      )}

      {accounts.length > 0 && (
        <p className="mt-3 text-[11px] text-ink-3">
          El saldo se mueve con los gastos, ingresos y transferencias que cargues en cada cuenta. Si no coincide con el banco, tocá el lápiz y poné el real. Lo disponible en pesos es el saldo del flujo de caja; los plazos fijos suman recién cuando vencen.
        </p>
      )}
      {!canSave && <p className="mt-2 text-xs text-ink-3">Conectá la base de datos para guardar.</p>}
      {error && <p className="mt-2 text-xs text-bad">{error}</p>}
      {transferring && <TransferDialog accounts={accounts} onClose={() => setTransferring(false)} />}
      {editing && <AccountEditDialog account={editing} onClose={() => setEditing(null)} />}
      {collecting && <CollectDialog account={collecting} accounts={accounts} onClose={() => setCollecting(null)} />}
    </Card>
  );
}
