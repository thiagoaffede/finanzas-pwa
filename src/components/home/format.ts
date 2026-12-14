import { formatARS } from "@/lib/finance/money";

export const money = (c: number | null | undefined) => (c == null ? "—" : formatARS(c));
export const qtyLabel = (q: number) => (Number.isInteger(q) ? String(q) : q.toLocaleString("es-AR", { maximumFractionDigits: 2 }));
export const dm = (d: string | null | undefined) => (d ? `${d.slice(8, 10)}/${d.slice(5, 7)}` : "");
