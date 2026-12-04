"use client";

import { useSyncExternalStore } from "react";

/** Avisos cortos arriba de la pantalla, tipo "isla" de iPhone ("Guardado", "Pagado"…). */
export type ToastTone = "good" | "bad" | "info";
export interface Toast {
  id: number;
  text: string;
  tone: ToastTone;
}

let current: Toast | null = null;
let seq = 0;
let timer: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function toast(text: string, tone: ToastTone = "good", ms = 2600) {
  current = { id: ++seq, text, tone };
  emit();
  clearTimeout(timer);
  timer = setTimeout(dismissToast, ms);
}

export function dismissToast() {
  current = null;
  emit();
}

export function useToast(): Toast | null {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => current,
    () => null,
  );
}
