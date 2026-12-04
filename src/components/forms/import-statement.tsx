"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { FileSpreadsheet } from "lucide-react";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Field, Select } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { formatARS } from "@/lib/finance/money";
import { send } from "@/lib/client-api";
import { CATEGORIES } from "./quick-expense";
import { toast } from "@/lib/ui/toast";

type Row = {
  key: number;
  date: string;
  description: string;
  amountCents: number;
  isIncome: boolean;
  installment: { number: number; total: number } | null;
  category: string;
  duplicate: boolean;
  selected: boolean;
};
type Account = { id: string; name: string; kind: string };

const fmtDate = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;

/** Subir el CSV o PDF de un resumen de tarjeta o extracto, revisar y cargar todo de una. */
export function ImportStatement({ accounts, canSave }: { accounts: Account[]; canSave: boolean }) {
  const router = useRouter();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [accountId, setAccountId] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const account = accounts.find((a) => a.id === accountId);
  const selected = rows?.filter((r) => r.selected) ?? [];
  const net = selected.reduce((s, r) => s + (r.isIncome ? r.amountCents : -r.amountCents), 0);

  async function read(file: File) {
    setBusy(true);
    setMessage(null);
    const form = new FormData();
    form.append("file", file);
    const res = await fetch("/api/import", { method: "POST", body: form }).catch(() => null);
    const data = await res?.json().catch(() => ({}));
    setBusy(false);
    if (!res?.ok) return setMessage(res?.status === 401 ? "Tu sesión venció. Volvé a entrar." : (data?.error ?? "No se pudo leer el archivo."));
    setRows(data.rows);
  }

  async function confirm() {
    if (!selected.length) return;
    setBusy(true);
    const r = await send<{ created: number; skipped: number }>("/api/import/confirm", "POST", {
      accountId: accountId || null,
      paymentMethod: account?.kind === "tarjeta" ? "tarjeta" : "debito",
      rows: selected.map(({ date, description, amountCents, isIncome, category }) => ({ date, description, amountCents, isIncome, category })),
    });
    setBusy(false);
    if (!r.ok) return setMessage(r.error);
    setRows(null);
    toast(`${r.data.created} ${r.data.created === 1 ? "movimiento cargado" : "movimientos cargados"}${r.data.skipped ? ` (${r.data.skipped} ya estaban)` : ""}`);
    router.refresh();
  }

  const update = (key: number, patch: Partial<Row>) => setRows((rs) => rs?.map((r) => (r.key === key ? { ...r, ...patch } : r)) ?? null);

  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>Importar resumen o extracto</CardTitle>
          <CardDescription>El CSV o PDF de la tarjeta, el banco o Mercado Pago. Revisás todo antes de cargarlo.</CardDescription>
        </div>
      </CardHeader>
      {canSave ? (
        <label className={`flex cursor-pointer flex-col items-center gap-2 rounded-2xl border border-dashed border-border p-5 text-center text-sm text-ink-2 hover:bg-glass/50 ${busy ? "pointer-events-none opacity-60" : ""}`}>
          <FileSpreadsheet className="h-5 w-5 text-ink-3" />
          {busy && !rows ? "Leyendo…" : "Elegir CSV o PDF"}
          <input
            type="file"
            accept=".csv,.txt,.tsv,text/csv,application/pdf"
            className="sr-only"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) read(f);
            }}
          />
        </label>
      ) : (
        <p className="text-sm text-ink-3">Conectá la base de datos para importar.</p>
      )}
      {message && <p className="mt-3 rounded-xl bg-accent-soft p-3 text-xs text-accent">{message}</p>}

      {rows && (
        <Dialog title={`Revisar ${rows.length} movimientos`} onClose={() => setRows(null)}>
          <Field label="¿De qué cuenta o tarjeta es?" hint={account?.kind === "tarjeta" ? "Se cargan como compras con tarjeta: se pagan con el resumen." : "Los gastos salen de esta cuenta."}>
            <Select value={accountId} onChange={(e) => setAccountId(e.target.value)}>
              <option value="">Sin cuenta</option>
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </Select>
          </Field>
          <p className="mt-3 text-[11px] text-ink-3">Los que parecen repetidos o son cuotas de compras anteriores arrancan destildados.</p>
          <ul className="mt-2 divide-y divide-border">
            {rows.map((r) => (
              <li key={r.key} className="flex items-start gap-2.5 py-2.5 text-sm">
                <input type="checkbox" className="mt-1 h-4 w-4 shrink-0 accent-[var(--color-accent)]" checked={r.selected} onChange={(e) => update(r.key, { selected: e.target.checked })} aria-label={`Importar ${r.description}`} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline gap-2">
                    <span className="num shrink-0 text-xs text-ink-3">{fmtDate(r.date)}</span>
                    <span className="min-w-0 flex-1 truncate">{r.description}</span>
                    <span className={`num shrink-0 font-medium ${r.isIncome ? "text-good" : ""}`}>
                      {r.isIncome ? "+" : "−"}
                      {formatARS(r.amountCents)}
                    </span>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5">
                    {!r.isIncome && (
                      <select
                        value={r.category}
                        onChange={(e) => update(r.key, { category: e.target.value })}
                        className="h-7 rounded-lg border border-border bg-glass/60 px-2 text-xs text-ink-2"
                        aria-label="Categoría"
                      >
                        {[...new Set([...CATEGORIES, r.category])].map((c) => (
                          <option key={c}>{c}</option>
                        ))}
                      </select>
                    )}
                    {r.duplicate && <Badge tone="warn">¿Ya cargado?</Badge>}
                    {r.installment && <Badge tone="accent">{`Cuota ${r.installment.number}/${r.installment.total}`}</Badge>}
                  </div>
                </div>
              </li>
            ))}
          </ul>
          <div className="mt-4 flex items-center gap-3">
            <Button disabled={busy || !selected.length} onClick={confirm}>
              {busy ? "Cargando…" : `Cargar ${selected.length}`}
            </Button>
            <span className="num text-xs text-ink-3">Neto {formatARS(net)}</span>
          </div>
        </Dialog>
      )}
    </Card>
  );
}
