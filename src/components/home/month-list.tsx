"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Minus, Plus, ShoppingCart, Sparkles, Trash2, Trophy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input, Select } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { CollapsibleSection, TODO_LIST } from "@/components/ui/section";
import { Segmented } from "@/components/ui/segmented";
import { Tick } from "@/components/ui/tick";
import { MoneyInput } from "@/components/forms/money-input";
import { send } from "@/lib/client-api";
import { toast } from "@/lib/ui/toast";
import { cn } from "@/lib/utils";
import { compareCart, itemEstimate, lineCost } from "@/lib/hogar/compare";
import { PICK_MODE_LABEL } from "@/lib/hogar/autopick";
import { applyPlan, itemArea, parsePlan, STRATEGIES, STRATEGY_HINT, STRATEGY_LABEL, targetStore, type Assigned, type PlanLine, type ShopPlan } from "@/lib/hogar/shop-plan";
import { AREA_LABEL, AREAS, STORE_LABEL, STORES, type HomeList, type HomeListItem, type HomeProduct, type Store } from "@/lib/hogar/types";
import type { ISODate } from "@/types/finance";
import { dm, money, qtyLabel } from "./format";
import { ProductDialog } from "./product-dialog";
import { LinkItemDialog, QuickAdd } from "./quick-add";
import { PresetDialog } from "./preset-dialog";
import { AutopickDialog, type AutopickTarget } from "./autopick-dialog";
import { Thumb } from "./thumb";

export interface AccountOpt {
  id: string;
  name: string;
}

