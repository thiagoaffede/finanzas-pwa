"use client";

import { useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Search, X } from "lucide-react";
import { Input, Select } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { addMonths } from "@/lib/finance/dates";
import type { MovementFilters } from "@/lib/data/repository";
import { CATEGORIES } from "./quick-expense";

const MONTH_NAMES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const monthLabel = (ym: string) => `${MONTH_NAMES[Number(ym.slice(5, 7)) - 1]} ${ym.slice(0, 4)}`;

/** Buscador y filtros de Movimientos. Viven en la URL (?q=&mes=&cuenta=&cat=&tipo=) para poder volver atrás. */
export function MovementFiltersBar({ filters, month, accounts }: { filters: MovementFilters | null; month: string; accounts: { id: string; name: string }[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const [q, setQ] = useState(filters?.q ?? "");
  const months = Array.from({ length: 18 }, (_, i) => addMonths(month, -i));

  function go(patch: Partial<Record<"q" | "mes" | "cuenta" | "cat" | "tipo", string>>) {
    const next = {
      q: filters?.q ?? "",
      mes: filters?.month ?? "",
      cuenta: filters?.accountId ?? "",
      cat: filters?.category ?? "",
      tipo: filters?.type ?? "",
      ...patch,
    };
    const params = new URLSearchParams(Object.entries(next).filter(([, v]) => v));
    const qs = params.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }

  return (
    <div className="mb-3 space-y-2">
      <form
        className="relative"
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          go({ q: q.trim() });
        }}
      >
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3" />
        <Input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onBlur={() => q.trim() !== (filters?.q ?? "") && go({ q: q.trim() })}
          placeholder="Buscar en todos los meses (Coto, nafta, Netflix…)"
          aria-label="Buscar movimientos"
          className="pl-9"
        />
      </form>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Select aria-label="Mes" value={filters?.month ?? ""} onChange={(e) => go({ mes: e.target.value })}>
          <option value="">{filters ? "Todos los meses" : "Este mes"}</option>
          {months.map((m) => (
            <option key={m} value={m}>
              {monthLabel(m)}
            </option>
          ))}
        </Select>
        <Select aria-label="Cuenta" value={filters?.accountId ?? ""} onChange={(e) => go({ cuenta: e.target.value })}>
          <option value="">Todas las cuentas</option>
          {accounts.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </Select>
        <Select aria-label="Categoría" value={filters?.category ?? ""} onChange={(e) => go({ cat: e.target.value })}>
          <option value="">Todas las categorías</option>
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </Select>
        <Select aria-label="Tipo" value={filters?.type ?? ""} onChange={(e) => go({ tipo: e.target.value })}>
          <option value="">Gastos e ingresos</option>
          <option value="gasto">Solo gastos</option>
          <option value="ingreso">Solo ingresos</option>
        </Select>
      </div>
      {filters && (
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            setQ("");
            router.replace(pathname, { scroll: false });
          }}
        >
          <X className="h-3.5 w-3.5" /> Limpiar filtros
        </Button>
      )}
    </div>
  );
}
