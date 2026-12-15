"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, PencilLine, Plus, Search } from "lucide-react";
import { Dialog } from "@/components/ui/dialog";
import { send } from "@/lib/client-api";
import { toast } from "@/lib/ui/toast";
import { cn } from "@/lib/utils";
import { cheapest } from "@/lib/hogar/compare";
import { groupHits, guessArea, type SearchOption } from "@/lib/hogar/search";
import type { StoreHit } from "@/lib/hogar/stores";
import { STORE_LABEL, STORES, type HomeList, type HomeListItem, type HomeProduct, type Store } from "@/lib/hogar/types";
import { money } from "./format";
import { Thumb } from "./thumb";

type Results = Record<Store, StoreHit[]> & { errors: string[] };

type Option = { kind: "mine"; product: HomeProduct } | { kind: "store"; opt: SearchOption } | { kind: "manual" };

const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** Crea el producto elegido del súper, ya vinculado (código de barras, códigos de cada súper y foto). */
async function createFromStore(opt: SearchOption, o: { addToMonth: boolean; monthly?: boolean; usualQty?: number; wanted?: string }) {
  return send<{ id: string; name: string }>("/api/home/products", "POST", {
    name: opt.name,
    area: guessArea(opt.name),
    usualQty: o.usualQty ?? 1,
    monthly: o.monthly ?? false,
    vitalByPack: false,
    ean: opt.ean,
    coopeCode: opt.hits.coope?.code ?? null,
    vitalSku: opt.hits.vital?.code ?? null,
    vitalPackUnits: opt.hits.vital?.packUnits ?? null,
    imageUrl: opt.imageUrl,
    wanted: o.wanted ?? null,
    addToMonth: o.addToMonth,
  });
}

/**
 * Buscador de productos: mientras escribís muestra tus productos y lo que hay en la Coope, Vital y Carrefour
 * Bahía con precio y foto. Se usa en el alta rápida (desplegable) y para elegir el producto de un renglón (en línea).
 */