/** Lista del súper del mes: alta rápida, "Elegir por mí", dónde comprar cada cosa y "Cerrar compra" por súper. */
export function MonthList({ list, products, accounts, today, canSave, spentCents }: { list: HomeList; products: HomeProduct[]; accounts: AccountOpt[]; today: ISODate; canSave: boolean; spentCents: number }) {
  const router = useRouter();
  const byId = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);
  const [newProduct, setNewProduct] = useState<string | null>(null);
  const [edit, setEdit] = useState<HomeProduct | null>(null);
  const [checkout, setCheckout] = useState<{ items: HomeListItem[]; store: Store | null } | null>(null);
  const [linking, setLinking] = useState<HomeListItem | null>(null);
  const [presets, setPresets] = useState(false);
  const [budgetEdit, setBudgetEdit] = useState(false);
  const [autopick, setAutopick] = useState<{ targets: AutopickTarget[]; review: boolean } | null>(null);
  const [emptying, setEmptying] = useState(false);
  const [plan, setPlanState] = useState<ShopPlan>(() => parsePlan(list.shopPlan));

  const open = list.items.filter((i) => i.status !== "comprado");
  const cart = open.filter((i) => i.status === "carrito");
  const bought = list.items.filter((i) => i.status === "comprado");
  const productOf = (i: HomeListItem) => (i.productId ? byId.get(i.productId) ?? null : null);
  const estimate = open.reduce((a, i) => a + (itemEstimate(i, productOf(i)) ?? 0), 0);
  const cmp = compareCart(open.map((i) => ({ qty: i.qty, product: productOf(i) })));
  const lines: PlanLine[] = open.map((i) => {
    const product = productOf(i);
    return { item: i, product, area: itemArea(i, product) };
  });
  const planned = applyPlan(lines, plan);
  const unlinked = planned.lines.filter((l) => !l.product);
  const unpriced = planned.lines.filter((l) => l.product && !l.store);
  const linked = open.length - unlinked.length;
  const over = list.budgetCents != null && estimate + spentCents > list.budgetCents;
  const areasInList = AREAS.filter((a) => lines.some((l) => l.area === a));

  async function savePlan(next: ShopPlan) {
    setPlanState(next);
    const r = await send(`/api/home/lists/${list.id}`, "PATCH", { shopPlan: next });
    if (!r.ok) toast(r.error, "bad");
  }

  function pickTargets(ls: Assigned[]): AutopickTarget[] {
    return ls.map((l) => ({ item: l.item, store: targetStore(plan, l.area, { oneStore: planned.oneStore, areaStores: planned.areaStores }) }));
  }

  async function patch(i: HomeListItem, body: Record<string, unknown>) {
    const r = await send(`/api/home/items/${i.id}`, "PATCH", body);
    if (!r.ok) return toast(r.error, "bad");
    router.refresh();
  }

  /** Destilda todo lo del carrito: vuelve a "para comprar" (no se borra nada). */
  async function emptyCart() {
    setEmptying(true);
    const rs = await Promise.all(cart.map((i) => send(`/api/home/items/${i.id}`, "PATCH", { status: "pendiente" })));
    setEmptying(false);
    const bad = rs.find((r) => !r.ok);
    if (bad && !bad.ok) toast(bad.error, "bad");
    else toast("Carrito vacío");
    router.refresh();
  }

  /** Borra la lista entera (lo que falta comprar y el carrito). Lo ya comprado y los productos quedan. */
  async function deleteList() {
    if (!window.confirm(`¿Eliminar la lista? Se sacan ${open.length === 1 ? "el producto pendiente" : `los ${open.length} productos pendientes`}. Lo ya comprado y tus productos quedan.`)) return;
    const r = await send(`/api/home/lists/${list.id}/items`, "DELETE");
    if (!r.ok) return toast(r.error, "bad");
    toast("Lista eliminada");
    router.refresh();
  }

  async function remove(i: HomeListItem) {
    const r = await send(`/api/home/items/${i.id}`, "DELETE");
    if (!r.ok) return toast(r.error, "bad");
    router.refresh();
  }

  const row = (l: Assigned) => (
    <ItemRow key={`${l.item.id}-${l.item.status}`} item={l.item} product={l.product} assigned={l.store} moved={l.moved} canSave={canSave} onPatch={patch} onRemove={remove} onEdit={setEdit} onLink={setLinking} />
  );
  const groups = STORES.map((s) => ({ store: s, lines: planned.lines.filter((l) => l.store === s) })).filter((g) => g.lines.length);

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,8fr)_minmax(0,5fr)] lg:items-start">
      <section className="min-w-0 lg:panel">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 px-1">
          <h2 className="flex items-center gap-2 text-[15px]">
            <ShoppingCart className="h-5 w-5 text-ink-2" strokeWidth={1.7} />
            <span className="font-semibold">{list.name}</span>
          </h2>
          <div className="flex items-center gap-3">
            <p className="text-xs text-ink-3">
              {open.length} para comprar{cart.length ? ` · ${cart.length} en el carrito` : ""}
            </p>
            {canSave && open.length > 0 && (
              <Button type="button" variant="ghost" size="sm" className="text-bad" onClick={deleteList}>
                <Trash2 className="h-3.5 w-3.5" />
                Eliminar lista
              </Button>
            )}
          </div>
        </div>

        {canSave && (
          <>
            <QuickAdd list={list} products={products} onManual={setNewProduct} />
            <p className="-mt-2 mb-4 px-1 text-xs text-ink-3">
              ¿Arrancás de cero?{" "}
              <button type="button" className="text-accent underline-offset-2 hover:underline" onClick={() => setPresets(true)}>
                Usar una lista prearmada
              </button>
            </p>
          </>
        )}

        {canSave && unlinked.length > 0 && (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-accent/25 bg-accent-soft px-4 py-3">
            <p className="min-w-0 text-sm">
              <span className="font-medium">{unlinked.length === 1 ? "1 producto sin elegir" : `${unlinked.length} productos sin elegir`}</span>
              <span className="block text-xs text-ink-2">Elijo cuál comprar de cada uno ({PICK_MODE_LABEL[plan.mode].toLowerCase()}) y vos revisás.</span>
            </p>
            <Button size="sm" variant="accent" onClick={() => setAutopick({ targets: pickTargets(unlinked), review: false })}>
              <Sparkles className="h-3.5 w-3.5" />
              Elegir por mí
            </Button>
          </div>
        )}

        {open.length === 0 && <p className="px-1 text-sm text-ink-3">Nada pendiente. Marcá productos como “todos los meses” y la lista se arma sola cada mes.</p>}

        {unlinked.length > 0 && (
          <CollapsibleSection title="Sin elegir" count={unlinked.length} open>
            <ul className={TODO_LIST}>{unlinked.map(row)}</ul>
          </CollapsibleSection>
        )}

        {groups.map((g) => {
          const inCart = g.lines.filter((l) => l.item.status === "carrito").map((l) => l.item);
          return (
            <CollapsibleSection key={g.store} title={`${STORE_LABEL[g.store]} · ${money(planned.byStore[g.store].cents)}`} count={g.lines.length} open>
              <ul className={TODO_LIST}>{g.lines.map(row)}</ul>
              {canSave && inCart.length > 0 && (
                <Button variant="outline" size="sm" className="mt-2 w-full" onClick={() => setCheckout({ items: inCart, store: g.store })}>
                  <ShoppingCart className="h-3.5 w-3.5" />
                  Cerrar compra en {STORE_LABEL[g.store]} ({inCart.length})
                </Button>
              )}
            </CollapsibleSection>
          );
        })}

        {unpriced.length > 0 && (
          <CollapsibleSection title="Sin precio en los súper" count={unpriced.length} open>
            <ul className={TODO_LIST}>{unpriced.map(row)}</ul>
          </CollapsibleSection>
        )}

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
          <div className="sticky bottom-24 mt-3 flex gap-2 lg:bottom-4">
            <Button variant="outline" size="lg" className="shrink-0 px-4" onClick={emptyCart} disabled={emptying} aria-label="Vaciar carrito">
              {emptying ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
              <span className="hidden sm:inline">Vaciar carrito</span>
              <span className="sm:hidden">Vaciar</span>
            </Button>
            <Button className="min-w-0 flex-1" size="lg" onClick={() => setCheckout({ items: cart, store: groups.length === 1 ? groups[0].store : null })}>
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

        <div className="space-y-2.5">
          <p className="px-1 text-sm font-medium">Dónde compro</p>
          <Segmented label="Dónde compro" size="sm" options={STRATEGIES.map((v) => ({ value: v, label: STRATEGY_LABEL[v] }))} value={plan.strategy} onChange={(v) => savePlan({ ...plan, strategy: v })} />
          <p className="px-1 text-xs text-ink-3">{STRATEGY_HINT[plan.strategy]}</p>

          {plan.strategy === "un-super" && (
            <Field label="Súper">
              <Select value={plan.store ?? ""} onChange={(e) => savePlan({ ...plan, store: (e.target.value || null) as Store | null })}>
                <option value="">El más barato{planned.oneStore ? ` (hoy ${STORE_LABEL[planned.oneStore]})` : ""}</option>
                {STORES.map((s) => (
                  <option key={s} value={s}>
                    {STORE_LABEL[s]}
                  </option>
                ))}
              </Select>
            </Field>
          )}

          {plan.strategy === "rubro" && (
            <ul className="space-y-1.5">
              {areasInList.map((a) => (
                <li key={a} className="flex items-center justify-between gap-3 text-sm">
                  <span className="px-1">{AREA_LABEL[a]}</span>
                  <Select
                    aria-label={`Dónde comprar ${AREA_LABEL[a]}`}
                    className="h-9 w-40 text-sm"
                    value={plan.areaStores[a] ?? ""}
                    onChange={(e) => {
                      const areaStores = { ...plan.areaStores };
                      if (e.target.value) areaStores[a] = e.target.value as Store;
                      else delete areaStores[a];
                      savePlan({ ...plan, areaStores });
                    }}
                  >
                    <option value="">{planned.areaStores[a] ? `Auto (${STORE_LABEL[planned.areaStores[a]!]})` : "Auto"}</option>
                    {STORES.map((s) => (
                      <option key={s} value={s}>
                        {STORE_LABEL[s]}
                      </option>
                    ))}
                  </Select>
                </li>
              ))}
            </ul>
          )}

          {linked > 0 && (
            <ul className="space-y-1.5">
              {groups.map((g) => (
                <li key={g.store} className="flex items-center justify-between rounded-xl border border-glass/80 bg-glass/50 px-3 py-2 text-sm">
                  <span>
                    {STORE_LABEL[g.store]}
                    <span className="block text-[11px] text-ink-3">{planned.byStore[g.store].count === 1 ? "1 producto" : `${planned.byStore[g.store].count} productos`}</span>
                  </span>
                  <span className="num">{money(planned.byStore[g.store].cents)}</span>
                </li>
              ))}
              <li className="flex items-center justify-between px-3 text-sm font-medium">
                <span>Total con este plan</span>
                <span className="num">{money(planned.total)}</span>
              </li>
            </ul>
          )}
          {planned.lines.some((l) => l.moved) && <p className="px-1 text-[11px] text-ink-3">Lo que no está en el súper elegido va donde sale menos (marcado “no está en …”).</p>}
        </div>

        <div className="space-y-2">
          <p className="px-1 text-sm font-medium">Todo en un súper</p>
          {linked === 0 ? (
            <p className="px-1 text-xs text-ink-3">Elegí tus productos (o tocá “Elegir por mí”) para comparar.</p>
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
            </ul>
          )}
          {canSave && linked > 0 && (
            <button
              type="button"
              className="px-1 text-xs text-accent underline-offset-2 hover:underline"
              onClick={() => setAutopick({ targets: pickTargets(planned.lines.filter((l) => l.product)), review: true })}
            >
              ¿Hay algo más barato que lo que compro?
            </button>
          )}
        </div>
      </aside>

      {newProduct != null && <ProductDialog initialName={newProduct} addToMonth onClose={() => setNewProduct(null)} />}
      {edit && <ProductDialog product={edit} onClose={() => setEdit(null)} />}
      {linking && <LinkItemDialog item={linking} products={products} onClose={() => setLinking(null)} />}
      {presets && <PresetDialog list={list} onClose={() => setPresets(false)} />}
      {autopick && (
        <AutopickDialog list={list} targets={autopick.targets} review={autopick.review} mode={plan.mode} onModeChange={(m) => savePlan({ ...plan, mode: m })} onClose={() => setAutopick(null)} />
      )}
      {checkout && <CheckoutDialog list={list} items={checkout.items} initialStore={checkout.store} productOf={productOf} accounts={accounts} today={today} onClose={() => setCheckout(null)} />}
      {budgetEdit && <BudgetDialog list={list} onClose={() => setBudgetEdit(false)} />}
    </div>
  );
}

