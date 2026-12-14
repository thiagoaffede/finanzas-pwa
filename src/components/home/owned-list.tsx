"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { CollapsibleSection, TODO_LIST } from "@/components/ui/section";
import { send } from "@/lib/client-api";
import { toast } from "@/lib/ui/toast";
import { ROOM_LABEL, ROOMS, type HomeOwned, type Room } from "@/lib/hogar/types";
import { dm } from "./format";

/** Lo que ya hay en casa. Lo que comprás desde la mudanza se suma solo. */
export function OwnedList({ owned, canSave }: { owned: HomeOwned[]; canSave: boolean }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [room, setRoom] = useState<Room>("cocina");

  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    const r = await send("/api/home/owned", "POST", { name: name.trim(), room });
    if (!r.ok) return toast(r.error, "bad");
    setName("");
    router.refresh();
  }

  async function remove(o: HomeOwned) {
    const r = await send(`/api/home/owned/${o.id}`, "DELETE");
    if (!r.ok) return toast(r.error, "bad");
    router.refresh();
  }

  const rooms = ROOMS.filter((r) => owned.some((o) => (o.room ?? "otros") === r));
  return (
    <section className="space-y-2 lg:panel">
      <h2 className="px-1 text-[15px] font-semibold">Lo que tengo</h2>
      <p className="px-1 text-xs text-ink-3">Así la lista de la mudanza te avisa si algo ya lo tenés. Lo que comprás desde la mudanza aparece acá solo.</p>
      {canSave && (
        <form onSubmit={add} className="flex gap-2">
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Ej. Microondas" aria-label="Qué tenés" />
          <Select value={room} onChange={(e) => setRoom(e.target.value as Room)} className="w-36" aria-label="Ambiente">
            {ROOMS.map((r) => (
              <option key={r} value={r}>
                {ROOM_LABEL[r]}
              </option>
            ))}
          </Select>
          <Button type="submit" size="icon" aria-label="Agregar">
            <Plus className="h-4 w-4" />
          </Button>
        </form>
      )}
      {owned.length === 0 && <p className="px-1 text-sm text-ink-3">Nada cargado todavía.</p>}
      {rooms.map((r) => {
        const items = owned.filter((o) => (o.room ?? "otros") === r);
        return (
          <CollapsibleSection key={r} title={ROOM_LABEL[r]} count={items.length} open>
            <ul className={TODO_LIST}>
              {items.map((o) => (
                <li key={o.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                  <span className="min-w-0 truncate">
                    {o.name}
                    {o.acquiredOn && <span className="ml-1.5 text-xs text-ink-3">desde {dm(o.acquiredOn)}</span>}
                  </span>
                  {canSave && (
                    <Button size="icon" variant="ghost" className="h-7 w-7 text-ink-3" aria-label={`Borrar ${o.name}`} onClick={() => remove(o)}>
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          </CollapsibleSection>
        );
      })}
    </section>
  );
}
