"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { Dialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { send } from "@/lib/client-api";
import { toast } from "@/lib/ui/toast";
import { cn } from "@/lib/utils";
import { AREA_LABEL, type HomeList } from "@/lib/hogar/types";
import { BASICS_SOLO, PRESETS } from "@/lib/hogar/templates";
import { qtyLabel } from "./format";

const key = (n: string) => n.trim().toLowerCase();

/** Listas prearmadas: elegís cuáles renglones querés y entran a la lista del mes, para vincular después. */
export function PresetDialog({ list, onClose }: { list: HomeList; onClose: () => void }) {
  const router = useRouter();
  const [preset, setPreset] = useState<(typeof PRESETS)[number]["id"]>("todo");
  const have = useMemo(() => new Set(list.items.filter((i) => i.status !== "comprado").map((i) => key(i.name))), [list.items]);
  const [off, setOff] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);

  const p = PRESETS.find((x) => x.id === preset)!;
  const items = BASICS_SOLO.filter((i) => (p.areas as readonly string[]).includes(i.area));
  const chosen = items.filter((i) => !off.has(i.name) && !have.has(key(i.name)));
  const areas = [...new Set(items.map((i) => i.area))];

  const toggle = (name: string) =>
    setOff((s) => {
      const n = new Set(s);
      if (n.has(name)) n.delete(name);
      else n.add(name);
      return n;
    });

  async function add() {
    if (!chosen.length) return;
    setBusy(true);
    const r = await send<{ added: number }>(`/api/home/lists/${list.id}/preset`, "POST", { items: chosen.map(({ name, qty }) => ({ name, qty })) });
    setBusy(false);
    if (!r.ok) return toast(r.error, "bad");
    toast(`${r.data.added} productos a la lista. Tocá cada uno para elegir cuál y ver precios.`);
    onClose();
    router.refresh();
  }

  return (
    <Dialog title="Listas prearmadas" onClose={onClose}>
      <div className="space-y-4">
        <div className="grid grid-cols-3 gap-1 rounded-2xl border border-glass/80 bg-glass/40 p-1">
          {PRESETS.map((x) => (
            <button
              key={x.id}
              type="button"
              onClick={() => setPreset(x.id)}
              className={cn("rounded-xl px-2 py-1.5 text-xs font-medium", preset === x.id ? "bg-surface shadow-sm" : "text-ink-2")}
            >
              {x.label}
            </button>
          ))}
        </div>
        <p className="text-sm text-ink-2">{p.hint} Para alguien que vive solo. Sacá lo que no uses; después tocás cada uno para elegir la marca y ver precios.</p>
        <div className="max-h-[50vh] space-y-3 overflow-y-auto pr-1">
          {areas.map((a) => (
            <div key={a}>
              <p className="mb-1 text-xs font-medium text-ink-2">{AREA_LABEL[a]}</p>
              <ul className="space-y-0.5">
                {items
                  .filter((i) => i.area === a)
                  .map((i) => {
                    const already = have.has(key(i.name));
                    return (
                      <li key={i.name}>
                        <label className={cn("flex items-center gap-3 rounded-xl px-2 py-1.5 text-sm", already && "opacity-50")}>
                          <input type="checkbox" className="h-4 w-4 accent-[var(--color-ink)]" checked={!already && !off.has(i.name)} disabled={already} onChange={() => toggle(i.name)} />
                          <span className="min-w-0 flex-1">{i.name}</span>
                          <span className="num text-xs text-ink-3">{already ? "ya está" : `× ${qtyLabel(i.qty)}`}</span>
                        </label>
                      </li>
                    );
                  })}
              </ul>
            </div>
          ))}
        </div>
        <Button className="w-full" onClick={add} disabled={busy || !chosen.length}>
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          Agregar {chosen.length} a la lista
        </Button>
      </div>
    </Dialog>
  );
}
