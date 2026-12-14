"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, PencilLine, Plus } from "lucide-react";
import { send } from "@/lib/client-api";
import { toast } from "@/lib/ui/toast";
import { cn } from "@/lib/utils";
import { cheapest } from "@/lib/hogar/compare";
import { groupHits, guessArea, type SearchOption } from "@/lib/hogar/search";
import type { StoreHit } from "@/lib/hogar/stores";
import { STORE_LABEL, STORES, type HomeList, type HomeProduct, type Store } from "@/lib/hogar/types";
import { money } from "./format";

type Results = Record<Store, StoreHit[]> & { errors: string[] };

type Option = { kind: "mine"; product: HomeProduct } | { kind: "store"; opt: SearchOption } | { kind: "manual" };

const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/**
 * Alta rápida con buscador: mientras escribís muestra tus productos y lo que hay en la Coope, Vital y Carrefour
 * Bahía con su precio. Al elegir uno de los súper se crea el producto ya vinculado y entra en la lista.
 */
export function QuickAdd({ list, products, onManual }: { list: HomeList; products: HomeProduct[]; onManual: (name: string) => void }) {
  const router = useRouter();
  const [text, setText] = useState("");
  const [focused, setFocused] = useState(false);
  const [act, setAct] = useState({ key: "", idx: 0 });
  const [remote, setRemote] = useState<{ term: string; options: SearchOption[]; errors: string[] } | null>(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);

  const term = text.trim();
  const pending = useMemo(() => new Set(list.items.filter((i) => i.status !== "comprado").map((i) => i.productId)), [list.items]);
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
    out.push({ kind: "manual" });
    return out;
  }, [term, products, remote, byEan]);

  // El resaltado vuelve al primero cuando cambia lo que se muestra.
  const shownKey = `${term}|${remote?.term ?? ""}`;
  const active = act.key === shownKey ? act.idx : 0;
  const setActive = (f: (a: number) => number) => setAct({ key: shownKey, idx: f(active) });

  // Cierra la lista al tocar afuera.
  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setFocused(false);
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, []);

  async function choose(o: Option) {
    if (busy) return;
    if (o.kind === "manual") {
      setFocused(false);
      onManual(term);
      setText("");
      return;
    }
    setBusy(true);
    let r;
    let name: string;
    if (o.kind === "mine") {
      name = o.product.name;
      if (pending.has(o.product.id)) {
        setBusy(false);
        setText("");
        return toast("Ya está en la lista", "info");
      }
      r = await send(`/api/home/lists/${list.id}/items`, "POST", { productId: o.product.id, name, qty: o.product.usualQty });
    } else {
      const { opt } = o;
      name = opt.name;
      r = await send("/api/home/products", "POST", {
        name,
        area: guessArea(name),
        usualQty: 1,
        monthly: false,
        vitalByPack: false,
        ean: opt.ean,
        coopeCode: opt.hits.coope?.code ?? null,
        vitalSku: opt.hits.vital?.code ?? null,
        vitalPackUnits: opt.hits.vital?.packUnits ?? null,
        addToMonth: true,
      });
    }
    setBusy(false);
    if (!r.ok) return toast(r.error, "bad");
    toast(`Agregado: ${name}`);
    setText("");
    router.refresh();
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
    } else if (e.key === "Escape") {
      setFocused(false);
    }
  }

  const show = focused && term.length > 0;
  const searching = term.length >= 3 && (loading || remote?.term !== term);

  return (
    <div ref={boxRef} className="relative mb-4">
      <label className="flex h-14 items-center gap-3 rounded-2xl border border-glass/80 bg-glass/45 px-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.8)] focus-within:bg-glass/80 focus-within:ring-4 focus-within:ring-ink/[0.05]">
        <Plus className="h-5 w-5 shrink-0 text-ink-2" strokeWidth={1.7} />
        <input
          value={text}
          onChange={(e) => (setText(e.target.value), setFocused(true))}
          onFocus={() => setFocused(true)}
          onKeyDown={onKey}
          placeholder="Buscar producto para agregar"
          className="min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-ink-3"
          aria-label="Buscar producto para agregar a la lista"
          role="combobox"
          aria-expanded={show}
          aria-controls="quick-add-options"
          autoComplete="off"
        />
        {(busy || (show && searching)) && <Loader2 className="h-4 w-4 animate-spin text-ink-3" />}
      </label>

      {show && (
        <ul
          id="quick-add-options"
          role="listbox"
          className="absolute inset-x-0 top-[calc(100%+6px)] z-40 max-h-[50vh] overflow-y-auto rounded-2xl border border-glass/80 bg-surface/95 p-1.5 shadow-xl backdrop-blur-xl"
        >
          {options.map((o, idx) => (
            <li key={o.kind === "mine" ? `m-${o.product.id}` : o.kind === "store" ? o.opt.key : "manual"} role="option" aria-selected={idx === active}>
              <button
                type="button"
                onPointerDown={(e) => e.preventDefault()}
                onClick={() => choose(o)}
                onMouseEnter={() => setActive(() => idx)}
                className={cn("flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left text-sm", idx === active && "bg-glass/80")}
              >
                {o.kind === "mine" && <MineRow product={o.product} inList={pending.has(o.product.id)} />}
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
          {remote?.term === term && remote.errors.length > 0 && <li className="px-3 py-2 text-xs text-warn">{remote.errors.join(" · ")}</li>}
        </ul>
      )}
    </div>
  );
}

function MineRow({ product, inList }: { product: HomeProduct; inList: boolean }) {
  const best = cheapest(product, product.usualQty);
  return (
    <>
      <span className="min-w-0">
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
      <span className="min-w-0">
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
