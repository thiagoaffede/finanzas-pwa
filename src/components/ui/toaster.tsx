"use client";

import { useEffect, useState } from "react";
import { CircleAlert, CircleCheck, Info } from "lucide-react";
import { dismissToast, useToast, type Toast } from "@/lib/ui/toast";
import { haptic } from "@/lib/ui/haptics";
import { cn } from "@/lib/utils";

const ICON = { good: CircleCheck, bad: CircleAlert, info: Info } as const;
const ICON_TONE = {
  good: "text-[#43c482]",
  bad: "text-[#f06e6b]",
  info: "text-[#7fb2f5]",
} as const;

/**
 * La "isla": una cápsula oscura que baja desde arriba con un resorte, se queda un ratito y se va.
 * Siempre oscura (como la Dynamic Island), en modo claro y oscuro.
 */
export function Toaster() {
  const t = useToast();
  // Se guarda el último para poder animar la salida.
  const [shown, setShown] = useState<Toast | null>(null);
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    if (t) {
      haptic(t.tone === "bad" ? "warning" : "success");
      queueMicrotask(() => {
        setShown(t);
        setLeaving(false);
      });
      return;
    }
    queueMicrotask(() => setLeaving(true));
    const id = setTimeout(() => setShown(null), 300);
    return () => clearTimeout(id);
  }, [t]);

  if (!shown) return <div aria-live="polite" className="sr-only" />;
  const Icon = ICON[shown.tone];
  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 top-0 z-[60] flex justify-center px-4 pt-[calc(env(safe-area-inset-top)+0.6rem)]"
    >
      <button
        key={shown.id}
        type="button"
        onClick={dismissToast}
        className={cn(
          "pointer-events-auto flex max-w-sm items-center gap-2.5 rounded-full bg-[#0b0f17] py-2.5 pl-3 pr-4 text-sm font-medium text-white shadow-[0_12px_32px_-8px_rgba(0,0,0,0.55)]",
          leaving
            ? "animate-[island-out_0.28s_ease-in_forwards]"
            : "animate-island-in",
        )}
      >
        <Icon className={cn("h-5 w-5 shrink-0", ICON_TONE[shown.tone])} />
        <span className="min-w-0 text-left">{shown.text}</span>
      </button>
    </div>
  );
}
