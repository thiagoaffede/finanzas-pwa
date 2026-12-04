"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { haptic } from "@/lib/ui/haptics";

export interface SwipeAction {
  label: string;
  icon: LucideIcon;
  tone?: "accent" | "bad" | "good" | "neutral";
  onAction: () => void;
}

const TONE = {
  accent: "bg-accent",
  bad: "bg-bad",
  good: "bg-good",
  neutral: "bg-ink-3",
} as const;
const ACTION_WIDTH = 74;

// Solo una fila abierta a la vez (como en Mail): al abrir otra, la anterior se cierra.
let openId: string | null = null;
const listeners = new Set<() => void>();
function setOpenId(id: string | null) {
  openId = id;
  listeners.forEach((l) => l());
}
function useOpenId() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => openId,
    () => null,
  );
}

/**
 * Fila que se desliza hacia la izquierda con el dedo para mostrar acciones (editar, borrar…), como
 * en las listas de iPhone. Con mouse o teclado no cambia nada: la fila se sigue tocando como siempre.
 */
export function SwipeRow({
  id,
  actions,
  children,
  className,
}: {
  id: string;
  actions: SwipeAction[];
  children: React.ReactNode;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const open = useOpenId() === id;
  const [offset, setOffset] = useState(0);
  const offsetRef = useRef(0);
  const [dragging, setDragging] = useState(false);
  const width = actions.length * ACTION_WIDTH;
  const shown = dragging ? offset : open ? -width : 0;

  useEffect(() => {
    const el = ref.current;
    if (!el || !actions.length) return;
    let x0 = 0;
    let y0 = 0;
    let base = 0;
    let mode: "none" | "h" | "v" = "none";
    let last = 0;
    let lastT = 0;
    let vx = 0;

    const onStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) return;
      x0 = e.touches[0].clientX;
      y0 = e.touches[0].clientY;
      base = openId === id ? -width : 0;
      mode = "none";
      last = x0;
      lastT = e.timeStamp;
      vx = 0;
    };
    const onMove = (e: TouchEvent) => {
      if (e.touches.length !== 1 || mode === "v") return;
      const x = e.touches[0].clientX;
      const dx = x - x0;
      const dy = e.touches[0].clientY - y0;
      if (mode === "none") {
        if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
        mode = Math.abs(dx) > Math.abs(dy) ? "h" : "v";
        if (mode === "v") return;
        if (openId !== id) setOpenId(null);
        setDragging(true);
      }
      e.preventDefault();
      let next = base + dx;
      // Más allá de las acciones (o hacia la derecha) ofrece resistencia.
      if (next > 0) next = Math.sqrt(next) * 2;
      if (next < -width) next = -width - Math.sqrt(-width - next) * 3;
      offsetRef.current = next;
      setOffset(next);
      if (e.timeStamp > lastT) vx = (x - last) / (e.timeStamp - lastT);
      last = x;
      lastT = e.timeStamp;
    };
    const onEnd = () => {
      if (mode !== "h") return;
      mode = "none";
      setDragging(false);
      const o = offsetRef.current;
      const willOpen = vx < -0.3 || (vx <= 0.3 && o < -width / 2);
      if (willOpen && openId !== id) haptic();
      setOpenId(willOpen ? id : openId === id ? null : openId);
    };
    el.addEventListener("touchstart", onStart, { passive: true });
    el.addEventListener("touchmove", onMove, { passive: false });
    el.addEventListener("touchend", onEnd);
    el.addEventListener("touchcancel", onEnd);
    return () => {
      el.removeEventListener("touchstart", onStart);
      el.removeEventListener("touchmove", onMove);
      el.removeEventListener("touchend", onEnd);
      el.removeEventListener("touchcancel", onEnd);
    };
  }, [id, width, actions.length]);

  // Tocar en cualquier otro lado cierra la fila abierta.
  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpenId(null);
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [open]);

  return (
    <div ref={ref} className={cn("relative overflow-hidden", className)}>
      {/* Las acciones ocupan solo lo que se descubrió (la fila es transparente, sobre el vidrio). */}
      <div
        aria-hidden={!open}
        className={cn(
          "absolute inset-y-0 right-0 flex overflow-hidden",
          !dragging && "transition-[width] duration-500 ease-spring",
        )}
        style={{ width: Math.max(0, -shown) }}
      >
        {actions.map((a) => (
          <button
            key={a.label}
            type="button"
            tabIndex={open ? 0 : -1}
            onClick={() => {
              setOpenId(null);
              a.onAction();
            }}
            className={cn(
              "flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 overflow-hidden whitespace-nowrap text-[11px] font-medium text-white",
              TONE[a.tone ?? "neutral"],
            )}
          >
            <a.icon className="h-[18px] w-[18px]" />
            {a.label}
          </button>
        ))}
      </div>
      <div
        className={cn(
          "relative",
          !dragging && "transition-transform duration-500 ease-spring",
        )}
        style={{ transform: shown ? `translateX(${shown}px)` : undefined }}
        onClickCapture={(e) => {
          // Con la fila abierta, el toque la cierra en vez de abrir el editor.
          if (open) {
            e.preventDefault();
            e.stopPropagation();
            setOpenId(null);
          }
        }}
      >
        {children}
      </div>
    </div>
  );
}
