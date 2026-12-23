"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { LogOut, Settings } from "lucide-react";
import { PilaMark } from "@/components/brand/pila-mark";
import { StretchPill } from "@/components/ui/stretch-pill";
import { cn } from "@/lib/utils";
import { useLargeTitle } from "@/lib/ui/large-title";
import { MORE_ITEM, NAV_ITEMS, SETTINGS_ITEM, type NavItem } from "./nav-items";

function isActive(pathname: string, href: string) {
  // Ojo: "/plan" no tiene que marcar "/planificacion".
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}

/** La sección en la que estás (para el encabezado). */
function currentItem(pathname: string): NavItem | null {
  return [...NAV_ITEMS, SETTINGS_ITEM, MORE_ITEM].find((i) => isActive(pathname, i.href)) ?? null;
}

const RAIL_ACTIVE = "inset-x-0 rounded-2xl bg-ink/[0.07] shadow-[inset_0_0_0_1px_rgba(255,255,255,0.7)]";

/** Ícono de la barra lateral, con el nombre al pasar el mouse. */
function RailLink({ item, active }: { item: NavItem; active: boolean }) {
  const Icon = item.icon;
  return (
    <Link
      href={item.href}
      aria-label={item.label}
      aria-current={active ? "page" : undefined}
      className={cn(
        "group relative flex h-12 w-12 items-center justify-center rounded-2xl text-ink-2 transition-colors hover:bg-ink/[0.05] hover:text-ink",
        active && "text-ink",
      )}
    >
      <Icon className="h-[22px] w-[22px]" strokeWidth={1.6} />
      <span className="pointer-events-none absolute left-full z-50 ml-3 whitespace-nowrap rounded-lg bg-ink px-2.5 py-1 text-xs font-medium text-paper opacity-0 shadow-lg transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
        {item.label}
      </span>
    </Link>
  );
}

export function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  return (
    <aside className="sticky top-0 hidden h-dvh shrink-0 p-4 pr-0 lg:block">
      <div className="glass flex h-full w-20 flex-col items-center gap-2 rounded-[28px] py-4">
        <Link
          href="/"
          aria-label="Pila, inicio"
          className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl shadow-[0_8px_20px_-8px_rgba(17,26,44,0.7)]"
        >
          <PilaMark className="h-14 w-14" />
        </Link>
        <nav className="relative flex flex-col items-center gap-1.5">
          <StretchPill
            axis="y"
            gap={6}
            count={NAV_ITEMS.length}
            index={NAV_ITEMS.findIndex((i) => isActive(pathname, i.href))}
            className={RAIL_ACTIVE}
          />
          {NAV_ITEMS.map((item) => (
            <RailLink key={item.href} item={item} active={isActive(pathname, item.href)} />
          ))}
        </nav>
        <div className="mt-auto flex flex-col items-center gap-1.5">
          <div className="relative">
            <StretchPill axis="y" count={1} index={isActive(pathname, SETTINGS_ITEM.href) ? 0 : -1} className={RAIL_ACTIVE} />
            <RailLink item={SETTINGS_ITEM} active={isActive(pathname, SETTINGS_ITEM.href)} />
          </div>
          <button
            type="button"
            aria-label="Salir"
            title="Salir"
            onClick={async () => {
              await fetch("/api/auth/logout", { method: "POST" });
              router.replace("/login");
              router.refresh();
            }}
            className="flex h-12 w-12 items-center justify-center rounded-2xl text-ink-3 hover:bg-ink/[0.05] hover:text-ink"
          >
            <LogOut className="h-5 w-5" strokeWidth={1.6} />
          </button>
        </div>
      </div>
    </aside>
  );
}

/** Encabezado: en la compu, "Pila · Sección"; en el celu, una barra de app con la sección. */
export function AppHeader({ children }: { children?: React.ReactNode }) {
  const pathname = usePathname();
  const item = currentItem(pathname);
  const large = useLargeTitle();
  return (
    <header className="sticky top-0 z-30 pt-[env(safe-area-inset-top)] lg:static lg:pt-0">
      <div className="mx-3 mt-2 flex h-14 items-center gap-3 rounded-[22px] px-3 max-lg:glass-bar lg:mx-0 lg:mt-0 lg:h-16 lg:px-10">
        <Link href="/" aria-label="Inicio" className="flex h-9 w-9 shrink-0 items-center justify-center lg:hidden">
          <PilaMark className="h-9 w-9" />
        </Link>
        <p className="min-w-0 truncate text-[15px] tracking-tight text-ink-2">
          <span className="hidden font-brand font-bold tracking-[-0.02em] text-ink lg:inline">pila · </span>
          {/* En el celu, el título chiquito aparece recién cuando el grande se va debajo de la barra. */}
          <span
            className={cn(
              "inline-block font-semibold text-ink transition-[opacity,transform] duration-300 ease-sheet lg:hidden",
              large.title && !large.hidden && "translate-y-1.5 opacity-0",
            )}
          >
            {large.title ?? (item?.short === "Inicio" ? "Tu día" : (item?.short ?? "Pila"))}
          </span>
          <span className="hidden font-semibold text-ink lg:inline">{item?.label ?? ""}</span>
        </p>
        <div className="ml-auto flex min-w-0 items-center gap-2">
          {children}
          <Link
            href="/configuracion"
            aria-label="Configuración"
            className="flex h-9 w-9 items-center justify-center rounded-xl text-ink-2 hover:bg-ink/[0.05] hover:text-ink lg:hidden"
          >
            <Settings className="h-[18px] w-[18px]" strokeWidth={1.7} />
          </Link>
        </div>
      </div>
    </header>
  );
}

/** Barra de abajo del celu: flotante, como en una app. */
export function BottomNav() {
  const pathname = usePathname();
  const items = [...NAV_ITEMS.filter((i) => i.bottom), MORE_ITEM];
  // Lo que no está en la barra (Hogar, Reporte, Configuración…) se encuentra en "Más".
  const found = items.findIndex((i) => isActive(pathname, i.href));
  const inMore = [...NAV_ITEMS, SETTINGS_ITEM].some((i) => isActive(pathname, i.href));
  const current = found >= 0 ? found : inMore ? items.length - 1 : -1;
  return (
    <nav
      aria-label="Secciones"
      className="fixed inset-x-0 bottom-0 z-40 px-3 pb-[calc(env(safe-area-inset-bottom)+0.5rem)] select-none lg:hidden"
    >
      <ul className="glass-bar relative mx-auto grid max-w-lg grid-cols-6 rounded-[26px] px-1 py-1.5">
        <StretchPill
          index={current}
          count={items.length}
          inset={4}
          size={44}
          className="top-3 h-8 rounded-full bg-ink shadow-[0_6px_14px_-6px_rgba(17,26,44,0.7)]"
        />
        {items.map(({ href, short, icon: Icon }, i) => {
          const active = i === current;
          return (
            <li key={href} className="relative">
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex flex-col items-center gap-0.5 rounded-[20px] py-1.5 text-[10.5px] font-medium text-ink-3 transition-transform active:scale-90",
                  active && "text-ink",
                )}
              >
                <span
                  className={cn(
                    "flex h-8 w-11 items-center justify-center rounded-full transition-colors duration-200",
                    active && "text-paper",
                  )}
                >
                  <Icon className="h-5 w-5" strokeWidth={active ? 1.9 : 1.6} />
                </span>
                {short}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
