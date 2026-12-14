"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Minus, Plus, ShoppingCart, Trash2, Trophy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input, Select } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { CollapsibleSection, TODO_LIST } from "@/components/ui/section";
import { MoneyInput } from "@/components/forms/money-input";
import { send } from "@/lib/client-api";
import { toast } from "@/lib/ui/toast";
import { cn } from "@/lib/utils";
import { cheapest, compareCart, itemEstimate, lineCost } from "@/lib/hogar/compare";
import { AREA_LABEL, STORE_LABEL, STORES, type HomeList, type HomeListItem, type HomeProduct, type Store } from "@/lib/hogar/types";
import type { ISODate } from "@/types/finance";
import { dm, money, qtyLabel } from "./format";
import { ProductDialog } from "./product-dialog";

export interface AccountOpt {
  id: string;
  name: string;
}

/** Lista del súper del mes: alta rápida, carrito, comparación entre súper y "Cerrar compra". */
export function MonthList({ list, products, accounts, today, canSave, spentCents }: { list: HomeList; products: HomeProduct[]; accounts: AccountOpt[]; today: ISODate; canSave: boolean; spentCents: number }) {
  const router = useRouter();
  const byId = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);
  const [text, setText] = useState("");
  const [newProduct, setNewProduct] = useState<string | null>(null);
  const [edit, setEdit] = useState<HomeProduct | null>(null);
  const [checkout, setCheckout] = useState(false);
  const [budgetEdit, setBudgetEdit] = useState(false);
  const [busy, setBusy] = useState(false);

  const open = list.items.filter((i) => i.status !== "comprado");
  const cart = open.filter((i) => i.status === "carrito");
  const bought = list.items.filter((i) => i.status === "comprado");
  const productOf = (i: HomeListItem) => (i.productId ? byId.get(i.productId) ?? null : null);
  const estimate = open.reduce((a, i) => a + (itemEstimate(i, productOf(i)) ?? 0), 0);
  const cmp = compareCart(open.map((i) => ({ qty: i.qty, product: productOf(i) })));
  const linked = open.filter((i) => productOf(i)).length;
  const over = list.budgetCents != null && estimate + spentCents > list.budgetCents;
  const inList = new Set(list.items.map((i) => i.productId));
  const suggestions = products.filter((p) => !inList.has(p.id));

  async function add(e: React.FormEvent) {
    e.preventDefault();
    const name = text.trim();
    if (!name) return;
    const match = products.find((p) => p.name.toLowerCase() === name.toLowerCase());
    if (!match) return setNewProduct(name);
    if (inList.has(match.id) && open.some((i) => i.productId === match.id)) {
      setText("");
      return toast("Ya está en la lista", "info");
    }
    setBusy(true);
    const r = await send(`/api/home/lists/${list.id}/items`, "POST", { productId: match.id, name: match.name, qty: match.usualQty });
    setBusy(false);
    if (!r.ok) return toast(r.error, "bad");
    setText("");
    router.refresh();
  }

  async function patch(i: HomeListItem, body: Record<string, unknown>) {
    const r = await send(`/api/home/items/${i.id}`, "PATCH", body);
    if (!r.ok) return toast(r.error, "bad");
    router.refresh();
  }

  async function remove(i: HomeListItem) {
    const r = await send(`/api/home/items/${i.id}`, "DELETE");
    if (!r.ok) return toast(r.error, "bad");
    router.refresh();
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,8fr)_minmax(0,5fr)] lg:items-start">
      <section className="min-w-0 lg:panel">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 px-1">
          <h2 className="flex items-center gap-2 text-[15px]">
            <ShoppingCart className="h-5 w-5 text-ink-2" strokeWidth={1.7} />
            <span className="font-semibold">{list.name}</span>
          </h2>
          <p className="text-xs text-ink-3">
            {open.length} para comprar{cart.length ? ` · ${cart.length} en el carrito` : ""}
          </p>
        </div>

        {canSave && (
          <form onSubmit={add} className="mb-4">
            <label className="flex h-14 items-center gap-3 rounded-2xl border border-glass/80 bg-glass/45 px-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.8)] focus-within:bg-glass/80 focus-within:ring-4 focus-within:ring-ink/[0.05]">
              <Plus className="h-5 w-5 shrink-0 text-ink-2" strokeWidth={1.7} />
              <input
                list="home-products"
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="Agregar producto, Enter"
                className="min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-ink-3"
                aria-label="Agregar producto a la lista"
              />
              {busy && <Loader2 className="h-4 w-4 animate-spin text-ink-3" />}
              <datalist id="home-products">
                {suggestions.map((p) => (
                  <option key={p.id} value={p.name} />
                ))}
              </datalist>
            </label>
            <p className="mt-1.5 px-1 text-xs text-ink-3">Si no está en tus productos, lo creás y lo buscás en los súper.</p>
          </form>
        )}

        <CollapsibleSection title="Para comprar" count={open.length} open>
          {open.length === 0 ? (
            <p className="px-1 text-sm text-ink-3">Nada pendiente. Marcá productos como “todos los meses” y la lista se arma sola cada mes.</p>
          ) : (
            <ul className={TODO_LIST}>
              {open.map((i) => (
                <ItemRow key={`${i.id}-${i.status}`} item={i} product={productOf(i)} canSave={canSave} onPatch={patch} onRemove={remove} onEdit={setEdit} />
              ))}
            </ul>
          )}
        </CollapsibleSection>
        {bought.length > 0 && (
          <CollapsibleSection title="Comprado" count={bought.length}>
            <ul className={TODO_LIST}>
              {bought.map((i) => (
                <li key={i.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                  <span className="min-w-0 truncate text-ink-2 line-through decoration-ink-3">
                    {qtyLabel(i.qty)} × {i.name}
                  </span>
                  <span className="num shrink-0 text-xs text-ink-3">
                    {money(i.paidCents)}
                    {i.store ? ` · ${i.store}` : ""} {dm(i.purchasedOn)}
                  </span>
                </li>
              ))}
            </ul>
          </CollapsibleSection>
        )}
        {canSave && cart.length > 0 && (
          <div className="sticky bottom-24 mt-3 lg:bottom-4">
            <Button className="w-full" size="lg" onClick={() => setCheckout(true)}>
              <ShoppingCart className="h-4 w-4" />
              Cerrar compra ({cart.length})
            </Button>
          </div>
        )}
      </section>

      <aside className="space-y-4 lg:panel">
        <div className="space-y-1 px-1">
          <p className="text-xs text-ink-3">Estimado de lo que falta</p>
          <p className="num text-2xl font-semibold tracking-tight">{money(estimate)}</p>
          <p className="text-xs text-ink-2">
            Ya gastaste {money(spentCents)} de esta lista.{" "}
            {list.budgetCents != null ? (
              <span className={over ? "text-bad" : "text-good"}>
                Presupuesto {money(list.budgetCents)}
                {over ? `: te pasás por ${money(estimate + spentCents - list.budgetCents)}` : `: te quedan ${money(list.budgetCents - spentCents - estimate)}`}
              </span>
            ) : (
              "Sin presupuesto."
            )}{" "}
            {canSave && (
              <button type="button" className="text-accent underline-offset-2 hover:underline" onClick={() => setBudgetEdit(true)}>
                {list.budgetCents != null ? "Cambiar" : "Poner presupuesto"}
              </button>
            )}
          </p>
        </div>

        <div className="space-y-2">
          <p className="px-1 text-sm font-medium">Dónde conviene</p>
          {linked === 0 ? (
            <p className="px-1 text-xs text-ink-3">Vinculá tus productos con los súper (tocá un producto) para comparar.</p>
          ) : (
            <ul className="space-y-1.5">
              {STORES.map((s) => {
                const t = cmp.byStore[s];
                return (
                  <li key={s} className={cn("flex items-center justify-between rounded-xl border border-glass/80 bg-glass/50 px-3 py-2 text-sm", cmp.best === s && "border-good/40 bg-good-soft")}>
                    <span className="flex items-center gap-1.5">
                      {cmp.best === s && <Trophy className="h-3.5 w-3.5 text-good" />}
                      {STORE_LABEL[s]}
                    </span>
                    <span className="num text-right">
                      {money(t.cents)}
                      {t.missing > 0 && <span className="block text-[11px] text-ink-3">sin precio de {t.missing}</span>}
                    </span>
                  </li>
                );
              })}
              <li className="flex items-center justify-between rounded-xl border border-dashed border-ink/15 px-3 py-2 text-sm">
                <span>
                  Repartido
                  <span className="block text-[11px] text-ink-3">
                    {STORES.filter((s) => cmp.split.byStore[s])
                      .map((s) => `${cmp.split.byStore[s]} en ${STORE_LABEL[s]}`)
                      .join(", ") || "cada cosa donde está más barata"}
                  </span>
                </span>
                <span className="num">{money(cmp.split.cents)}</span>
              </li>
            </ul>
          )}
        </div>
      </aside>

      {newProduct != null && <ProductDialog initialName={newProduct} addToMonth onClose={() => (setNewProduct(null), setText(""))} />}
      {edit && <ProductDialog product={edit} onClose={() => setEdit(null)} />}
      {checkout && <CheckoutDialog list={list} items={cart} productOf={productOf} accounts={accounts} today={today} onClose={() => setCheckout(false)} />}
      {budgetEdit && <BudgetDialog list={list} onClose={() => setBudgetEdit(false)} />}
    </div>
  );
}

