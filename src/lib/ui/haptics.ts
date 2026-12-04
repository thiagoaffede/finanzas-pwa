/**
 * Un toquecito de vibración al confirmar algo (como el "tic" de iOS).
 * En Android anda; Safari en iPhone no deja vibrar desde una web, así que ahí no hace nada.
 */
export function haptic(kind: "light" | "success" | "warning" = "light") {
  try {
    if (typeof navigator === "undefined" || !("vibrate" in navigator)) return;
    if (reducedMotion()) return;
    navigator.vibrate(kind === "light" ? 8 : kind === "success" ? [10, 60, 14] : [20, 40, 20]);
  } catch {
    /* sin vibración */
  }
}

/** "Reducir movimiento" activado en el celu o la compu. */
export function reducedMotion(): boolean {
  return typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true;
}
