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
import { AREA_LABEL, AREAS, STORE_LABEL, STORES, type Area, type HomeProduct, type Store } from "@/lib/hogar/types";
import { guessArea, type SearchOption } from "@/lib/hogar/search";
import { SearchBrowser } from "./search-browser";

/**
 * Alta o edición de un producto del catálogo. "Buscar en los súper" trae candidatos de la Coope, ChangoMás y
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
  const [ean, setEan] = useState(product?.ean ?? "");
  const [coopeCode, setCoopeCode] = useState(product?.coopeCode ?? "");
  const [browsing, setBrowsing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function pick(opt: SearchOption) {
    if (opt.hits.coope) setCoopeCode(opt.hits.coope.code);
    if (opt.ean) setEan(opt.ean);
    if (!name.trim()) setName(opt.name);
    if (!product && !name.trim()) setArea(guessArea(opt.name));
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
      ean: ean.trim() || null,
      coopeCode: coopeCode || null,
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

  // ChangoMás y Carrefour se vinculan por código de barras (su precio sale del catálogo SEPA de la sucursal).
  const linked: Record<Store, string> = { coope: coopeCode, mas: ean, carrefour: ean };

  return (
    <>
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

        <div className="space-y-2 rounded-2xl border border-glass/80 bg-glass/40 p-3">
          <p className="text-sm font-medium">Precios en los súper</p>
          <div className="flex flex-wrap gap-1.5">
            {STORES.map((s) => (
              <Badge key={s} tone={linked[s] ? "good" : "neutral"}>
                {linked[s] ? <Check className="h-3 w-3" /> : null}
                {STORE_LABEL[s]}
                {s !== "coope" && !linked[s] ? " (necesita código de barras)" : ""}
              </Badge>
            ))}
          </div>
          <Button type="button" variant="outline" className="w-full" onClick={() => setBrowsing(true)}>
            <Search className="h-4 w-4" /> Buscar en los súper
          </Button>
          <p className="text-xs text-ink-3">Con elegir uno que tenga código de barras alcanza: los otros súper se buscan solos por ese código.</p>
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
    {/* Va fuera de la otra ventana para que sus clics no la cierren. */}
    {browsing && (
      <SearchBrowser
        title="Buscar en los súper"
        initial={name}
        onClose={() => setBrowsing(false)}
        onPick={async (opt) => {
          pick(opt);
          return true;
        }}
      />
    )}
    </>
  );
}