function ItemRow({
  item,
  product,
  canSave,
  onPatch,
  onRemove,
  onEdit,
}: {
  item: HomeListItem;
  product: HomeProduct | null;
  canSave: boolean;
  onPatch: (i: HomeListItem, body: Record<string, unknown>) => void;
  onRemove: (i: HomeListItem) => void;
  onEdit: (p: HomeProduct) => void;
}) {
  // Se marca al toque; cuando vuelve el dato guardado, la fila se rearma con su estado (key con el estado).
  const [inCart, setInCart] = useState(item.status === "carrito");
  const best = product ? cheapest(product, item.qty) : null;
  const est = itemEstimate(item, product);
  return (
    <li className="py-2.5">
      <div className="flex items-start gap-3">
        <input
          type="checkbox"
          aria-label={inCart ? "Sacar del carrito" : "Al carrito"}
          className="mt-1 h-5 w-5 shrink-0 accent-[var(--color-ink)]"
          checked={inCart}
          disabled={!canSave}
          onChange={() => {
            setInCart(!inCart);
            onPatch(item, { status: inCart ? "pendiente" : "carrito" });
          }}
        />
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <button type="button" className="min-w-0 text-left text-[15px] leading-snug hover:underline disabled:no-underline" disabled={!product || !canSave} onClick={() => product && onEdit(product)}>
              {item.name}
              {product && <span className="ml-1.5 text-xs text-ink-3">{AREA_LABEL[product.area]}</span>}
            </button>
            <span className="num shrink-0 text-sm">{money(est)}</span>
          </div>
          {product && (
            <div className="mt-1 flex flex-wrap gap-1">
              {STORES.map((s: Store) => {
                const c = lineCost(product, s, item.qty);
                if (!c) return null;
                const p = product.prices[s]!;
                return (
                  <Badge key={s} tone={best?.store === s ? "good" : "neutral"} title={`${STORE_LABEL[s]}: ${p.date}${p.promoLabel ? ` · ${p.promoLabel}` : ""}`}>
                    {STORE_LABEL[s]} {money(c.cents)}
                    {c.units !== item.qty ? ` (${c.units} u.)` : ""}
                    {c.promo ? " · promo" : ""}
                  </Badge>
                );
              })}
              {Object.keys(product.prices).length === 0 && <span className="text-xs text-ink-3">Sin precios todavía: tocá el nombre para vincularlo.</span>}
            </div>
          )}
          {canSave && (
            <div className="mt-1.5 flex items-center gap-1">
              <Button type="button" size="icon" variant="ghost" className="h-7 w-7" aria-label="Uno menos" onClick={() => onPatch(item, { qty: Math.max(0.5, item.qty - 1) })}>
                <Minus className="h-3.5 w-3.5" />
              </Button>
              <span className="num w-8 text-center text-sm">{qtyLabel(item.qty)}</span>
              <Button type="button" size="icon" variant="ghost" className="h-7 w-7" aria-label="Uno más" onClick={() => onPatch(item, { qty: item.qty + 1 })}>
                <Plus className="h-3.5 w-3.5" />
              </Button>
              <Button type="button" size="icon" variant="ghost" className="ml-auto h-7 w-7 text-ink-3" aria-label="Sacar de la lista" onClick={() => onRemove(item)}>
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            </div>
          )}
        </div>
      </div>
    </li>
  );
}

