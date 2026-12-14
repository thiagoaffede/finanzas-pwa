"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Loader2, Search } from "lucide-react";
import { Dialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { send } from "@/lib/client-api";
import { toast } from "@/lib/ui/toast";
import { cn } from "@/lib/utils";
import { AREA_LABEL, AREAS, STORE_LABEL, STORES, type Area, type HomeProduct, type Store } from "@/lib/hogar/types";
import type { StoreHit } from "@/lib/hogar/stores";
import { money } from "./format";

type Results = Record<Store, StoreHit[]> & { errors: string[] };

/**
 * Alta o edición de un producto del catálogo. "Buscar en los súper" trae candidatos de la Coope, Vital y
 * Carrefour Bahía; al elegir uno con código de barras, los otros dos se vinculan solos por ese código.
 */
export function ProductDialog({
  product,
  initialName,
  addToMonth,
  onClose,
}: {
  product?: HomeProduct;
  initialName?: string;
  /** Al crearlo, sumarlo también a la lista de este mes. */
  addToMonth?: boolean;
  onClose: () => void;
}) {
  const router = useRouter();
  const [name, setName] = useState(product?.name ?? initialName ?? "");
  const [area, setArea] = useState<Area>(product?.area ?? "alimentos");
  const [usualQty, setUsualQty] = useState(String(product?.usualQty ?? 1));
  const [monthly, setMonthly] = useState(product?.monthly ?? true);
  const [byPack, setByPack] = useState(product?.vitalByPack ?? false);
  const [ean, setEan] = useState(product?.ean ?? "");
  const [coopeCode, setCoopeCode] = useState(product?.coopeCode ?? "");
  const [vitalSku, setVitalSku] = useState(product?.vitalSku ?? "");
  const [packUnits, setPackUnits] = useState<number | null>(product?.vitalPackUnits ?? null);
  const [picked, setPicked] = useState<Partial<Record<Store, string>>>({});
  const [q, setQ] = useState(product?.name ?? initialName ?? "");
  const [results, setResults] = useState<Results | null>(null);
  const [searching, setSearching] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function search() {
    if (q.trim().length < 2) return;
    setSearching(true);
    setError(null);
    const r = await send<Results>(`/api/home/search?q=${encodeURIComponent(q.trim())}`, "GET");
    setSearching(false);
    if (!r.ok) return setError(r.error);
    setResults(r.data);
  }

  function pick(h: StoreHit) {
    setPicked((p) => ({ ...p, [h.store]: h.code }));
    if (h.store === "coope") setCoopeCode(h.code);
    if (h.store === "vital") {
      setVitalSku(h.code);
      setPackUnits(h.packUnits);
    }
    if (h.ean) setEan(h.ean);
    if (!name.trim()) setName(h.name);
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return setError("Poné un nombre.");
    setBusy(true);
    setError(null);
    const body = {
      name: name.trim(),
      area,
      usualQty: Number(usualQty.replace(",", ".")) || 1,
      monthly,
      vitalByPack: byPack,
      ean: ean.trim() || null,
      coopeCode: coopeCode || null,
      vitalSku: vitalSku || null,
      vitalPackUnits: packUnits,
    };
    const r = product ? await send(`/api/home/products/${product.id}`, "PATCH", body) : await send("/api/home/products", "POST", { ...body, addToMonth });
    setBusy(false);
    if (!r.ok) return setError(r.error);
    toast(product ? "Producto guardado" : "Producto agregado");
    onClose();
    router.refresh();
  }

  async function remove() {
    if (!product || !confirm(`¿Borrar "${product.name}" del catálogo? Se borra su historial de precios.`)) return;
    setBusy(true);
    const r = await send(`/api/home/products/${product.id}`, "DELETE");
    setBusy(false);
    if (!r.ok) return setError(r.error);
    onClose();
    router.refresh();
  }

  const linked = { coope: coopeCode, vital: vitalSku, carrefour: ean };

  return (
    <Dialog title={product ? "Editar producto" : "Nuevo producto"} onClose={onClose}>
      <form onSubmit={save} className="space-y-4">
        <Field label="Nombre">
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Ej. Yerba Playadito 1 kg" autoFocus={!product} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Rubro">
            <Select value={area} onChange={(e) => setArea(e.target.value as Area)}>
              {AREAS.map((a) => (
                <option key={a} value={a}>
                  {AREA_LABEL[a]}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Cantidad por mes">
            <Input inputMode="decimal" className="num" value={usualQty} onChange={(e) => setUsualQty(e.target.value)} />
          </Field>
        </div>
        <label className="flex items-center justify-between gap-3 text-sm">
          <span>
            Todos los meses
            <span className="block text-xs text-ink-3">Entra solo en la lista de cada mes.</span>
          </span>
          <input type="checkbox" role="switch" className="switch" checked={monthly} onChange={(e) => setMonthly(e.target.checked)} />
        </label>
        <label className="flex items-center justify-between gap-3 text-sm">
          <span>
            En Vital lo compro por bulto
            <span className="block text-xs text-ink-3">{packUnits ? `El bulto trae ${packUnits} unidades.` : "Si no, por unidad."}</span>
          </span>
          <input type="checkbox" role="switch" className="switch" checked={byPack} onChange={(e) => setByPack(e.target.checked)} />
        </label>

        <div className="space-y-2 rounded-2xl border border-glass/80 bg-glass/40 p-3">
          <p className="text-sm font-medium">Precios en los súper</p>
          <div className="flex flex-wrap gap-1.5">
            {STORES.map((s) => (
              <Badge key={s} tone={linked[s] ? "good" : "neutral"}>
                {linked[s] ? <Check className="h-3 w-3" /> : null}
                {STORE_LABEL[s]}
                {s === "carrefour" && !linked[s] ? " (necesita código de barras)" : ""}
              </Badge>
            ))}
          </div>
          <div className="flex gap-2">
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por nombre o código de barras" onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), search())} />
            <Button type="button" variant="outline" onClick={search} disabled={searching} aria-label="Buscar en los súper">
              {searching ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
            </Button>
          </div>
          {results && (
            <div className="space-y-3 pt-1">
              {STORES.map((s) => (
                <div key={s}>
                  <p className="mb-1 text-xs font-medium text-ink-2">{STORE_LABEL[s]}</p>
                  {results[s].length === 0 ? (
                    <p className="text-xs text-ink-3">{s === "carrefour" ? "Nada en Carrefour Bahía (o todavía no se bajaron sus precios)." : "Sin resultados."}</p>
                  ) : (
                    <ul className="max-h-40 space-y-1 overflow-y-auto">
                      {results[s].map((h) => {
                        const on = picked[s] === h.code || linked[s] === h.code;
                        return (
                          <li key={h.code}>
                            <button
                              type="button"
                              onClick={() => pick(h)}
                              className={cn("flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-left text-xs hover:bg-glass/70", on && "bg-good-soft")}
                            >
                              <span className="min-w-0 truncate">{h.name}</span>
                              <span className="num shrink-0 text-ink-2">
                                {h.promoCents ? <span className="text-good">{money(h.promoCents)} </span> : null}
                                <span className={h.promoCents ? "line-through" : undefined}>{money(h.priceCents)}</span>
                                {h.packUnits ? ` · x${h.packUnits}` : ""}
                              </span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              ))}
              {results.errors.length > 0 && <p className="text-xs text-warn">{results.errors.join(" · ")}</p>}
              <p className="text-xs text-ink-3">Con elegir uno que tenga código de barras alcanza: los otros súper se buscan solos por ese código.</p>
            </div>
          )}
          <Field label="Código de barras" hint="Opcional. Lo completa la búsqueda.">
            <Input inputMode="numeric" className="num" value={ean} onChange={(e) => setEan(e.target.value.replace(/\D/g, ""))} />
          </Field>
        </div>

        {error && <p className="text-sm text-bad">{error}</p>}
        <div className="flex items-center justify-between gap-2">
          {product ? (
            <Button type="button" variant="ghost" className="text-bad" onClick={remove} disabled={busy}>
              Borrar
            </Button>
          ) : (
            <span />
          )}
          <Button type="submit" disabled={busy}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            {product ? "Guardar" : addToMonth ? "Agregar a la lista" : "Agregar"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
