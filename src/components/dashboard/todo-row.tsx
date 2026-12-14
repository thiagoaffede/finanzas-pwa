import Link from "next/link";
import { cn } from "@/lib/utils";

/** Fila tipo "todo": pastilla de vidrio con el punto de color, el texto y el monto. */
export function TodoRow({ href, children, highlight, className }: { href?: string; children: React.ReactNode; highlight?: boolean; className?: string }) {
  const cls = cn(
    "flex min-h-12 items-center gap-3 rounded-2xl border border-glass/80 bg-glass/55 px-3.5 py-2.5 text-sm shadow-[0_1px_2px_rgba(30,52,84,0.05)] transition-colors",
    href && "hover:bg-glass/85 active:bg-glass",
    highlight && "stripes",
    className,
  );
  return href ? (
    <Link href={href} className={cls}>
      {children}
    </Link>
  ) : (
    <div className={cls}>{children}</div>
  );
}