function CheckoutDialog({ list, items, productOf, accounts, today, onClose }: { list: HomeList; items: HomeListItem[]; productOf: (i: HomeListItem) => HomeProduct | null; accounts: AccountOpt[]; today: ISODate; onClose: () => void }) {
  const router = useRouter();
  const [store, setStore] = useState<Store | "otro">("coope");
  const [other, setOther] = useState("");
  const storeTotal = (s: Store | "otro") =>
    items.reduce((a, i) => {
      const p = productOf(i);
      const c = s !== "otro" && p ? lineCost(p, s, i.qty) : null;
      return a + (c?.cents ?? itemEstimate(i, p) ?? 0);
    }, 0);
  const [total, setTotal] = useState(storeTotal("coope"));
  const [accountId, setAccountId] = useState(accounts[0]?.id ?? "");
  const [date, setDate] = useState(today);
  const [method, setMethod] = useState<"debito" | "contado" | "tarjeta" | "transferencia">("debito");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!accountId) return setError("Elegí la cuenta con la que pagaste.");
    setBusy(true);
    const r = await send(`/api/home/lists/${list.id}/checkout`, "POST", {
      itemIds: items.map((i) => i.id),
      totalCents: total,
      accountId,
      date,
      store: store === "otro" ? other.trim() || null : STORE_LABEL[store],
      paymentMethod: method,
    });
    setBusy(false);
    if (!r.ok) return setError(r.error);
    toast("Compra guardada en Movimientos");
    onClose();
    router.refresh();
  }

  return (
    <Dialog title={`Cerrar compra (${items.length})`} onClose={onClose}>
      <form onSubmit={save} className="space-y-4">
        <p className="text-sm text-ink-2">Se guarda un solo movimiento con el total, como el ticket. Cuenta en tu presupuesto y en lo que podés gastar.</p>
        <Field label="Dónde compraste">
          <Select
            value={store}
            onChange={(e) => {
              const v = e.target.value as Store | "otro";
              setStore(v);
              setTotal(storeTotal(v));
            }}
          >
            {STORES.map((s) => (
              <option key={s} value={s}>
                {STORE_LABEL[s]}
              </option>
            ))}
            <option value="otro">Otro</option>
          </Select>
        </Field>
        {store === "otro" && (
          <Field label="Nombre del comercio">
            <Input value={other} onChange={(e) => setOther(e.target.value)} />
          </Field>
        )}
        <Field label="Total que pagaste" hint="Lo que dice el ticket. Arranca con lo estimado para ese súper.">
          <MoneyInput key={store} valueCents={total} onChange={setTotal} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Cuenta">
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
              <option value="debito">Débito</option>
              <option value="transferencia">Transferencia / QR</option>
              <option value="contado">Efectivo</option>
              <option value="tarjeta">Tarjeta de crédito</option>
            </Select>
          </Field>
        </div>
        <Field label="Fecha">
          <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
        {error && <p className="text-sm text-bad">{error}</p>}
        <Button type="submit" className="w-full" disabled={busy || total <= 0}>
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          Guardar compra de {money(total)}
        </Button>
      </form>
    </Dialog>
  );
}

function BudgetDialog({ list, onClose }: { list: HomeList; onClose: () => void }) {
  const router = useRouter();
  const [cents, setCents] = useState(list.budgetCents ?? 0);
  const [busy, setBusy] = useState(false);
  async function save(value: number | null) {
    setBusy(true);
    const r = await send(`/api/home/lists/${list.id}`, "PATCH", { budgetCents: value });
    setBusy(false);
    if (!r.ok) return toast(r.error, "bad");
    onClose();
    router.refresh();
  }
  return (
    <Dialog title="Presupuesto del súper" onClose={onClose}>
      <div className="space-y-4">
        <Field label="Cuánto pensás gastar este mes en el súper" hint="La lista del mes que viene arranca con el mismo número.">
          <MoneyInput valueCents={cents} onChange={setCents} />
        </Field>
        <div className="flex justify-between gap-2">
          <Button variant="ghost" onClick={() => save(null)} disabled={busy}>
            Sin presupuesto
          </Button>
          <Button onClick={() => save(cents || null)} disabled={busy}>
            Guardar
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
