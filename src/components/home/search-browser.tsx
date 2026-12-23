"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Check, Loader2, Plus, Search, SlidersHorizontal, X } from "lucide-react";
import { Dialog, useDialogClose } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { cheapest } from "@/lib/hogar/compare";
import { normText } from "@/lib/hogar/autopick";
import { browse, facets, NO_FILTERS, SORT_LABEL, SORTS, unitSuffix, type Filters, type Row, type Sort } from "@/lib/hogar/browse";
import { groupHits, type SearchOption } from "@/lib/hogar/search";
import type { StoreHit } from "@/lib/hogar/stores";
import { STORE_LABEL, STORES, type HomeProduct, type Store } from "@/lib/hogar/types";
import { money } from "./format";
import { Thumb } from "./thumb";

type Results = Record<Store, StoreHit[]> & { errors: string[] };

const PAGE = 48;
const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
const cap = (s: string) => s.replace(/(^|\s)\p{L}/gu, (c) => c.toUpperCase());

interface Props {
  title: string;
  initial?: string;
  /** Tus productos, para mostrarlos arriba y marcar los que ya tenés. */
  products?: HomeProduct[];
  pendingIds?: Set<string | null>;
  busy?: boolean;
  /** Seguir en la ventana después de elegir (para agregar varios). */
  stayOpen?: boolean;
  extra?: React.ReactNode;
  onClose: () => void;
  onPick: (opt: SearchOption) => Promise<boolean>;
  onPickMine?: (p: HomeProduct) => Promise<boolean>;
}

/** Ventana grande de búsqueda: todo lo que hay en los súper, con filtros y orden. */
export function SearchBrowser(props: Props) {
  return (
    <Dialog title={props.title} onClose={props.onClose} wide>
      <Browser {...props} />
    </Dialog>
  );
}

