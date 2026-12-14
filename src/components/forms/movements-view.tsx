"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronRight, Paperclip, Pencil, Trash2 } from "lucide-react";
import { SwipeRow } from "@/components/ui/swipe-row";
import { IconTile } from "@/components/ui/grouped-list";
import { LOAN_CATEGORY, isLoan } from "@/lib/labels";
import { categoryStyle, TRANSFER_STYLE } from "@/lib/ui/category-style";
import { toast } from "@/lib/ui/toast";
import { shrinkImage } from "./document-upload";
import { TransferDialog } from "./transfer-dialog";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input, Select } from "@/components/ui/input";
import { MoneyInput } from "./money-input";
import { CATEGORIES, type BudgetHint, type SalaryHint } from "./quick-expense";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { QuickExpense } from "./quick-expense";
import { readQueue, type QueuedTransaction } from "@/lib/offline-queue";
import { formatARS, formatUSD } from "@/lib/finance/money";
import { send } from "@/lib/client-api";
import type { TransferView, TxView } from "@/lib/data/context";
import type { MovementFilters } from "@/lib/data/repository";
import { MovementFiltersBar } from "./movement-filters";
import type { CategoryHints } from "@/lib/finance/category-guess";

const METHOD: Record<string, string> = { contado: "Efectivo", debito: "Débito", tarjeta: "Tarjeta", cuotas: "Cuotas", transferencia: "Transf." };
const fmtDate = (d: string) => d.slice(8, 10) + "/" + d.slice(5, 7);

type Account = { id: string; name: string; kind: string; currency?: "ARS" | "USD"; balanceCents?: number };

