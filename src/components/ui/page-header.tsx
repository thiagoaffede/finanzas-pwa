"use client";

import { useEffect, useRef } from "react";
import { setLargeTitle } from "@/lib/ui/large-title";
import { cn } from "@/lib/utils";

/**
 * Título grande, como en las apps de iPhone: al bajar, se va debajo de la barra de arriba
 * y ahí aparece el chiquito.
 */
export function LargeTitle({
  children,
  className,
}: {
  children: string;
  className?: string;
}) {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    // La barra del celu ocupa ~72 px más el área segura; el título "se va" cuando pasa por debajo.
    setLargeTitle({ title: children, hidden: false });
    const io = new IntersectionObserver(
      ([e]) =>
        setLargeTitle({
          title: children,
          hidden: !e.isIntersecting && e.boundingClientRect.top < 80,
        }),
      {
        rootMargin: "-72px 0px 0px 0px",
        threshold: 0,
      },
    );
    io.observe(el);
    return () => {
      io.disconnect();
      setLargeTitle({ title: null, hidden: false });
    };
  }, [children]);
  return (
    <h1
      ref={ref}
      className={cn(
        "text-[32px] font-bold leading-tight tracking-tight text-ink lg:text-[26px] lg:font-semibold",
        className,
      )}
    >
      {children}
    </h1>
  );
}

export function PageHeader({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <LargeTitle>{title}</LargeTitle>
        {description && (
          <p className="mt-1 text-sm text-ink-2">{description}</p>
        )}
      </div>
      {children}
    </div>
  );
}
