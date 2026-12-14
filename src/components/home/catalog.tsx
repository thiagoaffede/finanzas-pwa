"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Plus, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { CollapsibleSection, TODO_LIST } from "@/components/ui/section";
import { send } from "@/lib/client-api";
import { toast } from "@/lib/ui/toast";
import { cheapest, unitPrice } from "@/lib/hogar/compare";
import { AREA_LABEL, AREAS, STORE_LABEL, STORE_SOURCE, STORES, type HomeProduct } from "@/lib/hogar/types";
import type { HomePricesSync } from "@/lib/hogar/refresh";
import { dm, money, qtyLabel } from "./format";
import { Thumb } from "./thumb";
import { ProductDialog } from "./product-dialog";

/** Catálogo: tus productos por rubro, con el precio de hoy en cada súper. */
export function Catalog({ products, sync, carrefour, canSave }: { products: HomeProduct[]; sync: HomePricesSync | null; carrefour: { date: string | null; count: number }; canSave: boolean }) {
  const router = useRouter();
  const [edit, setEdit] = useState<HomeProduct | null>(null);
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState<"" | "rapido" | "todo">("");

  async function refresh(carrefourToo: boolean) {
    setBusy(carrefourToo ? "todo" : "rapido");
    const r = await send<HomePricesSync>("/api/home/prices", "POST", { carrefour: carrefourToo });
    setBusy("");
    if (!r.ok) return toast(r.error, "bad");
    toast(r.data.errors.length ? `Actualizado con avisos: ${r.data.errors[0]}` : "Precios actualizados", r.data.errors.length ? "info" : "good", 4000);
    router.refresh();
  }

  const areas = AREAS.filter((a) => products.some((p) => p.area === a));
  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,8fr)_minmax(0,5fr)] lg:items-start">
      <section className="min-w-0 space-y-2 lg:panel">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2 px-1">
          <h2 className="text-[15px] font-semibold">Tus productos</h2>
          {canSave && (
            <Button size="sm" variant="outline" onClick={() => setAdding(true)}>
              <Plus className="h-4 w-4" /> Nuevo
            </Button>
          )}
        </div>
        {products.length === 0 && <p className="px-1 text-sm text-ink-3">Todavía no cargaste productos. Agregalos desde “Este mes” o con “Nuevo”.</p>}
        {areas.map((a) => {
          const items = products.filter((p) => p.area === a);
          return (
            <CollapsibleSection key={a} title={AREA_LABEL[a]} count={items.length} open>
              <ul className={TODO_LIST}>
                {items.map((p) => {
                  const best = cheapest(p, 1);
                  return (
                    <li key={p.id} className="flex items-start gap-3 py-2.5">
                      <Thumb src={p.imageUrl} />
                      <button type="button" className="min-w-0 flex-1 text-left" onClick={() => canSave && setEdit(p)}>
                        <span className="flex items-start justify-between gap-2">
                          <span className="min-w-0 text-[15px] leading-snug">
                            {p.name}
                            {p.monthly && <span className="ml-1.5 text-xs text-ink-3">todos los meses · {qtyLabel(p.usualQty)}</span>}
                          </span>
                          {p.lastPaidCents != null && <span className="num shrink-0 text-xs text-ink-3">pagaste {money(p.lastPaidCents)}</span>}
                        </span>
                        <span className="mt-1 flex flex-wrap gap-1">
                          {STORES.map((s) => {
                            const pr = p.prices[s];
                            if (!pr) return null;
                            return (
                              <Badge key={s} tone={best?.store === s ? "good" : "neutral"} title={`${STORE_SOURCE[s]} · ${dm(pr.date)}${pr.promoLabel ? ` · ${pr.promoLabel}` : ""}`}>
                                {STORE_LABEL[s]} {money(unitPrice(pr))}
                                {pr.promoCents != null ? " promo" : ""}
                                {s === "vital" && p.vitalByPack && p.vitalPackUnits ? ` · bulto x${p.vitalPackUnits}` : ""}
                              </Badge>
                            );
                          })}
                          {Object.keys(p.prices).length === 0 && <span className="text-xs text-ink-3">Sin vincular a ningún súper.</span>}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </CollapsibleSection>
          );
        })}
      </section>

      <aside className="space-y-3 lg:panel">
        <p className="px-1 text-sm font-medium">De dónde salen los precios</p>
        <ul className="space-y-1.5 px-1 text-xs text-ink-2">
          {STORES.map((s) => (
            <li key={s}>
              <span className="font-medium text-ink">{STORE_LABEL[s]}:</span> {STORE_SOURCE[s]}
            </li>
          ))}
        </ul>
        <p className="px-1 text-xs text-ink-3">
          Se actualizan solos todos los días a las 15:30.
          {sync ? ` Última vez: ${new Date(sync.at).toLocaleString("es-AR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Argentina/Buenos_Aires" })}.` : ""}
          {carrefour.date ? ` Carrefour: datos del ${dm(carrefour.date)} (${carrefour.count.toLocaleString("es-AR")} productos).` : " Carrefour todavía no se bajó."}
        </p>
        {sync?.errors.length ? <p className="px-1 text-xs text-warn">{sync.errors.slice(0, 3).join(" · ")}</p> : null}
        {canSave && (
          <div className="flex flex-wrap gap-2 px-1">
            <Button size="sm" variant="outline" onClick={() => refresh(false)} disabled={Boolean(busy)}>
              {busy === "rapido" ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
              Coope y Vital ahora
            </Button>
            <Button size="sm" variant="outline" onClick={() => refresh(true)} disabled={Boolean(busy)}>
              {busy === "todo" ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
              Todo, con Carrefour (~1 min)
            </Button>
          </div>
        )}
      </aside>

      {adding && <ProductDialog onClose={() => setAdding(false)} />}
      {edit && <ProductDialog product={edit} onClose={() => setEdit(null)} />}
    </div>
  );
}
