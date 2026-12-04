"use client";

import { useSyncExternalStore } from "react";

/**
 * El título grande de la página (estilo iOS) avisa cuál es y si ya quedó tapado por la barra de arriba.
 * La barra muestra el título chiquito solo cuando el grande no se ve.
 */
type State = { title: string | null; hidden: boolean };
let state: State = { title: null, hidden: false };
const listeners = new Set<() => void>();

export function setLargeTitle(next: State) {
  if (state.title === next.title && state.hidden === next.hidden) return;
  state = next;
  listeners.forEach((l) => l());
}

const SERVER: State = { title: null, hidden: false };

export function useLargeTitle(): State {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
    () => SERVER,
  );
}
