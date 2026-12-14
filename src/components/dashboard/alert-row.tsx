"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { EyeOff, RotateCcw, X } from "lucide-react";
import { SwipeRow } from "@/components/ui/swipe-row";
import { TodoRow } from "@/components/dashboard/todo-row";
import { send } from "@/lib/client-api";
import { toast } from "@/lib/ui/toast";
import { alertKey, type HomeAlert } from "@/lib/home";
import { cn } from "@/lib/utils";

const ALERT_DOT = { bad: "bg-bad", warn: "bg-warn", accent: "bg-accent", good: "bg-good", neutral: "bg-ink-3" } as const;

/**
 * Un aviso de "Para revisar". Con la X (o deslizando a la izquierda en el celu) lo descartás:
 * queda oculto en todos tus dispositivos hasta que el aviso cambie.
 */
export function AlertRow({ a, canDismiss }: { a: HomeAlert; canDismiss: boolean }) {
  const router = useRouter();
  const [gone, setGone] = useState(false);
  const [, startTransition] = useTransition();

  async function dismiss() {
    setGone(true);
    const r = await send("/api/alerts/dismissed", "POST", { key: alertKey(a) });
    if (!r.ok) {
      setGone(false);
      toast(r.error, "bad");
      return;
    }
    toast("Aviso descartado", "info");
    startTransition(() => router.refresh());
  }

  if (gone) return null;

  const row = (
    <div className="relative">
      <TodoRow href={a.href} highlight={a.tone === "bad"} className={cn(canDismiss && "pr-11")}>
        <span className={cn("mt-0.5 h-2.5 w-2.5 shrink-0 self-start rounded-full", ALERT_DOT[a.tone])} />
        <span className="min-w-0 flex-1">
          <span className="block font-medium">{a.title}</span>
          <span className="block text-xs text-ink-3">{a.text}</span>
        </span>
      </TodoRow>
      {canDismiss && (
        <button
          type="button"
          onClick={dismiss}
          aria-label={`Descartar aviso: ${a.title}`}
          title="Descartar"
          className="absolute right-1.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full text-ink-3 transition-colors hover:bg-ink/[0.06] hover:text-ink active:bg-ink/[0.1]"
        >
          <X className="h-4 w-4" />
        </button>
      )}
    </div>
  );

  if (!canDismiss) return row;
  return (
    <SwipeRow id={`alert-${a.id}`} className="rounded-2xl" actions={[{ label: "Descartar", icon: EyeOff, tone: "neutral", onAction: dismiss }]}>
      {row}
    </SwipeRow>
  );
}

/** "N avisos ocultos · Volver a mostrar": trae de vuelta todo lo que descartaste. */
export function RestoreAlerts({ count }: { count: number }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [, startTransition] = useTransition();

  async function restore() {
    setBusy(true);
    const r = await send("/api/alerts/dismissed", "DELETE");
    setBusy(false);
    if (!r.ok) {
      toast(r.error, "bad");
      return;
    }
    toast(count === 1 ? "Volvió el aviso" : "Volvieron los avisos", "info");
    startTransition(() => router.refresh());
  }

  return (
    <button
      type="button"
      onClick={restore}
      disabled={busy}
      className="inline-flex items-center gap-1 text-xs text-ink-3 hover:text-accent disabled:opacity-60"
    >
      <RotateCcw className="h-3 w-3" />
      {count} {count === 1 ? "aviso oculto" : "avisos ocultos"} · volver a mostrar
    </button>
  );
}
