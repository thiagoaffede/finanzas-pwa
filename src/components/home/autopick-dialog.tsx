"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Check, ChevronDown, Loader2, Sparkles } from "lucide-react";
import { Dialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Segmented } from "@/components/ui/segmented";
import { send } from "@/lib/client-api";
import { toast } from "@/lib/ui/toast";
import { cn } from "@/lib/utils";
import { PICK_MODE_HINT, PICK_MODE_LABEL, PICK_MODES, TIER_LABEL, type Candidate, type PickMode } from "@/lib/hogar/autopick";
import type { Proposal } from "@/lib/hogar/autopick-server";
import { STORE_LABEL, STORES, type HomeList, type HomeListItem, type Store } from "@/lib/hogar/types";
import { money, qtyLabel } from "./format";
import { Thumb } from "./thumb";

const CHUNK = 4;

export interface AutopickTarget {
  item: HomeListItem;
  /** Súper donde lo vas a comprar según el plan (null = donde salga menos). */
  store: Store | null;
}

/**
 * "Elegir por mí": busca en los súper y propone un producto para cada renglón. Ves todo lo que eligió,
 * cambiás lo que no te guste y confirmás. Con `review`, en vez de elegir, busca si lo que ya comprás
 * tiene una opción bastante más barata.
 */
