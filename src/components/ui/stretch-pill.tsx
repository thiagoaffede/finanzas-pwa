"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";

/**
 * La pastilla que marca la opción elegida y viaja de una a otra estirándose como una goma: el borde
 * que va adelante usa un resorte rápido y el de atrás uno más lento (curvas `lead` y `trail`).
 * Va dentro de un contenedor `relative`, antes de las opciones (y las opciones, con `relative`).
 */
export function StretchPill({
  index,
  count,
  axis = "x",
  inset = 0,
  gap = 0,
  size,
  className,
}: {
  /** La opción elegida; -1 si no hay ninguna (la pastilla se desvanece donde estaba). */
  index: number;
  count: number;
  axis?: "x" | "y";
  /** Relleno del contenedor y separación entre opciones, en px. */
  inset?: number;
  gap?: number;
  /** Largo fijo en px, centrado en la opción. Si no se da, la ocupa entera. */
  size?: number;
  className?: string;
}) {
  const [at, setAt] = useState({ index: Math.max(0, index), forward: true });
  if (index >= 0 && index !== at.index) setAt({ index, forward: index > at.index });

  const cell = `((100% - ${2 * inset + (count - 1) * gap}px) / ${count})`;
  const margin = size === undefined ? "0px" : `(${cell} - ${size}px) / 2`;
  const edge = (cellsBefore: number) => `calc(${inset}px + ${cellsBefore} * (${cell} + ${gap}px) + ${margin})`;
  const start = edge(at.index);
  const end = edge(count - 1 - at.index);

  return (
    <span aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit]">
      <span
        className={cn("stretch-pill absolute", index < 0 && "opacity-0", className)}
        data-axis={axis}
        data-forward={at.forward}
        style={axis === "x" ? { left: start, right: end } : { top: start, bottom: end }}
      />
    </span>
  );
}
