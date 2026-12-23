import { cn } from "@/lib/utils";

/** El tilde que se dibuja al marcar algo (y se borra al desmarcarlo). */
export function Tick({ on, className }: { on: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" aria-hidden data-on={on} className={cn("tick", className)}>
      <path d="M5 12.5l4.5 4.5L19 7.5" pathLength={1} />
    </svg>
  );
}

/** Texto que se tacha de izquierda a derecha al marcarlo como hecho (anda también en varios renglones). */
export function Strike({ on, children }: { on: boolean; children: React.ReactNode }) {
  return (
    <span className="strike" data-on={on}>
      {children}
    </span>
  );
}
