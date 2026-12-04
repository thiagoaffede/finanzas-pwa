"use client";

import { useEffect } from "react";

/**
 * Pone el número rojo en el ícono de la app instalada (vencimientos de hoy o atrasados) y lo
 * borra cuando no hay. En iPhone anda con la app agregada a la pantalla de inicio y los avisos activados.
 */
export function AppBadge({ count }: { count: number }) {
  useEffect(() => {
    const nav = navigator as Navigator & { setAppBadge?: (n?: number) => Promise<void>; clearAppBadge?: () => Promise<void> };
    if (!nav.setAppBadge) return;
    (count > 0 ? nav.setAppBadge(count) : (nav.clearAppBadge?.() ?? Promise.resolve())).catch(() => {});
  }, [count]);
  return null;
}