function Browser({ initial = "", products = [], pendingIds, busy, stayOpen, extra, onPick, onPickMine }: Props) {
  const close = useDialogClose();
  const [text, setText] = useState(initial);
  const [remote, setRemote] = useState<{ term: string; options: SearchOption[]; errors: string[] } | null>(null);
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  const [sort, setSort] = useState<Sort>("unit");
  const [panel, setPanel] = useState(false);
  const [limit, setLimit] = useState(PAGE);
  const [picking, setPicking] = useState<string | null>(null);
  const [done, setDone] = useState<string[]>([]);
  const scrollRef = useRef<HTMLDivElement>(null);
  const moreRef = useRef<HTMLDivElement>(null);
  const term = text.trim();

  useEffect(() => {
    if (term.length < 3) return;
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      try {
        const res = await fetch(`/api/home/search?all=1&q=${encodeURIComponent(term)}`, { signal: ctrl.signal });
        const data = (await res.json()) as Results;
        if (!res.ok) throw new Error((data as unknown as { error?: string })?.error ?? `Error ${res.status}`);
        setRemote({ term, options: groupHits(data, term, Infinity), errors: data.errors ?? [] });
      } catch (e) {
        if (ctrl.signal.aborted) return;
        setRemote({ term, options: [], errors: [e instanceof Error ? e.message : "No se pudo buscar"] });
      }
      // Otra búsqueda, otras marcas y tamaños: los filtros empiezan de nuevo.
      setFilters((f) => ({ ...NO_FILTERS, hidden: f.hidden }));
      setLimit(PAGE);
      scrollRef.current?.scrollTo({ top: 0 });
    }, 450);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [term]);

  const searching = term.length >= 3 && remote?.term !== term;
  const options = useMemo(() => (term.length >= 3 ? (remote?.options ?? []) : []), [remote, term]);
  const found = useMemo(() => facets(options), [options]);
  const rows = useMemo(() => browse(options, filters, sort), [options, filters, sort]);
  const mine = useMemo(() => {
    const words = normText(term).split(/\s+/).filter(Boolean);
    return words.length && onPickMine ? products.filter((p) => words.every((w) => normText(p.name).includes(w))).slice(0, 6) : [];
  }, [term, products, onPickMine]);

  const active = filters.sizes.length + filters.brands.length + filters.hidden.length + Number(filters.offers);
  const change = (next: Partial<Filters>) => {
    setFilters((f) => ({ ...f, ...next }));
    setLimit(PAGE);
    scrollRef.current?.scrollTo({ top: 0 });
  };

  // Al llegar abajo se dibujan más.
  useEffect(() => {
    const el = moreRef.current;
    if (!el) return;
    const io = new IntersectionObserver((e) => e[0].isIntersecting && setLimit((l) => l + PAGE), { root: scrollRef.current, rootMargin: "400px" });
    io.observe(el);
    return () => io.disconnect();
  }, [limit, rows.length]);

  async function pick(key: string, run: () => Promise<boolean>) {
    if (busy || picking) return;
    setPicking(key);
    const ok = await run();
    setPicking(null);
    if (!ok) return;
    if (stayOpen) setDone((d) => [...d, key]);
    else close?.();
  }

  const filterList = <FilterList found={found} filters={filters} onChange={change} />;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="space-y-2 pb-3">
        <label className="flex h-12 items-center gap-3 rounded-2xl border-2 border-ink bg-glass/60 px-4">
          <Search className="h-4 w-4 shrink-0 text-ink-2" />
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Producto, marca o código de barras"
            aria-label="Buscar en los súper"
            enterKeyHint="search"
            autoFocus={!initial}
            className="min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-ink-3"
          />
          {searching && <Loader2 className="h-4 w-4 animate-spin text-ink-3" />}
          {text && (
            <button type="button" aria-label="Borrar búsqueda" onClick={() => setText("")} className="text-ink-3">
              <X className="h-4 w-4" />
            </button>
          )}
        </label>
        {extra}
        <div className="flex items-center gap-2">
          <button type="button" aria-expanded={panel} onClick={() => setPanel((p) => !p)} className={cn("flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium lg:hidden", panel || active ? "border-brand-tile bg-brand-tile text-lime" : "border-border")}>
            <SlidersHorizontal className="h-3.5 w-3.5" /> Filtros{active ? ` · ${active}` : ""}
          </button>
          <p className="min-w-0 flex-1 truncate text-xs text-ink-2" role="status">
            {term.length < 3 ? "" : searching ? "Buscando…" : `${rows.length} producto${rows.length === 1 ? "" : "s"}`}
          </p>
          <select value={sort} onChange={(e) => setSort(e.target.value as Sort)} aria-label="Ordenar" className="min-w-0 rounded-full border border-border bg-surface px-3 py-1.5 text-xs font-medium">
            {SORTS.map((s) => (
              <option key={s} value={s}>
                {SORT_LABEL[s]}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="-mx-5 flex min-h-0 flex-1 border-t border-border">
        <aside className="hidden w-60 shrink-0 overflow-y-auto border-r border-border p-4 lg:block">{filterList}</aside>
        <div ref={scrollRef} className="min-w-0 flex-1 overflow-y-auto overscroll-contain bg-surface-muted/60 px-3 pt-3 pb-[calc(1rem+env(safe-area-inset-bottom))]">
          {panel && <div className="mb-3 rounded-2xl border border-border bg-surface p-3 lg:hidden">{filterList}</div>}
          {remote && remote.errors.length > 0 && <p className="mb-2 text-xs text-warn">{remote.errors.join(" · ")}</p>}
          {mine.length > 0 && (
            <div className="mb-3">
              <p className="mb-1.5 text-xs font-medium text-ink-2">De tus productos</p>
              <ul className="flex flex-wrap gap-2">
                {mine.map((p) => {
                  const best = cheapest(p, p.usualQty);
                  const on = pendingIds?.has(p.id);
                  return (
                    <li key={p.id} className="max-w-full">
                      <button type="button" onClick={() => pick(`mine:${p.id}`, () => onPickMine!(p))} className={cn("flex max-w-full items-center gap-2 rounded-2xl border bg-surface py-1.5 pr-3 pl-1.5 text-left text-xs", on ? "border-ink" : "border-border")}>
                        <Thumb src={p.imageUrl} className="h-9 w-9" />
                        <span className="min-w-0">
                          <span className="block truncate font-medium">{p.name}</span>
                          <span className="num block text-ink-3">{on ? "Ya está en la lista" : best ? `${money(best.cents)} · ${STORE_LABEL[best.store]}` : "Sin precio"}</span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          {term.length < 3 ? (
            <p className="py-10 text-center text-sm text-ink-3">Escribí al menos 3 letras para buscar en los súper.</p>
          ) : !searching && rows.length === 0 ? (
            <div className="py-10 text-center text-sm text-ink-3">
              <p>{options.length ? "Nada con esos filtros." : "No encontré nada. Probá con otras palabras o la marca."}</p>
              {active > 0 && (
                <button type="button" className="mt-2 font-medium text-ink underline" onClick={() => change(NO_FILTERS)}>
                  Sacar los filtros
                </button>
              )}
            </div>
          ) : (
            <ul className={cn("grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3", searching && "opacity-50")}>
              {rows.slice(0, limit).map((r) => {
                const own = products.find((p) => (r.opt.ean && p.ean === r.opt.ean) || (r.opt.hits.coope && p.coopeCode === r.opt.hits.coope.code));
                return <Card key={r.opt.key} row={r} owned={Boolean(own)} added={done.includes(r.opt.key) || Boolean(own && pendingIds?.has(own.id))} loading={picking === r.opt.key} onClick={() => pick(r.opt.key, () => onPick(r.opt))} />;
              })}
            </ul>
          )}
          {rows.length > limit && <div ref={moreRef} className="h-10" />}
        </div>
      </div>
    </div>
  );
}

function Card({ row, owned, added, loading, onClick }: { row: Row; owned: boolean; added: boolean; loading: boolean; onClick: () => void }) {
  const { opt } = row;
  return (
    <li className="min-w-0">
      <button type="button" onClick={onClick} className={cn("flex h-full w-full items-stretch gap-3 rounded-2xl border bg-surface p-2.5 text-left", added ? "border-2 border-ink" : "border-border hover:border-ink-3")}>
        <Thumb src={opt.imageUrl} className="h-20 w-20 self-center" />
        <span className="min-w-0 flex-1">
          <span className="line-clamp-2 text-sm leading-snug font-semibold">{opt.name}</span>
          <span className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-ink-3">
            {row.offer && <span className="rounded-md bg-area-casa px-1.5 font-semibold text-paper">Oferta</span>}
            {owned && <span>Ya lo tenés</span>}
          </span>
          {row.stores.map((s) => {
            const h = opt.hits[s]!;
            return (
              <span key={s} className={cn("num flex justify-between gap-2 text-xs", s === row.bestStore ? "font-semibold text-ink" : "text-ink-3")}>
                <span className="truncate">{STORE_LABEL[s]}</span>
                <span className="shrink-0">{money(h.promoCents ?? h.priceCents)}</span>
              </span>
            );
          })}
          {row.unitCents != null && row.size && (
            <span className="num mt-0.5 block text-xs text-ink-2">
              {money(row.unitCents)} {unitSuffix(row.size)}
            </span>
          )}
        </span>
        <span className="flex h-8 w-8 shrink-0 items-center justify-center self-end rounded-xl bg-brand-tile text-lime">
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : added ? <Check className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
        </span>
      </button>
    </li>
  );
}

function FilterList({ found, filters, onChange }: { found: ReturnType<typeof facets>; filters: Filters; onChange: (f: Partial<Filters>) => void }) {
  const [allBrands, setAllBrands] = useState(false);
  const brands = allBrands ? found.brands : found.brands.slice(0, 8);
  const heading = "mb-1.5 text-[11px] font-semibold tracking-wide text-ink-3 uppercase";
  const row = "flex items-center gap-2 py-1 text-sm";
  return (
    <div className="space-y-4">
      <div>
        <p className={heading}>Súper</p>
        {STORES.map((s) => (
          <label key={s} className={row}>
            <input type="checkbox" className="accent-ink" checked={!filters.hidden.includes(s)} onChange={() => onChange({ hidden: toggle(filters.hidden, s) })} />
            <span className="flex-1">{STORE_LABEL[s]}</span>
            <span className="num text-xs text-ink-3">{found.stores[s]}</span>
          </label>
        ))}
      </div>
      <label className={row}>
        <input type="checkbox" className="accent-ink" checked={filters.offers} onChange={() => onChange({ offers: !filters.offers })} />
        Solo ofertas
      </label>
      {found.sizes.length > 0 && (
        <div>
          <p className={heading}>Tamaño</p>
          <div className="flex flex-wrap gap-1.5">
            {found.sizes.map((s) => (
              <button key={s.key} type="button" aria-pressed={filters.sizes.includes(s.key)} onClick={() => onChange({ sizes: toggle(filters.sizes, s.key) })} className={cn("rounded-full border px-2.5 py-1 text-xs", filters.sizes.includes(s.key) ? "border-brand-tile bg-brand-tile font-semibold text-lime" : "border-border")}>
                {s.key}
              </button>
            ))}
          </div>
        </div>
      )}
      {found.brands.length > 0 && (
        <div>
          <p className={heading}>Marca</p>
          {brands.map((b) => (
            <label key={b.key} className={row}>
              <input type="checkbox" className="accent-ink" checked={filters.brands.includes(b.key)} onChange={() => onChange({ brands: toggle(filters.brands, b.key) })} />
              <span className="min-w-0 flex-1 truncate">{cap(b.key)}</span>
              <span className="num text-xs text-ink-3">{b.count}</span>
            </label>
          ))}
          {found.brands.length > 8 && (
            <button type="button" className="mt-1 text-xs font-medium text-accent" onClick={() => setAllBrands((a) => !a)}>
              {allBrands ? "Ver menos" : `Ver las ${found.brands.length} marcas`}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