export function MovementsView({
  transactions,
  canSave,
  accounts = [],
  salary = null,
  nextPayday,
  transfers = [],
  budgets = [],
  filters = null,
  month,
  categoryHints,
  pendingOwed,
}: {
  categoryHints?: CategoryHints;
  /** Lo que te deben de cualquier mes (sin filtros). */
  pendingOwed?: TxView[];
  filters?: MovementFilters | null;
  month?: string;
  budgets?: BudgetHint[];
  transfers?: TransferView[];
  transactions: TxView[];
  canSave: boolean;
  accounts?: Account[];
  salary?: SalaryHint | null;
  nextPayday?: string;
}) {
  const [editing, setEditing] = useState<TxView | null>(null);
  const [editingTransfer, setEditingTransfer] = useState<TransferView | null>(null);
  const accountName = new Map(accounts.map((a) => [a.id, a.name]));
  const accountCur = new Map(accounts.map((a) => [a.id, a.currency ?? "ARS"]));
  const router = useRouter();
  const [local, setLocal] = useState<QueuedTransaction[]>([]);
  useEffect(() => queueMicrotask(() => setLocal(readQueue())), []);
  const shownLocal = filters ? [] : local;

  const rows = [
    ...shownLocal.map((t) => ({
      id: t.clientId,
      date: t.date,
      description: t.description ?? "",
      category: t.category ?? "",
      amountCents: t.amountCents,
      paymentMethod: t.paymentMethod,
      installments: t.installmentsCount,
      owedByName: t.owedByName ?? undefined,
      owedCents: t.owedCents,
      reimbursedCents: 0,
      isIncome: t.isIncome,
      accountId: t.accountId,
      billId: null,
      salaryPeriod: t.salaryPeriod ?? null,
      local: true,
    })),
    ...transactions.map((t) => ({ ...t, local: false })),
  ].sort((a, b) => b.date.localeCompare(a.date));

  const items = [
    ...rows.map((r) => ({ kind: "tx" as const, date: r.date, r })),
    ...transfers.map((t) => ({ kind: "transfer" as const, date: t.date, t })),
  ].sort((a, b) => b.date.localeCompare(a.date));

  // Lo pendiente de cualquier mes (si viene) y lo de este mes que ya te devolvieron.
  const owed = pendingOwed
    ? [...pendingOwed.map((t) => ({ ...t, local: false })), ...rows.filter((r) => !r.isIncome && r.owedByName && r.owedCents > 0 && r.reimbursedCents >= r.owedCents)]
    : rows.filter((r) => !r.isIncome && r.owedByName && r.owedCents > 0);
  const owedTotal = owed.reduce((s, r) => s + Math.max(0, r.owedCents - r.reimbursedCents), 0);
  const net = rows.reduce((s, r) => s + (r.isIncome ? r.amountCents : -r.amountCents), 0);

  async function markReimbursed(id: string, cents: number) {
    const r = await send(`/api/transactions/${id}`, "PATCH", { reimbursedCents: cents });
    if (r.ok) {
      toast("Marcado como devuelto");
      router.refresh();
    } else toast(r.error, "bad");
  }

  async function removeTx(tx: TxView) {
    const r = await deleteTransaction(tx);
    if (r === null) return;
    if (r.ok) {
      toast("Movimiento borrado");
      router.refresh();
    } else toast(r.error, "bad");
  }

  return (
    <div className="space-y-4">
      <Suspense>
        <QuickExpense
          accounts={accounts.filter((a) => a.currency !== "USD")}
          salary={salary}
          nextPayday={nextPayday}
          budgets={budgets}
          categoryHints={categoryHints}
          onSynced={() => {
            setLocal(readQueue());
            router.refresh();
          }}
          onQueued={(tx) => setLocal((l) => [...l.filter((x) => x.clientId !== tx.clientId), tx])}
        />
      </Suspense>
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="min-w-0 lg:col-span-2">
          <CardHeader>
            <CardTitle>{filters ? `${rows.length === 300 ? "Más de 300" : rows.length} ${rows.length === 1 ? "resultado" : "resultados"}` : "Movimientos del mes"}</CardTitle>
            <span className="num text-xs text-ink-3">Neto {formatARS(net)}</span>
          </CardHeader>
          {month && <MovementFiltersBar filters={filters} month={month} accounts={accounts} />}
          {items.length === 0 ? (
            <p className="text-sm text-ink-3">{filters ? "No hay movimientos con esos filtros." : "Todavía no cargaste movimientos este mes."}</p>
          ) : (
            <ul className="-mx-2">
              {items.map((it) => {
                if (it.kind === "transfer") {
                  const t = it.t;
                  return (
                    <li key={`tr-${t.id}`}>
                      <SwipeRow id={`tr-${t.id}`} className="rounded-xl" actions={canSave ? [{ label: "Editar", icon: Pencil, tone: "accent", onAction: () => setEditingTransfer(t) }] : []}>
                        <button
                          type="button"
                          disabled={!canSave}
                          onClick={() => setEditingTransfer(t)}
                          className="flex w-full items-center gap-3 rounded-xl px-2 text-left text-sm transition-colors active:bg-ink/[0.05] disabled:cursor-default"
                        >
                          <IconTile icon={TRANSFER_STYLE.icon} tint={TRANSFER_STYLE.tint} />
                          <div className="flex min-w-0 flex-1 items-center gap-3 border-t border-border/80 py-2.5 [li:first-child_&]:border-t-0">
                            <div className="min-w-0 flex-1">
                              <p className="truncate">
                                {accountName.get(t.fromAccountId) ?? "Cuenta"} → {accountName.get(t.toAccountId) ?? "Cuenta"}
                              </p>
                              <p className="text-[11px] text-ink-3">
                                <span className="num">{fmtDate(t.date)}</span> · Transferencia{t.note ? ` · ${t.note}` : ""}
                              </p>
                            </div>
                            <span className="num shrink-0 font-medium text-ink-2">
                              {(accountCur.get(t.fromAccountId) === "USD" ? formatUSD : formatARS)(t.amountCents)}
                              {t.toAmountCents ? ` → ${(accountCur.get(t.toAccountId) === "USD" ? formatUSD : formatARS)(t.toAmountCents)}` : ""}
                            </span>
                            {canSave && <ChevronRight className="h-4 w-4 shrink-0 text-ink-3/70" aria-hidden />}
                          </div>
                        </button>
                      </SwipeRow>
                    </li>
                  );
                }
                const r = it.r;
                const style = categoryStyle(r.category, r.isIncome);
                const editable = canSave && !r.local;
                return (
                  <li key={r.id}>
                    <SwipeRow
                      id={r.id}
                      className="rounded-xl"
                      actions={
                        editable && "documentId" in r
                          ? [
                              { label: "Editar", icon: Pencil, tone: "accent", onAction: () => setEditing(r) },
                              { label: "Borrar", icon: Trash2, tone: "bad", onAction: () => removeTx(r) },
                            ]
                          : []
                      }
                    >
                      <button
                        type="button"
                        disabled={!editable}
                        onClick={() => setEditing(r)}
                        className="flex w-full items-center gap-3 rounded-xl px-2 text-left text-sm transition-colors active:bg-ink/[0.05] disabled:cursor-default"
                      >
                        <IconTile icon={style.icon} tint={style.tint} />
                        <div className="flex min-w-0 flex-1 items-center gap-3 border-t border-border/80 py-2.5 [li:first-child_&]:border-t-0">
                          <div className="min-w-0 flex-1">
                            <p className="truncate">{r.description}</p>
                            <p className="text-[11px] text-ink-3">
                              <span className="num">{fmtDate(r.date)}</span>
                              {" · "}
                              {r.isIncome ? (r.salaryPeriod ? "Sueldo" : isLoan(r.category) ? "Préstamo" : "Ingreso") : `${r.category} · ${METHOD[r.paymentMethod]}`}
                              {r.installments > 1 ? ` ${r.installments}x` : ""}
                              {r.accountId && accountName.get(r.accountId) ? ` · ${accountName.get(r.accountId)}` : ""}
                              {r.local && " · pendiente de sincronizar"}
                              {"documentId" in r && r.documentId && <Paperclip className="ml-1 inline h-3 w-3 align-[-1px]" aria-label="Con ticket" />}
                            </p>
                          </div>
                          <span className={`num shrink-0 font-medium ${r.isIncome ? "text-good" : ""}`}>
                            {r.isIncome ? "+" : "−"}
                            {formatARS(r.amountCents)}
                          </span>
                          {editable && <ChevronRight className="h-4 w-4 shrink-0 text-ink-3/70" aria-hidden />}
                        </div>
                      </button>
                    </SwipeRow>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Gastos a recuperar</CardTitle>
              <CardDescription>{owedTotal > 0 ? `Te deben ${formatARS(owedTotal)} en total. No cuenta como gasto tuyo.` : "No cuentan como gasto tuyo."}</CardDescription>
            </div>
          </CardHeader>
          {owed.length === 0 ? (
            <p className="text-sm text-ink-3">Nadie te debe nada.</p>
          ) : (
            <ul className="space-y-2 text-sm">
              {owed.map((r) => {
                const settled = r.reimbursedCents >= r.owedCents;
                return (
                  <li key={r.id} className="flex items-center justify-between gap-2">
                    <span className="min-w-0 truncate">
                      {r.owedByName} <span className="text-xs text-ink-3">· {r.description} · {r.date.slice(8, 10)}/{r.date.slice(5, 7)}</span>
                    </span>
                    <span className="flex shrink-0 items-center gap-2">
                      <Badge tone={settled ? "good" : "accent"}>{settled ? "Devuelto" : formatARS(r.owedCents - r.reimbursedCents)}</Badge>
                      {canSave && !r.local && !settled && (
                        <Button variant="ghost" size="sm" onClick={() => markReimbursed(r.id, r.owedCents)}>
                          Me pagó
                        </Button>
                      )}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>
      {editingTransfer && <TransferDialog accounts={accounts} transfer={editingTransfer} onClose={() => setEditingTransfer(null)} />}
      {editing && <TxEditor tx={editing} accounts={accounts.filter((a) => a.currency !== "USD")} onClose={() => setEditing(null)} />}
    </div>
  );
}

/** Borra un movimiento después de confirmar. `null` si te arrepentiste. */
async function deleteTransaction(tx: TxView) {
  const extra = tx.billId ? " La boleta vuelve a quedar como pendiente." : tx.installments > 1 ? " También se borran sus cuotas." : "";
  if (!window.confirm(`¿Borrar "${tx.description}"?${extra}`)) return null;
  return send(`/api/transactions/${tx.id}`, "DELETE");
}

/** Editar o borrar un movimiento ya cargado. */
function TxEditor({ tx, accounts, onClose }: { tx: TxView; accounts: Account[]; onClose: () => void }) {
  const router = useRouter();
  const [amount, setAmount] = useState(tx.amountCents);
  const [description, setDescription] = useState(tx.description);
  const [category, setCategory] = useState(tx.category);
  const [loanIn, setLoanIn] = useState(isLoan(tx.category));
  const [date, setDate] = useState(tx.date);
  const [accountId, setAccountId] = useState(tx.accountId ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    if (amount <= 0) return setError("Poné un monto.");
    setBusy(true);
    const r = await send(`/api/transactions/${tx.id}`, "PATCH", {
      amountCents: amount,
      description: description.trim() || null,
      ...(tx.isIncome ? (loanIn !== isLoan(tx.category) ? { category: loanIn ? LOAN_CATEGORY : "Ingresos" } : {}) : { category }),
      date,
      accountId: accountId || null,
    });
    setBusy(false);
    if (!r.ok) return setError(r.error);
    toast("Cambios guardados");
    onClose();
    router.refresh();
  }

  async function remove() {
    setBusy(true);
    const r = await deleteTransaction(tx);
    setBusy(false);
    if (r === null) return;
    if (!r.ok) return setError(r.error);
    toast("Movimiento borrado");
    onClose();
    router.refresh();
  }

  return (
    <Dialog title={tx.isIncome ? "Editar ingreso" : "Editar gasto"} onClose={onClose}>
      <div className="grid gap-3">
        <Field label="Monto" hint={tx.installments > 1 ? `Total de la compra; se reparte en ${tx.installments} cuotas.` : undefined}>
          <MoneyInput valueCents={amount} onChange={setAmount} />
        </Field>
        <Field label="Detalle">
          <Input value={description} onChange={(e) => setDescription(e.target.value)} maxLength={200} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Fecha">
            <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
          {!tx.isIncome && (
            <Field label="Categoría">
              <Select value={category} onChange={(e) => setCategory(e.target.value)}>
                {[...new Set([...CATEGORIES, category])].map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </Select>
            </Field>
          )}
        </div>
        {tx.isIncome && !tx.salaryPeriod && (
          <label className="flex items-center gap-3 rounded-xl bg-surface-muted px-3 py-2.5 text-sm">
            <span className="min-w-0 flex-1">
              Es un préstamo
              <span className="block text-[11px] text-ink-3">Suma a la cuenta, pero no cuenta como ingreso.</span>
            </span>
            <input type="checkbox" role="switch" className="switch" checked={loanIn} onChange={(e) => setLoanIn(e.target.checked)} />
          </label>
        )}
        {!tx.isIncome && <TicketField txId={tx.id} documentId={tx.documentId ?? null} />}
        {accounts.length > 0 && (
          <Field label={tx.isIncome ? "Entró en" : "Salió de"}>
            <Select value={accountId} onChange={(e) => setAccountId(e.target.value)}>
              <option value="">Sin cuenta</option>
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </Select>
          </Field>
        )}
      </div>
      {error && <p className="mt-3 text-xs text-bad">{error}</p>}
      <div className="mt-5 flex items-center gap-2">
        <Button disabled={busy} onClick={save}>
          Guardar cambios
        </Button>
        <Button variant="ghost" disabled={busy} onClick={remove} className="ml-auto text-bad">
          <Trash2 className="h-3.5 w-3.5" /> Borrar
        </Button>
      </div>
    </Dialog>
  );
}

/** Foto o PDF del ticket: se sube al toque (no hace falta "Guardar cambios"). */
function TicketField({ txId, documentId }: { txId: string; documentId: string | null }) {
  const router = useRouter();
  const [docId, setDocId] = useState(documentId);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function upload(original: File) {
    setBusy(true);
    setError(null);
    const form = new FormData();
    form.append("file", await shrinkImage(original));
    const res = await fetch(`/api/transactions/${txId}/ticket`, { method: "POST", body: form }).catch(() => null);
    const data = await res?.json().catch(() => ({}));
    setBusy(false);
    if (!res?.ok) return setError(data?.error ?? "No se pudo subir. Probá de nuevo con conexión.");
    setDocId(data.documentId);
    router.refresh();
  }

  async function remove() {
    if (!window.confirm("¿Sacar la foto del ticket?")) return;
    setBusy(true);
    const r = await send(`/api/transactions/${txId}/ticket`, "DELETE");
    setBusy(false);
    if (!r.ok) return setError(r.error);
    setDocId(null);
    router.refresh();
  }

  return (
    <Field label="Ticket" hint={error ?? undefined}>
      <div className="flex flex-wrap items-center gap-2">
        {docId && (
          <Button asChild variant="outline" size="sm">
            <a href={`/api/documents/${docId}`} target="_blank" rel="noreferrer">
              <Paperclip className="h-3.5 w-3.5" /> Ver ticket
            </a>
          </Button>
        )}
        <label className={`inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-xl border border-border px-3 text-xs text-ink-2 hover:bg-glass/60 ${busy ? "pointer-events-none opacity-50" : ""}`}>
          {busy ? "Subiendo…" : docId ? "Cambiar foto" : "Agregar foto o PDF"}
          <input
            type="file"
            accept="image/*,application/pdf"
            className="sr-only"
            disabled={busy}
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) upload(f);
            }}
          />
        </label>
        {docId && (
          <Button variant="ghost" size="sm" disabled={busy} onClick={remove} className="text-bad">
            Sacar
          </Button>
        )}
      </div>
    </Field>
  );
}
