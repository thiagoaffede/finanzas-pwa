"use client";

import { useSyncExternalStore } from "react";
import { Monitor, Moon, Sun } from "lucide-react";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

type Theme = "system" | "light" | "dark";
const OPTIONS: { v: Theme; label: string; Icon: typeof Sun }[] = [
  { v: "system", label: "Automático", Icon: Monitor },
  { v: "light", label: "Claro", Icon: Sun },
  { v: "dark", label: "Oscuro", Icon: Moon },
];

const listeners = new Set<() => void>();
function read(): Theme {
  try {
    const t = localStorage.getItem("theme");
    return t === "light" || t === "dark" ? t : "system";
  } catch {
    return "system";
  }
}
function apply(t: Theme) {
  try {
    if (t === "system") localStorage.removeItem("theme");
    else localStorage.setItem("theme", t);
  } catch {
    /* sin almacenamiento: vale solo para esta pestaña */
  }
  if (t === "system") delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = t;
  listeners.forEach((l) => l());
}

/** Claro, oscuro o como el sistema. Se guarda en este dispositivo. */
export function ThemePicker() {
  const theme = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    read,
    () => "system" as Theme,
  );
  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>Apariencia</CardTitle>
          <CardDescription>Automático sigue el modo de tu celu o compu. Se guarda en este dispositivo.</CardDescription>
        </div>
      </CardHeader>
      <div role="radiogroup" aria-label="Tema" className="grid grid-cols-3 gap-2">
        {OPTIONS.map(({ v, label, Icon }) => (
          <button
            key={v}
            type="button"
            role="radio"
            aria-checked={theme === v}
            onClick={() => apply(v)}
            className={cn(
              "flex h-11 items-center justify-center gap-2 rounded-xl border text-sm",
              theme === v ? "border-ink bg-ink text-paper" : "border-border bg-glass/60 text-ink-2 hover:bg-glass",
            )}
          >
            <Icon className="h-4 w-4" /> {label}
          </button>
        ))}
      </div>
    </Card>
  );
}
