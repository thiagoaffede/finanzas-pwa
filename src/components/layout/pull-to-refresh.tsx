"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { RefreshCw } from "lucide-react";
import { haptic } from "@/lib/ui/haptics";
import { cn } from "@/lib/utils";

const TRIGGER = 72;
const MAX = 120;

/**
 * Tirar para abajo desde arriba de todo para actualizar (en el celu). Vuelve a pedir los datos de la
 * página sin recargarla. No hace nada con mouse, con una ventana abierta o si no estás arriba de todo.
 */
export function PullToRefresh({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [pull, setPull] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [pending, startTransition] = useTransition();
  const pullRef = useRef(0);

  useEffect(() => {
    let y0 = 0;
    let x0 = 0;
    let active = false;
    let armed = false;

    const onStart = (e: TouchEvent) => {
      active = false;
      if (e.touches.length !== 1 || window.scrollY > 0 || document.body.dataset.sheet) return;
      // No en elementos que se desplazan solos (tablas anchas, listas con scroll).
      for (let el = e.target as HTMLElement | null; el && el !== document.body; el = el.parentElement) {
        if (el.scrollTop > 0) return;
      }
      y0 = e.touches[0].clientY;
      x0 = e.touches[0].clientX;
      active = true;
      armed = false;
    };
    const onMove = (e: TouchEvent) => {
      if (!active) return;
      const dy = e.touches[0].clientY - y0;
      const dx = e.touches[0].clientX - x0;
      if (!pullRef.current && (dy <= 0 || Math.abs(dx) > dy || window.scrollY > 0)) {
        if (dy < 0 || Math.abs(dx) > 10) active = false;
        return;
      }
      if (e.cancelable) e.preventDefault();
      // Cuanto más tirás, más cuesta (como el rebote de iOS).
      const next = Math.min(MAX, dy * 0.5);
      pullRef.current = next;
      setPull(next);
      setDragging(true);
      if (next >= TRIGGER && !armed) {
        armed = true;
        haptic();
      } else if (next < TRIGGER) armed = false;
    };
    const onEnd = () => {
      if (!active) return;
      active = false;
      setDragging(false);
      if (pullRef.current >= TRIGGER) startTransition(() => router.refresh());
      pullRef.current = 0;
      setPull(0);
    };
    window.addEventListener("touchstart", onStart, { passive: true });
    window.addEventListener("touchmove", onMove, { passive: false });
    window.addEventListener("touchend", onEnd);
    window.addEventListener("touchcancel", onEnd);
    return () => {
      window.removeEventListener("touchstart", onStart);
      window.removeEventListener("touchmove", onMove);
      window.removeEventListener("touchend", onEnd);
      window.removeEventListener("touchcancel", onEnd);
    };
  }, [router]);

  const offset = pending ? 48 : pull;
  const progress = Math.min(1, pull / TRIGGER);
  return (
    <>
      <div
        aria-hidden={!pending}
        className={cn("pointer-events-none fixed inset-x-0 z-20 flex justify-center lg:hidden", !dragging && "transition-[transform,opacity] duration-500 ease-spring")}
        style={{ top: "calc(env(safe-area-inset-top) + 4.5rem)", transform: `translateY(${offset - 44}px)`, opacity: pending ? 1 : progress }}
      >
        <span className="glass-bar flex h-9 w-9 items-center justify-center rounded-full">
          <RefreshCw className={cn("h-4 w-4 text-ink-2", pending && "animate-spin")} style={pending ? undefined : { transform: `rotate(${progress * 270}deg)` }} />
          {pending && <span className="sr-only">Actualizando…</span>}
        </span>
      </div>
      <div className={cn(!dragging && "transition-transform duration-500 ease-spring")} style={offset ? { transform: `translateY(${offset}px)` } : undefined}>
        {children}
      </div>
    </>
  );
}
