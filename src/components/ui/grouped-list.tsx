import Link from "next/link";
import { ChevronRight, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

/** Lista agrupada estilo Ajustes de iPhone: una tarjeta con filas y separadores que arrancan después del ícono. */
export function GroupedList({
  title,
  footer,
  children,
  className,
}: {
  title?: string;
  footer?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={className}>
      {title && (
        <h2 className="mb-1.5 px-4 text-[12px] font-medium uppercase tracking-wide text-ink-3">
          {title}
        </h2>
      )}
      <ul className="glass overflow-hidden rounded-card">{children}</ul>
      {footer && <p className="mt-1.5 px-4 text-xs text-ink-3">{footer}</p>}
    </section>
  );
}

/** Cuadradito de color con el ícono en blanco, como en Ajustes. */
export function IconTile({
  icon: Icon,
  tint,
  className,
}: {
  icon: LucideIcon;
  tint?: string;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-[8px] text-white shadow-[inset_0_0_0_0.5px_rgba(0,0,0,0.08)]",
        className,
      )}
      style={{ background: tint ?? "var(--color-ink-3)" }}
    >
      <Icon className="h-[18px] w-[18px]" strokeWidth={2} />
    </span>
  );
}

export function GroupedRow({
  href,
  icon,
  tint,
  label,
  hint,
  detail,
  chevron = true,
}: {
  href: string;
  icon?: LucideIcon;
  tint?: string;
  label: string;
  hint?: string;
  detail?: React.ReactNode;
  chevron?: boolean;
}) {
  return (
    <li>
      <Link
        href={href}
        className="group flex items-center gap-3 pl-4 transition-colors hover:bg-glass/40 active:bg-ink/[0.06]"
      >
        {icon && <IconTile icon={icon} tint={tint} />}
        <span className="flex min-w-0 flex-1 items-center gap-2 border-t border-border/80 py-3 pr-3 [li:first-child_&]:border-t-0">
          <span className="min-w-0 flex-1">
            <span className="block text-[15px] text-ink">{label}</span>
            {hint && (
              <span className="block truncate text-xs text-ink-3">{hint}</span>
            )}
          </span>
          {detail && (
            <span className="shrink-0 text-sm text-ink-3">{detail}</span>
          )}
          {chevron && (
            <ChevronRight
              className="h-4 w-4 shrink-0 text-ink-3/70"
              strokeWidth={2.2}
            />
          )}
        </span>
      </Link>
    </li>
  );
}