export function AutopickDialog({
  list,
  targets: initialTargets,
  mode: initialMode,
  review = false,
  onModeChange,
  onClose,
}: {
  list: HomeList;
  targets: AutopickTarget[];
  mode: PickMode;
  review?: boolean;
  onModeChange: (m: PickMode) => void;
  onClose: () => void;
}) {
  const router = useRouter();
  // Los renglones quedan fijos mientras está abierta (la lista de atrás se puede refrescar).
  const [targets] = useState(initialTargets);
  const [mode, setMode] = useState(initialMode);
  const [proposals, setProposals] = useState<Proposal[]>([]);
  const [done, setDone] = useState(0);
  const [running, setRunning] = useState(true);
  /** Lo elegido por renglón: la clave del candidato, o null para dejarlo sin elegir. */
  const [choice, setChoice] = useState<Record<string, string | null>>({});
  const [open, setOpen] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const run = useRef(0);

  const start = useCallback(
    async (m: PickMode) => {
      const id = ++run.current;
      setProposals([]);
      setChoice({});
      setDone(0);
      setRunning(true);
      for (let i = 0; i < targets.length; i += CHUNK) {
        const chunk = targets.slice(i, i + CHUNK);
        const r = await send<{ proposals: Proposal[] }>(`/api/home/lists/${list.id}/autopick`, "POST", {
          mode: m,
          items: chunk.map((t) => ({ itemId: t.item.id, store: t.store })),
        });
        if (id !== run.current) return;
        if (!r.ok) {
          toast(r.error, "bad");
          break;
        }
        setProposals((p) => [...p, ...r.data.proposals]);
        setChoice((c) => {
          const n = { ...c };
          // Al revisar, los cambios sugeridos arrancan sin marcar: decidís vos.
          for (const p of r.data.proposals) n[p.itemId] = review ? null : p.pick?.key ?? null;
          return n;
        });
        setDone(Math.min(targets.length, i + CHUNK));
      }
      if (id === run.current) setRunning(false);
    },
    [list.id, targets, review],
  );

  const [firstMode] = useState(initialMode);
  useEffect(() => {
    // Arranca solo al abrir; cambiar el modo vuelve a buscar.
    // eslint-disable-next-line react-hooks/set-state-in-effect -- la búsqueda corre por tandas y actualiza el progreso
    start(firstMode);
    const r = run;
    return () => {
      r.current++;
    };
  }, [start, firstMode]);

  function changeMode(m: PickMode) {
    setMode(m);
    onModeChange(m);
    start(m);
  }

  const itemOf = (id: string) => targets.find((t) => t.item.id === id)?.item;
  const candidatesOf = (p: Proposal) => [p.pick, ...p.alternatives].filter((c): c is Candidate => c != null);
  const chosen = proposals
    .map((p) => ({ p, c: candidatesOf(p).find((c) => c.key === choice[p.itemId]) ?? null }))
    .filter((x): x is { p: Proposal; c: Candidate } => x.c != null);
  const shown = review ? proposals.filter((p) => p.pick) : proposals;
  const errors = [...new Set(proposals.flatMap((p) => p.errors))];

  async function save() {
    if (!chosen.length) return;
    setSaving(true);
    let linked = 0;
    for (let i = 0; i < chosen.length; i += 12) {
      const part = chosen.slice(i, i + 12);
      const r = await send<{ linked: number }>(`/api/home/lists/${list.id}/autopick/apply`, "POST", {
        picks: part.map(({ p, c }) => ({
          itemId: p.itemId,
          candidate: { key: c.key, kind: c.kind, productId: c.productId, name: c.name, brand: c.brand, ean: c.ean, imageUrl: c.imageUrl, hits: c.hits },
        })),
      });
      if (!r.ok) {
        setSaving(false);
        toast(r.error, "bad");
        router.refresh();
        return;
      }
      linked += r.data.linked;
    }
    setSaving(false);
    toast(review ? `Cambiaste ${linked} productos` : `Listo: ${linked} productos elegidos`);
    onClose();
    router.refresh();
  }

  return (
    <Dialog title={review ? "¿Hay algo más barato?" : "Elegir por mí"} onClose={onClose}>
      <div className="space-y-4">
        {!review && (
          <div className="space-y-1.5">
            <Segmented label="Cómo elegir" size="sm" options={PICK_MODES.map((m) => ({ value: m, label: PICK_MODE_LABEL[m] }))} value={mode} onChange={changeMode} />
            <p className="px-1 text-xs text-ink-3">{PICK_MODE_HINT[mode]}</p>
          </div>
        )}

        {running && (
          <p className="flex items-center gap-2 px-1 text-sm text-ink-2">
            <Loader2 className="h-4 w-4 animate-spin" />
            Buscando en la Coope, ChangoMás y Carrefour… {done} de {targets.length}
          </p>
        )}

        {!running && review && shown.length === 0 && <p className="px-1 text-sm text-ink-2">Lo que comprás ya está bien de precio. No encontré nada que salga al menos 15% menos.</p>}

        <ul className="divide-y divide-ink/[0.06]">
          {shown.map((p) => {
            const item = itemOf(p.itemId);
            const cands = candidatesOf(p);
            const sel = cands.find((c) => c.key === choice[p.itemId]) ?? null;
            const isOpen = open === p.itemId;
            return (
              <li key={p.itemId} className="py-3">
                <p className="mb-1.5 flex items-baseline justify-between gap-2 px-1 text-xs text-ink-3">
                  <span className="truncate">
                    {item ? `${qtyLabel(item.qty)} × ` : ""}
                    {p.wanted}
                  </span>
                  {p.reason && sel && <span className="shrink-0 text-good">{sel.key === p.pick?.key ? p.reason : "Elegido por vos"}</span>}
                </p>
                {review && p.current && p.pick ? (
                  <button
                    type="button"
                    onClick={() => setChoice((c) => ({ ...c, [p.itemId]: c[p.itemId] ? null : p.pick!.key }))}
                    className={cn("flex w-full items-center gap-2 rounded-xl border px-2.5 py-2 text-left text-sm", sel ? "border-good/40 bg-good-soft" : "border-glass/80 bg-glass/50")}
                  >
                    <span className={cn("flex h-5 w-5 shrink-0 items-center justify-center rounded-md border", sel ? "border-good bg-good text-white" : "border-ink/20")}>{sel && <Check className="h-3.5 w-3.5" />}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-ink-2 line-through decoration-ink-3">
                        {p.current.name} · {money(p.current.bestCents)}
                      </span>
                      <span className="flex items-center gap-1 truncate">
                        <ArrowRight className="h-3.5 w-3.5 shrink-0" /> {p.pick.name}
                      </span>
                    </span>
                    <CandidatePrice c={p.pick} />
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => setOpen(isOpen ? null : p.itemId)}
                      className="flex w-full items-center gap-3 rounded-xl px-1 py-1 text-left text-sm hover:bg-glass/60"
                      aria-expanded={isOpen}
                    >
                      <Thumb src={sel?.imageUrl} />
                      <span className="min-w-0 flex-1">
                        <span className={cn("block truncate", !sel && "text-ink-3")}>{sel ? sel.name : cands.length ? "Sin elegir" : "No encontré nada parecido"}</span>
                        {sel && (
                          <span className="block truncate text-xs text-ink-3">
                            {TIER_LABEL[sel.tier]}
                            {sel.kind === "mine" ? " · de tus productos" : ""}
                          </span>
                        )}
                      </span>
                      {sel && <CandidatePrice c={sel} />}
                      {cands.length > 0 && <ChevronDown className={cn("h-4 w-4 shrink-0 text-ink-3 transition-transform", isOpen && "rotate-180")} />}
                    </button>
                    {isOpen && (
                      <ul className="mt-1.5 space-y-1 rounded-xl bg-glass/40 p-1.5">
                        {cands.map((c) => (
                          <li key={c.key}>
                            <button
                              type="button"
                              onClick={() => (setChoice((x) => ({ ...x, [p.itemId]: c.key })), setOpen(null))}
                              className={cn("flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left text-sm", choice[p.itemId] === c.key ? "bg-surface shadow-sm" : "hover:bg-glass/80")}
                            >
                              <Thumb src={c.imageUrl} className="h-8 w-8" />
                              <span className="min-w-0 flex-1">
                                <span className="block truncate">{c.name}</span>
                                <span className="block truncate text-[11px] text-ink-3">
                                  {TIER_LABEL[c.tier]} ·{" "}
                                  {STORES.filter((s) => c.prices[s] != null)
                                    .map((s) => STORE_LABEL[s])
                                    .join(", ")}
                                </span>
                              </span>
                              <CandidatePrice c={c} />
                            </button>
                          </li>
                        ))}
                        <li>
                          <button type="button" onClick={() => (setChoice((x) => ({ ...x, [p.itemId]: null })), setOpen(null))} className="w-full rounded-lg px-2 py-1.5 text-left text-xs text-ink-2 hover:bg-glass/80">
                            Dejarlo sin elegir (lo elijo después)
                          </button>
                        </li>
                      </ul>
                    )}
                  </>
                )}
              </li>
            );
          })}
        </ul>

        {errors.length > 0 && <p className="px-1 text-xs text-warn">Algunos súper no respondieron: {errors.slice(0, 3).join(" · ")}</p>}

        <div className="sticky bottom-0 -mx-1 bg-surface/90 px-1 pt-2 pb-1 backdrop-blur">
          <Button className="w-full" size="lg" onClick={save} disabled={saving || running || chosen.length === 0}>
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
            {review ? `Cambiar ${chosen.length}` : `Usar estos (${chosen.length})`}
          </Button>
          {!review && !running && <p className="mt-1.5 text-center text-[11px] text-ink-3">Quedan guardados para todos los meses. Los podés cambiar cuando quieras.</p>}
        </div>
      </div>
    </Dialog>
  );
}

function CandidatePrice({ c }: { c: Candidate }) {
  return (
    <span className="num shrink-0 text-right text-xs">
      <span className="block font-medium text-ink">{money(c.bestCents)}</span>
      <span className="block text-ink-3">{c.perLabel ?? STORE_LABEL[c.bestStore]}</span>
      {c.perLabel && <Badge className="mt-0.5 px-1.5 py-0 text-[10px]">{STORE_LABEL[c.bestStore]}</Badge>}
    </span>
  );
}
