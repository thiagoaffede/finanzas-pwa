import { cn } from "@/lib/utils";

/**
 * Ícono de Pila: tres barras apiladas (plata, facu, casa) sobre el cuadrado tinta; la de arriba, en lima, es "lo de hoy".
 * Es el mismo dibujo que public/icons/icon.svg. El cuadrado usa --color-brand-tile (en oscuro, un azul un poco más claro).
 */
export function PilaMark({ className, title }: { className?: string; title?: string }) {
  return (
    <svg viewBox="0 0 100 100" className={cn("shrink-0", className)} role={title ? "img" : undefined} aria-label={title} aria-hidden={title ? undefined : true}>
      <rect width="100" height="100" rx="23" fill="var(--color-brand-tile)" />
      <rect x="19" y="62" width="62" height="15" rx="7.5" fill="#ffffff" fillOpacity="0.38" />
      <rect x="26" y="43" width="50" height="15" rx="7.5" fill="#ffffff" fillOpacity="0.72" />
      <rect x="22" y="24" width="42" height="15" rx="7.5" fill="var(--color-lime)" />
    </svg>
  );
}

/** El nombre escrito: "pila" en minúscula con el puntito lima. */
export function PilaWordmark({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-[0.18em] font-brand font-bold tracking-[-0.03em]", className)}>
      pila
      <span aria-hidden className="inline-block h-[0.24em] w-[0.24em] rounded-full bg-lime-dot" />
    </span>
  );
}
