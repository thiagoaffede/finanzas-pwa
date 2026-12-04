"use client";

import { useSyncExternalStore } from "react";
import { Monitor, Moon, Sun } from "lucide-react";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Segmented } from "@/components/ui/segmented";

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
  // La barra de estado del celu sigue al tema elegido (con "Automático", cada etiqueta vuelve a su color).
  document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]').forEach((m) => {
    const own = m.media.includes("dark") ? "#0d131d" : "#e4eaf0";
    m.content = t === "system" ? own : t === "dark" ? "#0d131d" : "#e4eaf0";
  });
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
      <Segmented
        label="Tema"
        value={theme}
        onChange={apply}
        className="[&>button]:h-9"
        options={OPTIONS.map(({ v, label, Icon }) => ({
          value: v,
          label: (
            <>
              <Icon className="h-4 w-4" /> {label}
            </>
          ),
        }))}
      />
    </Card>
  );
}
