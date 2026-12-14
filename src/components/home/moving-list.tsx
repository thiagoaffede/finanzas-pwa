"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ExternalLink, Loader2, PackageCheck, Plus, Trash2, Wand2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input, Select } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { CollapsibleSection, TODO_LIST } from "@/components/ui/section";
import { MoneyInput } from "@/components/forms/money-input";
import { send } from "@/lib/client-api";
import { toast } from "@/lib/ui/toast";
import { cn } from "@/lib/utils";
import { PRIORITY_LABEL, ROOM_LABEL, ROOMS, type HomeList, type HomeListItem, type HomeOwned, type Priority, type Room } from "@/lib/hogar/types";
import type { HomeData } from "@/lib/data/home";
import type { ISODate } from "@/types/finance";
import { dm, money } from "./format";
import type { AccountOpt } from "./month-list";

const STATUS_LABEL: Record<string, string> = { idea: "Idea", elegido: "Elegido", comprado: "Comprado" };

/** Lista de la mudanza por ambiente, con lo que falta contra lo ahorrado en el objetivo. */
export function MovingList({ list, goal, owned, accounts, today, canSave }: { list: HomeList; goal: HomeData["goal"]; owned: HomeOwned[]; accounts: AccountOpt[]; today: ISODate; canSave: boolean }) {
  const router = useRouter();
  const [adding, setAdding] = useState(false);
  const [edit, setEdit] = useState<HomeListItem | null>(null);
  const [buy, setBuy] = useState<HomeListItem | null>(null);
  const [busy, setBusy] = useState(false);

  const pending = list.items.filter((i) => i.status !== "comprado");
  const bought = list.items.filter((i) => i.status === "comprado");
  const sum = (xs: HomeListItem[]) => xs.reduce((a, i) => a + (i.estimateCents ?? 0) * i.qty, 0);
  const before = pending.filter((i) => i.priority !== "despues");
  const after = pending.filter((i) => i.priority === "despues");
  const beforeCents = sum(before);
  const afterCents = sum(after);
  const spent = bought.reduce((a, i) => a + (i.paidCents ?? 0), 0);
  const noPrice = pending.filter((i) => i.estimateCents == null).length;
  const saved = goal?.savedCents ?? 0;
  const ownedNames = new Set(owned.map((o) => o.name.trim().toLowerCase()));

  async function loadTemplate() {
    setBusy(true);
    const r = await send<{ items: number; owned: number }>("/api/home/template", "POST");
    setBusy(false);
    if (!r.ok) return toast(r.error, "bad");
    toast(`Listo: ${r.data.items} cosas en la lista y ${r.data.owned} en Lo que tengo`);
    router.refresh();
  }

  async function setStatus(i: HomeListItem, status: string) {
    if (status === "comprado") return setBuy(i);
    const r = await send(`/api/home/items/${i.id}`, "PATCH", { status });
    if (!r.ok) return toast(r.error, "bad");
    router.refresh();
  }

  const rooms = ROOMS.filter((r) => pending.some((i) => (i.room ?? "otros") === r));

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,8fr)_minmax(0,5fr)] lg:items-start">
      <section className="min-w-0 space-y-2 lg:panel">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2 px-1">
          <h2 className="text-[15px] font-semibold">Para la mudanza</h2>
          {canSave && (
            <Button size="sm" variant="outline" onClick={() => setAdding(true)}>
              <Plus className="h-4 w-4" /> Agregar
            </Button>
          )}
        </div>
        {list.items.length === 0 && (
          <div className="space-y-3 rounded-2xl border border-dashed border-ink/15 p-4 text-sm text-ink-2">
            <p>Todavía no hay nada. Podés cargar la lista que armamos (sommier, lavarropas, ropa de cama, bazar, higiene, limpieza y la tele) y editarla.</p>
            {canSave && (
              <Button size="sm" onClick={loadTemplate} disabled={busy}>
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Wand2 className="h-4 w-4" />}
                Cargar la lista que armamos
              </Button>
            )}
          </div>
        )}
        {rooms.map((room) => {
          const items = pending.filter((i) => (i.room ?? "otros") === room);
          return (
            <CollapsibleSection key={room} title={ROOM_LABEL[room]} sub={money(sum(items))} count={items.length} open>
              <ul className={TODO_LIST}>
                {items.map((i) => (
                  <li key={i.id} className="py-2.5">
                    <div className="flex items-start justify-between gap-3">
                      <button type="button" className="min-w-0 text-left text-[15px] leading-snug hover:underline" disabled={!canSave} onClick={() => setEdit(i)}>
                        {i.name}
                        {ownedNames.has(i.name.trim().toLowerCase()) && <span className="ml-1.5 text-xs text-warn">ya lo tenés</span>}
                      </button>
                      <span className={cn("num shrink-0 text-sm", i.estimateCents == null && "text-ink-3")}>{i.estimateCents == null ? "sin precio" : money(i.estimateCents * i.qty)}</span>
                    </div>
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      <Badge tone={i.priority === "despues" ? "neutral" : "accent"}>{PRIORITY_LABEL[i.priority ?? "antes"]}</Badge>
                      {i.notes && <span className="text-xs text-ink-3">{i.notes}</span>}
                      {i.link && (
                        <a href={i.link} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs text-accent">
                          Link <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                      {canSave && (
                        <Select aria-label="Estado" className="ml-auto h-8 w-auto py-0 text-xs" value={i.status} onChange={(e) => setStatus(i, e.target.value)}>
                          {["idea", "elegido", "comprado"].map((s) => (
                            <option key={s} value={s}>
                              {STATUS_LABEL[s]}
                            </option>
                          ))}
                        </Select>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </CollapsibleSection>
          );
        })}
        {bought.length > 0 && (
          <CollapsibleSection title="Comprado" sub={money(spent)} count={bought.length}>
            <ul className={TODO_LIST}>
              {bought.map((i) => (
                <li key={i.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                  <span className="flex min-w-0 items-center gap-2 text-ink-2">
                    <PackageCheck className="h-4 w-4 shrink-0 text-good" />
                    <span className="truncate">{i.name}</span>
                  </span>
                  <span className="num shrink-0 text-xs text-ink-3">
                    {money(i.paidCents)} {dm(i.purchasedOn)}
                  </span>
                </li>
              ))}
            </ul>
          </CollapsibleSection>
        )}
      </section>

      <aside className="order-first space-y-4 lg:order-none lg:panel">
        <div className="space-y-1 px-1">
          <p className="text-xs text-ink-3">Te falta comprar antes de mudarte</p>
          <p className="num text-2xl font-semibold tracking-tight">{money(beforeCents)}</p>
          {noPrice > 0 && <p className="text-xs text-warn">{noPrice} sin precio todavía: el total va a ser más.</p>}
          <p className="text-xs text-ink-2">
            Después: {money(afterCents)} · Ya gastado: {money(spent)}
          </p>
        </div>
        {goal ? (
          <div className="space-y-2 rounded-2xl border border-glass/80 bg-glass/50 p-3 text-sm">
            <p className="flex justify-between">
              <span>{goal.name}: ahorrado</span>
              <span className="num">{money(saved)}</span>
            </p>
            <Progress value={beforeCents > 0 ? Math.min(100, (saved / beforeCents) * 100) : 100} tone={saved >= beforeCents ? "good" : "warn"} />
            <p className={cn("text-xs", saved >= beforeCents ? "text-good" : "text-warn")}>
              {saved >= beforeCents ? `Te alcanza y te sobran ${money(saved - beforeCents)}.` : `Te faltan ${money(beforeCents - saved)} para lo de antes de mudarte.`}
            </p>
            <p className="text-xs text-ink-3">El objetivo también tiene que cubrir la entrada del depto: esto es solo lo de equipar.</p>
          </div>
        ) : (
          <p className="px-1 text-xs text-ink-3">No encontré un objetivo “Mudanza” para comparar con lo ahorrado.</p>
        )}
      </aside>

      {adding && <ItemDialog listId={list.id} onClose={() => setAdding(false)} />}
      {edit && <ItemDialog listId={list.id} item={edit} onClose={() => setEdit(null)} />}
      {buy && <BuyDialog item={buy} hasGoal={Boolean(goal)} savedCents={saved} accounts={accounts} today={today} onClose={() => setBuy(null)} />}
    </div>
  );
}

function ItemDialog({ listId, item, onClose }: { listId: string; item?: HomeListItem; onClose: () => void }) {
  const router = useRouter();
  const [name, setName] = useState(item?.name ?? "");
  const [room, setRoom] = useState<Room>(item?.room ?? "cocina");
  const [priority, setPriority] = useState<Priority>(item?.priority ?? "antes");
  const [estimate, setEstimate] = useState(item?.estimateCents ?? 0);
  const [link, setLink] = useState(item?.link ?? "");
  const [notes, setNotes] = useState(item?.notes ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return setError("Poné qué es.");
    setBusy(true);
    const body = { name: name.trim(), room, priority, estimateCents: estimate || null, link: link.trim() || null, notes: notes.trim() || null };
    const r = item ? await send(`/api/home/items/${item.id}`, "PATCH", body) : await send(`/api/home/lists/${listId}/items`, "POST", { ...body, status: "idea" });
    setBusy(false);
    if (!r.ok) return setError(r.error);
    onClose();
    router.refresh();
  }

  async function remove() {
    if (!item) return;
    setBusy(true);
    const r = await send(`/api/home/items/${item.id}`, "DELETE");
    setBusy(false);
    if (!r.ok) return setError(r.error);
    onClose();
    router.refresh();
  }

  return (
    <Dialog title={item ? "Editar" : "Agregar a la mudanza"} onClose={onClose}>
      <form onSubmit={save} className="space-y-4">
        <Field label="Qué">
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Ej. Mesa y 2 sillas" autoFocus={!item} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Ambiente">
            <Select value={room} onChange={(e) => setRoom(e.target.value as Room)}>
              {ROOMS.map((r) => (
                <option key={r} value={r}>
                  {ROOM_LABEL[r]}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Cuándo">
            <Select value={priority} onChange={(e) => setPriority(e.target.value as Priority)}>
              <option value="antes">Antes de mudarme</option>
              <option value="despues">Después</option>
            </Select>
          </Field>
        </div>
        <Field label="Precio estimado">
          <MoneyInput valueCents={estimate} onChange={setEstimate} />
        </Field>
        <Field label="Link (opcional)">
          <Input value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://…" />
        </Field>
        <Field label="Nota (opcional)">
          <Input value={notes} onChange={(e) => setNotes(e.target.value)} />
        </Field>
        {error && <p className="text-sm text-bad">{error}</p>}
        <div className="flex items-center justify-between">
          {item ? (
            <Button type="button" variant="ghost" className="text-bad" onClick={remove} disabled={busy}>
              <Trash2 className="h-4 w-4" /> Borrar
            </Button>
          ) : (
            <span />
          )}
          <Button type="submit" disabled={busy}>
            Guardar
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

function BuyDialog({ item, hasGoal, savedCents, accounts, today, onClose }: { item: HomeListItem; hasGoal: boolean; savedCents: number; accounts: AccountOpt[]; today: ISODate; onClose: () => void }) {
  const router = useRouter();
  const [paid, setPaid] = useState((item.estimateCents ?? 0) * item.qty);
  const [accountId, setAccountId] = useState(accounts[0]?.id ?? "");
  const [date, setDate] = useState(today);
  const [store, setStore] = useState("");
  // Solo arranca prendido si lo ahorrado alcanza para pagarlo.
  const [fromGoal, setFromGoal] = useState(hasGoal && item.priority !== "despues" && savedCents >= (item.estimateCents ?? 0) * item.qty);
  const [method, setMethod] = useState<"debito" | "transferencia" | "contado" | "tarjeta" | "cuotas">("transferencia");
  const [cuotas, setCuotas] = useState(3);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!accountId) return setError("Elegí la cuenta con la que pagaste.");
    setBusy(true);
    const r = await send(`/api/home/items/${item.id}/buy`, "POST", {
      paidCents: paid,
      accountId,
      date,
      store: store.trim() || null,
      fromGoal,
      paymentMethod: method,
      installmentsCount: method === "cuotas" ? cuotas : undefined,
    });
    setBusy(false);
    if (!r.ok) return setError(r.error);
    toast("Comprado: quedó en Movimientos y en Lo que tengo");
    onClose();
    router.refresh();
  }

  return (
    <Dialog title={`Comprar: ${item.name}`} onClose={onClose}>
      <form onSubmit={save} className="space-y-4">
        <Field label="Cuánto pagaste">
          <MoneyInput valueCents={paid} onChange={setPaid} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Cuenta o tarjeta">
            <Select value={accountId} onChange={(e) => setAccountId(e.target.value)}>
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Cómo">
            <Select value={method} onChange={(e) => setMethod(e.target.value as typeof method)}>
              <option value="transferencia">Transferencia</option>
              <option value="debito">Débito</option>
              <option value="contado">Efectivo</option>
              <option value="tarjeta">Tarjeta (1 pago)</option>
              <option value="cuotas">Tarjeta en cuotas</option>
            </Select>
          </Field>
        </div>
        {method === "cuotas" && (
          <Field label="Cuotas">
            <Input type="number" min={2} max={60} className="num" value={cuotas} onChange={(e) => setCuotas(Number(e.target.value) || 3)} />
          </Field>
        )}
        <div className="grid grid-cols-2 gap-3">
          <Field label="Fecha">
            <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <Field label="Dónde (opcional)">
            <Input value={store} onChange={(e) => setStore(e.target.value)} />
          </Field>
        </div>
        {hasGoal && (
          <label className="flex items-center justify-between gap-3 text-sm">
            <span>
              Lo pago con lo ahorrado en Mudanza
              <span className="block text-xs text-ink-3">Saca la plata del objetivo a esa cuenta, así el objetivo baja y el saldo cierra. Hoy tenés {money(savedCents)} ahorrado.</span>
            </span>
            <input type="checkbox" role="switch" className="switch" checked={fromGoal} onChange={(e) => setFromGoal(e.target.checked)} />
          </label>
        )}
        {error && <p className="text-sm text-bad">{error}</p>}
        <Button type="submit" className="w-full" disabled={busy || paid <= 0}>
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          Guardar compra de {money(paid)}
        </Button>
      </form>
    </Dialog>
  );
}
