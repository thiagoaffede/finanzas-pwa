"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { Button } from "./button";
import { haptic, reducedMotion } from "@/lib/ui/haptics";
import { cn } from "@/lib/utils";

const CloseContext = createContext<(() => void) | null>(null);

/** Ventanas abiertas, la de arriba al final: Escape cierra solo esa. */
const openDialogs: symbol[] = [];

/** Cierra la ventana en la que estás, con la animación de salida (por ejemplo, después de guardar). */
export function useDialogClose() {
  return useContext(CloseContext);
}

/** Cuánto hay que bajarla (fracción del alto) o qué tan rápido (px/ms) para que se cierre al soltar. */
const DISMISS_FRACTION = 0.28;
const DISMISS_VELOCITY = 0.55;

/**
 * Ventana para editar: en el celu es una hoja que sube desde abajo y se cierra deslizándola hacia
 * abajo (desde la rayita o desde arriba del todo del contenido); en pantallas grandes, centrada.
 * Se monta en <body> para que ninguna tarjeta la recorte.
 */
export function Dialog({
  title,
  onClose,
  children,
  wide,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  /** Ventana grande, casi toda la pantalla; el contenido maneja su propio scroll. */
  wide?: boolean;
}) {
  const [closing, setClosing] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const backdropRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  const closingRef = useRef(false);
  const close = useCallback(() => {
    if (closingRef.current) return;
    closingRef.current = true;
    setClosing(true);
    // Espera a que termine la animación de salida (sin animación, se cierra en el próximo cuadro).
    window.setTimeout(() => onCloseRef.current(), reducedMotion() ? 0 : 260);
  }, []);

  // Si la cierra el que la abrió (por ejemplo, al guardar), igual sale con animación:
  // se deja una copia que baja y desaparece.
  useLayoutEffect(() => {
    const root = rootRef.current;
    return () => {
      if (!root || closingRef.current || reducedMotion()) return;
      const ghost = root.cloneNode(true) as HTMLElement;
      queueMicrotask(() => {
        // Si sigue en la página no se cerró (React en desarrollo monta dos veces).
        if (root.isConnected) return;
        ghost.style.pointerEvents = "none";
        ghost.setAttribute("aria-hidden", "true");
        ghost
          .querySelectorAll("[data-state]")
          .forEach((el) => el.setAttribute("data-state", "closing"));
        document.body.appendChild(ghost);
        window.setTimeout(() => ghost.remove(), 300);
      });
    };
  }, []);

  useEffect(() => {
    const id = Symbol();
    openDialogs.push(id);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && openDialogs[openDialogs.length - 1] === id && close();
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.body.dataset.sheet = "open";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
      openDialogs.splice(openDialogs.indexOf(id), 1);
      if (!openDialogs.length) delete document.body.dataset.sheet;
    };
  }, [close]);

  // Arrastrar para cerrar (solo táctil y solo en el celu, donde es una hoja).
  useEffect(() => {
    const sheet = sheetRef.current;
    if (!sheet) return;
    let startY = 0;
    let startScroll = 0;
    let dragging = false;
    let fromHandle = false;
    let samples: { y: number; t: number }[] = [];

    const isSheet = () => window.matchMedia("(max-width: 639px)").matches;
    const setOffset = (px: number, animate: boolean) => {
      sheet.style.transition = animate
        ? "transform 0.5s var(--ease-spring)"
        : "none";
      sheet.style.transform = px ? `translateY(${px}px)` : "";
      if (backdropRef.current) {
        backdropRef.current.style.transition = animate
          ? "opacity 0.3s ease"
          : "none";
        backdropRef.current.style.opacity = px
          ? String(Math.max(0, 1 - px / sheet.offsetHeight))
          : "";
      }
    };

    const onStart = (e: TouchEvent) => {
      if (!isSheet() || e.touches.length !== 1) return;
      startY = e.touches[0].clientY;
      startScroll = sheet.scrollTop;
      fromHandle = !!(e.target as HTMLElement).closest("[data-sheet-handle]");
      // En la ventana grande el scroll es de adentro: solo se arrastra desde arriba.
      if (wide && !fromHandle) return void (startY = Infinity);
      dragging = false;
      samples = [{ y: startY, t: e.timeStamp }];
    };
    const onMove = (e: TouchEvent) => {
      if (!isSheet() || e.touches.length !== 1) return;
      const y = e.touches[0].clientY;
      const dy = y - startY;
      if (!dragging) {
        // Desde el contenido solo si está arriba de todo (si no, es un scroll normal).
        if (
          dy > 6 &&
          (fromHandle || (startScroll <= 0 && sheet.scrollTop <= 0))
        ) {
          dragging = true;
          startY = y;
        } else return;
      }
      e.preventDefault();
      const d = y - startY;
      // Hacia arriba ofrece resistencia (como el rebote de iOS).
      setOffset(d > 0 ? d : -Math.sqrt(-d) * 2, false);
      samples.push({ y, t: e.timeStamp });
      if (samples.length > 5) samples.shift();
    };
    const onEnd = () => {
      if (!dragging) return;
      dragging = false;
      const first = samples[0];
      const last = samples[samples.length - 1];
      const velocity =
        last && first && last.t > first.t
          ? (last.y - first.y) / (last.t - first.t)
          : 0;
      const offset = last ? last.y - startY : 0;
      if (
        offset > sheet.offsetHeight * DISMISS_FRACTION ||
        (velocity > DISMISS_VELOCITY && offset > 20)
      ) {
        haptic();
        sheet.style.transition = "";
        if (backdropRef.current) backdropRef.current.style.transition = "";
        close();
      } else setOffset(0, true);
    };

    sheet.addEventListener("touchstart", onStart, { passive: true });
    sheet.addEventListener("touchmove", onMove, { passive: false });
    sheet.addEventListener("touchend", onEnd);
    sheet.addEventListener("touchcancel", onEnd);
    return () => {
      sheet.removeEventListener("touchstart", onStart);
      sheet.removeEventListener("touchmove", onMove);
      sheet.removeEventListener("touchend", onEnd);
      sheet.removeEventListener("touchcancel", onEnd);
    };
  }, [close, wide]);

  const state = closing ? "closing" : "open";
  return createPortal(
    <CloseContext.Provider value={close}>
      <div
        ref={rootRef}
        className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4"
        onClick={close}
      >
        <div
          ref={backdropRef}
          aria-hidden
          data-state={state}
          className="sheet-backdrop absolute inset-0 bg-[#111a2c]/25 backdrop-blur-[2px]"
        />
        <div
          ref={sheetRef}
          role="dialog"
          aria-modal="true"
          aria-label={title}
          data-state={state}
          className={cn(
            "sheet relative w-full min-w-0 overflow-x-hidden overscroll-contain rounded-t-[28px] border border-glass/80 bg-surface p-5 pt-0 shadow-[0_-12px_40px_-12px_rgba(30,52,84,0.35)] sm:rounded-card sm:pt-5",
            wide ? "flex h-[95dvh] max-w-6xl flex-col overflow-hidden pb-0 sm:h-[90dvh]" : "max-h-[90dvh] max-w-md overflow-y-auto pb-[calc(1.25rem+env(safe-area-inset-bottom))]",
          )}
          onClick={(e) => e.stopPropagation()}
        >
          <div
            data-sheet-handle
            className="sticky top-0 z-10 -mx-5 mb-1 bg-surface/95 px-5 pt-2.5 backdrop-blur-sm sm:static sm:mx-0 sm:mb-0 sm:bg-transparent sm:px-0 sm:pt-0 sm:backdrop-blur-none"
          >
            <div
              aria-hidden
              className="mx-auto mb-2 h-[5px] w-9 rounded-full bg-ink/20 sm:hidden"
            />
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-[15px] font-semibold text-ink">{title}</h3>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Cerrar"
                onClick={close}
                className="h-8 w-8 rounded-full bg-ink/[0.06] text-ink-2"
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
          </div>
          {children}
        </div>
      </div>
    </CloseContext.Provider>,
    document.body,
  );
}
