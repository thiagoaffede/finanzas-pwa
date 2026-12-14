"use client";

import { useState } from "react";
import { Package } from "lucide-react";
import { cn } from "@/lib/utils";

/** Foto chica del producto, cargada directo desde el súper. Sin foto (o si el link se rompió), un ícono. */
export function Thumb({ src, className }: { src: string | null | undefined; className?: string }) {
  const [broken, setBroken] = useState<string | null>(null);
  const ok = src && broken !== src;
  return (
    <span className={cn("flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-glass/80 bg-white", className)}>
      {ok ? (
        // eslint-disable-next-line @next/next/no-img-element -- fotos de los súper, sin pasar por el optimizador
        <img src={src} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" className="h-full w-full object-contain p-0.5" onError={() => setBroken(src)} />
      ) : (
        <Package className="h-4 w-4 text-ink-3" strokeWidth={1.6} />
      )}
    </span>
  );
}
