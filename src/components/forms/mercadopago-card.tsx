"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { RefreshCw } from "lucide-react";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Field, Select } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { formatARS } from "@/lib/finance/money";
import { send } from "@/lib/client-api";
import { toast } from "@/lib/ui/toast";
import { CATEGORIES } from "./quick-expense";

type Pending = { key: string; date: string; cents: number; description: string; category: string; duplicate: boolean };
type Data = { configured: boolean; accountId: string | null; lastOkAt: string | null; lastError: string | null; pending: Pending[] };
/** "" = dejar para después, "move" = gasto o ingreso, "ignore" = no cargar, otro = id de la cuenta propia. */
type Choice = { to: string; category: string };
type Account = { id: string; name: string };

const fmtDate = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;

/** Movimientos que llegan de Mercado Pago: se revisan y recién ahí entran en las cuentas. */
export function MercadoPagoCard({ accounts }: { accounts: Account[] }) {
  const router = useRouter();
  const [data, setData] = useState<Data | null>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [accountId, setAccountId] = useState("");
  const [choices, setChoices] = useState<Record<string, Choice>>({});

  const load = useCallback(async () => {
    const res = await fetch("/api/mercadopago").catch(() => null);
    if (res?.ok) setData(await res.json());
  }, []);

  useEffect(() => {
    let alive = true;
    fetch("/api/mercadopago")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => alive && d && setData(d))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  if (!data || (!data.configured && !data.pending.length)) return null;

  const account = accountId || data.accountId || accounts.find((a) => /mercado/i.test(a.name))?.id || "";
  const choiceOf = (m: Pending): Choice => choices[m.key] ?? { to: m.duplicate ? "" : "move", category: m.category };
  const chosen = data.pending.filter((m) => choiceOf(m).to);
  const set = (m: Pending, patch: Partial<Choice>) => setChoices((c) => ({ ...c, [m.key]: { ...choiceOf(m), ...patch } }));

  async function sync() {
    setBusy(true);
    setMessage("Pidiendo el reporte a Mercado Pago. Puede tardar unos minutos.");
    for (let i = 0; i < 30; i++) {
      const r = await send<{ status: "waiting" | "done"; added?: number }>("/api/mercadopago", "POST");
      if (!r.ok) {
        setMessage(r.error);
        return setBusy(false);
      }
      if (r.data.status === "done") {
        setMessage(r.data.added ? `Llegaron ${r.data.added} movimientos nuevos.` : "No hay movimientos nuevos.");
        await load();
        return setBusy(false);
      }
      await new Promise((ok) => setTimeout(ok, 10_000));
    }
    setMessage("Mercado Pago todavía lo está armando. Probá de nuevo en un rato.");
    setBusy(false);
  }

  async function confirm() {
    if (!account) return setMessage("Elegí cuál es tu cuenta de Mercado Pago.");
    setBusy(true);
    const decisions = chosen.slice(0, 200).map((m) => {
      const c = choiceOf(m);
      if (c.to === "ignore") return { key: m.key, action: "ignore" };
      if (c.to === "move") return { key: m.key, action: "move", category: c.category, description: m.description };
      return { key: m.key, action: "transfer", otherAccountId: c.to };
    });
    const r = await send<{ created: number; ignored: number }>("/api/mercadopago/confirm", "POST", { accountId: account, decisions });
    setBusy(false);
    if (!r.ok) return setMessage(r.error);
    toast(`${r.data.created} cargados${r.data.ignored ? `, ${r.data.ignored} ignorados` : ""}`);
    setOpen(false);
    setChoices({});
    await load();
    router.refresh();
  }

  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>Mercado Pago</CardTitle>
          <CardDescription>
            {data.pending.length ? `${data.pending.length} ${data.pending.length === 1 ? "movimiento" : "movimientos"} para revisar.` : "No hay nada para revisar."}
            {data.lastOkAt && ` Actualizado el ${new Date(data.lastOkAt).toLocaleDateString("es-AR", { day: "2-digit", month: "2-digit" })}.`}
          </CardDescription>
        </div>
      </CardHeader>
      <div className="flex flex-wrap gap-2">
        {data.pending.length > 0 && <Button onClick={() => setOpen(true)}>Revisar</Button>}
        {data.configured && (
          <Button variant="outline" disabled={busy} onClick={sync}>
            <RefreshCw className={`h-3.5 w-3.5 ${busy ? "animate-spin" : ""}`} /> Actualizar
          </Button>
        )}
      </div>
      {(message ?? data.lastError) && <p className="mt-3 rounded-xl bg-accent-soft p-3 text-xs text-accent">{message ?? data.lastError}</p>}

      {open && (
        <Dialog title={`Revisar ${data.pending.length} de Mercado Pago`} onClose={() => setOpen(false)}>
          <Field label="¿Cuál es tu cuenta de Mercado Pago?">
            <Select value={account} onChange={(e) => setAccountId(e.target.value)}>
              <option value="">Elegir…</option>
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </Select>
          </Field>
          <p className="mt-3 text-[11px] text-ink-3">Si la plata pasó entre tus propias cuentas, elegí la otra cuenta: no cuenta como gasto ni ingreso. Los que parecen ya cargados quedan para después.</p>
          <ul className="mt-2 divide-y divide-border">
            {data.pending.map((m) => {
              const c = choiceOf(m);
              const income = m.cents > 0;
              return (
                <li key={m.key} className="py-2.5 text-sm">
                  <div className="flex items-baseline gap-2">
                    <span className="num shrink-0 text-xs text-ink-3">{fmtDate(m.date)}</span>
                    <span className="min-w-0 flex-1 truncate">{m.description}</span>
                    <span className={`num shrink-0 font-medium ${income ? "text-good" : ""}`}>
                      {income ? "+" : "−"}
                      {formatARS(Math.abs(m.cents))}
                    </span>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5">
                    <select value={c.to} onChange={(e) => set(m, { to: e.target.value })} className="h-7 rounded-lg border border-border bg-glass/60 px-2 text-xs text-ink-2" aria-label="Qué hacer">
                      <option value="">Después</option>
                      <option value="move">{income ? "Ingreso" : "Gasto"}</option>
                      {accounts
                        .filter((a) => a.id !== account)
                        .map((a) => (
                          <option key={a.id} value={a.id}>
                            {income ? `Vino de ${a.name}` : `Pasó a ${a.name}`}
                          </option>
                        ))}
                      <option value="ignore">No cargar</option>
                    </select>
                    {c.to === "move" && !income && (
                      <select value={c.category} onChange={(e) => set(m, { category: e.target.value })} className="h-7 rounded-lg border border-border bg-glass/60 px-2 text-xs text-ink-2" aria-label="Categoría">
                        {[...new Set([...CATEGORIES, c.category])].map((x) => (
                          <option key={x}>{x}</option>
                        ))}
                      </select>
                    )}
                    {m.duplicate && <Badge tone="warn">¿Ya cargado?</Badge>}
                  </div>
                </li>
              );
            })}
          </ul>
          {message && <p className="mt-3 text-xs text-accent">{message}</p>}
          <div className="mt-4">
            <Button disabled={busy || !chosen.length} onClick={confirm}>
              {busy ? "Cargando…" : `Confirmar ${chosen.length}`}
            </Button>
          </div>
        </Dialog>
      )}
    </Card>
  );
}