function ItemRow({
  item,
  product,
  assigned,
  moved,
  canSave,
  onPatch,
  onRemove,
  onEdit,
  onLink,
}: {
  item: HomeListItem;
  product: HomeProduct | null;
  /** Súper donde se compra según el plan. */
  assigned: Store | null;
  /** El súper del plan no lo tiene. */
  moved: boolean;
  canSave: boolean;
  onPatch: (i: HomeListItem, body: Record<string, unknown>) => void;
  onRemove: (i: HomeListItem) => void;
  onEdit: (p: HomeProduct) => void;
  /** Renglón sin producto (por ejemplo, de una lista prearmada): elegir cuál comprar. */
  onLink: (i: HomeListItem) => void;
}) {
  // Se marca al toque; cuando vuelve el dato guardado, la fila se rearma con su estado (key con el estado).
  const [inCart, setInCart] = useState(item.status === "carrito");
  const est = assigned && product ? lineCost(product, assigned, item.qty)?.cents ?? itemEstimate(item, product) : itemEstimate(item, product);
  return (
    <li className="py-2.5">
      <div className="flex items-start gap-3">
        <span className="relative mt-1 h-5 w-5 shrink-0">
          <input
            type="checkbox"
            aria-label={inCart ? "Sacar del carrito" : "Al carrito"}
            className="block h-5 w-5 cursor-pointer appearance-none rounded-md border border-ink-3/60 bg-surface transition-[background-color,border-color,transform] checked:border-ink checked:bg-ink active:scale-90 disabled:cursor-default disabled:opacity-60"
            checked={inCart}
            disabled={!canSave}
            onChange={() => {
              setInCart(!inCart);
              onPatch(item, { status: inCart ? "pendiente" : "carrito" });
            }}
          />
          <Tick on={inCart} className="pointer-events-none absolute inset-[3px] h-3.5 w-3.5 text-paper" />
        </span>
        <Thumb src={product?.imageUrl} />
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <button type="button" className="min-w-0 text-left text-[15px] leading-snug hover:underline disabled:no-underline" disabled={!canSave} onClick={() => (product ? onEdit(product) : onLink(item))}>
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
                  <Badge key={s} tone={assigned === s ? "good" : "neutral"} title={`${STORE_LABEL[s]}: ${p.date}${p.promoLabel ? ` · ${p.promoLabel}` : ""}`}>
                    {STORE_LABEL[s]} {money(c.cents)}
                    {c.units !== item.qty ? ` (${c.units} u.)` : ""}
                    {c.promo ? " · promo" : ""}
                  </Badge>
                );
              })}
              {Object.keys(product.prices).length === 0 && <span className="text-xs text-ink-3">Sin precios todavía: tocá el nombre para vincularlo.</span>}
              {moved && <span className="text-[11px] text-warn">no está en el súper elegido</span>}
            </div>
          )}
          {!product && canSave && (
            <button type="button" className="mt-1 text-xs text-accent underline-offset-2 hover:underline" onClick={() => onLink(item)}>
              Elegir cuál comprar y ver precios
            </button>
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

function CheckoutDialog({
  list,
  items,
  initialStore,
  productOf,
  accounts,
  today,
  onClose,
}: {
  list: HomeList;
  items: HomeListItem[];
  initialStore: Store | null;
  productOf: (i: HomeListItem) => HomeProduct | null; accounts: AccountOpt[]; today: ISODate; onClose: () => void }) {
  const router = useRouter();
  const [store, setStore] = useState<Store | "otro">(initialStore ?? "coope");
  const [other, setOther] = useState("");
  const storeTotal = (s: Store | "otro") =>
    items.reduce((a, i) => {
      const p = productOf(i);
      const c = s !== "otro" && p ? lineCost(p, s, i.qty) : null;
      return a + (c?.cents ?? itemEstimate(i, p) ?? 0);
    }, 0);
  const [total, setTotal] = useState(() => storeTotal(initialStore ?? "coope"));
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