function ProductSearch({
  initial = "",
  products,
  pendingIds,
  manual,
  inline,
  busy,
  onChoose,
}: {
  initial?: string;
  products: HomeProduct[];
  pendingIds: Set<string | null>;
  /** Muestra "Crear … a mano" al final. */
  manual: boolean;
  inline?: boolean;
  busy: boolean;
  onChoose: (o: Option, term: string) => Promise<boolean>;
}) {
  const [text, setText] = useState(initial);
  const [focused, setFocused] = useState(Boolean(inline));
  const [act, setAct] = useState({ key: "", idx: 0 });
  const [remote, setRemote] = useState<{ term: string; options: SearchOption[]; errors: string[] } | null>(null);
  const [loading, setLoading] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);

  const term = text.trim();
  const byEan = useMemo(() => new Map(products.filter((p) => p.ean).map((p) => [p.ean!, p])), [products]);

  // Busca en los súper medio segundo después de que dejás de escribir; corta la búsqueda anterior.
  useEffect(() => {
    if (term.length < 3) return;
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/home/search?q=${encodeURIComponent(term)}`, { signal: ctrl.signal });
        const data = (await res.json()) as Results;
        if (!res.ok) throw new Error((data as unknown as { error?: string })?.error ?? `Error ${res.status}`);
        setRemote({ term, options: groupHits(data, term, 12), errors: data.errors ?? [] });
      } catch (e) {
        if (ctrl.signal.aborted) return;
        setRemote({ term, options: [], errors: [e instanceof Error ? e.message : "No se pudo buscar"] });
      }
      setLoading(false);
    }, 450);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [term]);

  const options: Option[] = useMemo(() => {
    if (!term) return [];
    const words = norm(term).split(/\s+/).filter(Boolean);
    const mine = products.filter((p) => words.every((w) => norm(p.name).includes(w))).slice(0, 5);
    const mineIds = new Set(mine.map((p) => p.id));
    const out: Option[] = mine.map((product) => ({ kind: "mine", product }));
    for (const opt of remote?.term === term ? remote.options : []) {
      // Si ya lo tenés en tus productos (mismo código de barras), aparece como tuyo.
      const own = opt.ean ? byEan.get(opt.ean) : undefined;
      if (own) {
        if (!mineIds.has(own.id)) {
          mineIds.add(own.id);
          out.splice(mineIds.size - 1, 0, { kind: "mine", product: own });
        }
        continue;
      }
      out.push({ kind: "store", opt });
    }
    if (manual) out.push({ kind: "manual" });
    return out;
  }, [term, products, remote, byEan, manual]);

  // El resaltado vuelve al primero cuando cambia lo que se muestra.
  const shownKey = `${term}|${remote?.term ?? ""}`;
  const active = act.key === shownKey ? act.idx : 0;
  const setActive = (f: (a: number) => number) => setAct({ key: shownKey, idx: f(active) });

  // Cierra el desplegable al tocar afuera.
  useEffect(() => {
    if (inline) return;
    const onDown = (e: PointerEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setFocused(false);
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [inline]);

  async function choose(o: Option) {
    if (busy) return;
    if (o.kind === "manual") setFocused(false);
    if (await onChoose(o, term)) setText("");
  }

  function onKey(e: React.KeyboardEvent<HTMLInputElement>) {
    if (!options.length) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setFocused(true);
      setActive((a) => Math.min(a + 1, options.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => Math.max(a - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      choose(options[active] ?? options[options.length - 1]);
    } else if (e.key === "Escape" && !inline) {
      setFocused(false);
    }
  }

  const show = focused && term.length > 0;
  const searching = term.length >= 3 && (loading || remote?.term !== term);

  return (
    <div ref={boxRef} className={cn("relative", !inline && "mb-4")}>
      <label
        className={cn(
          "flex items-center gap-3 rounded-2xl border border-glass/80 bg-glass/45 px-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.8)] focus-within:bg-glass/80 focus-within:ring-4 focus-within:ring-ink/[0.05]",
          inline ? "h-12" : "h-14",
        )}
      >
        {inline ? <Search className="h-4 w-4 shrink-0 text-ink-2" strokeWidth={1.7} /> : <Plus className="h-5 w-5 shrink-0 text-ink-2" strokeWidth={1.7} />}
        <input
          value={text}
          onChange={(e) => (setText(e.target.value), setFocused(true))}
          onFocus={() => setFocused(true)}
          onKeyDown={onKey}
          placeholder={inline ? "Buscar en los súper" : "Buscar producto para agregar"}
          className="min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-ink-3"
          aria-label={inline ? "Buscar el producto en los súper" : "Buscar producto para agregar a la lista"}
          role="combobox"
          aria-expanded={show}
          aria-controls="product-search-options"
          autoComplete="off"
          autoFocus={inline}
        />
        {(busy || (show && searching)) && <Loader2 className="h-4 w-4 animate-spin text-ink-3" />}
      </label>

      {show && (
        <ul
          id="product-search-options"
          role="listbox"
          className={cn(
            inline
              ? "mt-2 max-h-[55vh] overflow-y-auto"
              : "absolute inset-x-0 top-[calc(100%+6px)] z-40 max-h-[50vh] overflow-y-auto rounded-2xl border border-glass/80 bg-surface/95 p-1.5 shadow-xl backdrop-blur-xl",
          )}
        >
          {options.map((o, idx) => (
            <li key={o.kind === "mine" ? `m-${o.product.id}` : o.kind === "store" ? o.opt.key : "manual"} role="option" aria-selected={idx === active}>
              <button
                type="button"
                onPointerDown={(e) => e.preventDefault()}
                onClick={() => choose(o)}
                onMouseEnter={() => setActive(() => idx)}
                className={cn("flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left text-sm", idx === active && "bg-glass/80")}
              >
                {o.kind === "mine" && <MineRow product={o.product} inList={pendingIds.has(o.product.id)} />}
                {o.kind === "store" && <StoreRow opt={o.opt} />}
                {o.kind === "manual" && (
                  <span className="flex items-center gap-2 text-ink-2">
                    <PencilLine className="h-4 w-4" />
                    Crear “{term}” a mano
                  </span>
                )}
              </button>
            </li>
          ))}
          {searching && (
            <li className="flex items-center gap-2 px-3 py-2 text-xs text-ink-3">
              <Loader2 className="h-3.5 w-3.5 animate-spin" /> Buscando en los súper…
            </li>
          )}
          {term.length > 0 && term.length < 3 && <li className="px-3 py-2 text-xs text-ink-3">Escribí un poco más para buscar en los súper.</li>}
          {!searching && term.length >= 3 && options.every((o) => o.kind === "manual") && <li className="px-3 py-2 text-xs text-ink-3">No encontré nada. Probá con otras palabras o la marca.</li>}
          {remote?.term === term && remote.errors.length > 0 && <li className="px-3 py-2 text-xs text-warn">{remote.errors.join(" · ")}</li>}
        </ul>
      )}
    </div>
  );
}

/** Alta rápida de la lista del mes. */
export function QuickAdd({ list, products, onManual }: { list: HomeList; products: HomeProduct[]; onManual: (name: string) => void }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const pending = useMemo(() => new Set(list.items.filter((i) => i.status !== "comprado").map((i) => i.productId)), [list.items]);

  async function choose(o: Option, term: string) {
    if (o.kind === "manual") {
      onManual(term);
      return true;
    }
    if (o.kind === "mine" && pending.has(o.product.id)) {
      toast("Ya está en la lista", "info");
      return true;
    }
    setBusy(true);
    const r =
      o.kind === "mine"
        ? await send(`/api/home/lists/${list.id}/items`, "POST", { productId: o.product.id, name: o.product.name, qty: o.product.usualQty })
        : await createFromStore(o.opt, { addToMonth: true });
    setBusy(false);
    if (!r.ok) {
      toast(r.error, "bad");
      return false;
    }
    toast(`Agregado: ${o.kind === "mine" ? o.product.name : o.opt.name}`);
    router.refresh();
    return true;
  }

  return <ProductSearch products={products} pendingIds={pending} manual busy={busy} onChoose={choose} />;
}

/** Elegir qué producto comprar para un renglón que solo tiene nombre (por ejemplo, de una lista prearmada). */
export function LinkItemDialog({ item, products, onClose }: { item: HomeListItem; products: HomeProduct[]; onClose: () => void }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [monthly, setMonthly] = useState(true);

  async function choose(o: Option) {
    if (o.kind === "manual") return false;
    setBusy(true);
    let productId: string;
    let name: string;
    if (o.kind === "mine") {
      productId = o.product.id;
      name = o.product.name;
    } else {
      // Lo básico se compra todos los meses: queda marcado así, con la cantidad del renglón.
      const r = await createFromStore(o.opt, { addToMonth: false, monthly, usualQty: item.qty, wanted: item.name });
      if (!r.ok) {
        setBusy(false);
        toast(r.error, "bad");
        return false;
      }
      productId = r.data.id;
      name = r.data.name;
    }
    const r = await send(`/api/home/items/${item.id}`, "PATCH", { productId, name });
    setBusy(false);
    if (!r.ok) {
      toast(r.error, "bad");
      return false;
    }
    toast(`Elegiste: ${name}`);
    onClose();
    router.refresh();
    return true;
  }

  return (
    <Dialog title={`¿Cuál ${item.name.toLowerCase()}?`} onClose={onClose}>
      <p className="mb-3 text-sm text-ink-2">Elegí el que comprás. Queda vinculado y sus precios se actualizan solos.</p>
      <label className="mb-3 flex items-center justify-between gap-3 text-sm">
        <span>
          Todos los meses
          <span className="block text-xs text-ink-3">Si es nuevo, entra solo en la lista de cada mes ({item.qty} por mes).</span>
        </span>
        <input type="checkbox" role="switch" className="switch" checked={monthly} onChange={(e) => setMonthly(e.target.checked)} />
      </label>
      <ProductSearch initial={item.name} products={products} pendingIds={new Set()} manual={false} inline busy={busy} onChoose={choose} />
    </Dialog>
  );
}

function MineRow({ product, inList }: { product: HomeProduct; inList: boolean }) {
  const best = cheapest(product, product.usualQty);
  return (
    <>
      <Thumb src={product.imageUrl} />
      <span className="min-w-0 flex-1">
        <span className="block truncate">{product.name}</span>
        <span className="block text-xs text-ink-3">{inList ? "Ya está en la lista" : "De tus productos"}</span>
      </span>
      {best && (
        <span className="num shrink-0 text-right text-xs">
          <span className="block font-medium text-ink">{money(best.cents)}</span>
          <span className="block text-ink-3">{STORE_LABEL[best.store]}</span>
        </span>
      )}
    </>
  );
}

function StoreRow({ opt }: { opt: SearchOption }) {
  return (
    <>
      <Thumb src={opt.imageUrl} />
      <span className="min-w-0 flex-1">
        <span className="block truncate">{opt.name}</span>
        <span className="block truncate text-xs text-ink-3">
          {STORES.filter((s) => opt.hits[s])
            .map((s) => {
              const h = opt.hits[s]!;
              const c = h.promoCents ?? h.priceCents;
              return `${STORE_LABEL[s]} ${c != null ? money(c) : "s/p"}${h.packUnits ? ` c/u (bulto x${h.packUnits})` : ""}`;
            })
            .join(" · ")}
        </span>
      </span>
      {opt.bestCents != null && opt.bestStore && (
        <span className="num shrink-0 text-right text-xs">
          <span className="block font-medium text-good">{money(opt.bestCents)}</span>
          <span className="block text-ink-3">{STORE_LABEL[opt.bestStore]}</span>
        </span>
      )}
    </>
  );
}
