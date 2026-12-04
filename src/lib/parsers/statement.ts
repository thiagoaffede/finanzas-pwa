import type { ISODate } from "@/types/finance";
import { parseAmountToCents } from "@/lib/finance/money";
import { normalizeDate } from "./normalize";

/**
 * Importar movimientos desde un resumen de tarjeta o un extracto (banco, Mercado Pago, billetera).
 * Acepta el CSV que bajás de la web/app o el texto de un PDF digital. Es una ayuda: todo pasa por
 * una pantalla de revisión antes de guardarse.
 */

export interface StatementLine {
  date: ISODate;
  description: string;
  /** Siempre positivo; `isIncome` dice el sentido. */
  amountCents: number;
  isIncome: boolean;
  /** "C.03/06": cuota de una compra anterior (normalmente ya cargada). */
  installment: { number: number; total: number } | null;
}

const MONTHS: Record<string, number> = { ene: 1, feb: 2, mar: 3, abr: 4, may: 5, jun: 6, jul: 7, ago: 8, sep: 9, set: 9, oct: 10, nov: 11, dic: 12 };

/** "05/11/26", "2026-11-05", "05-Nov-26", "05 nov 2026" → ISO. */
export function statementDate(raw: string): ISODate | null {
  const s = raw.trim().toLowerCase().replace(/\s+/g, " ");
  const direct = normalizeDate(s.split(" ")[0]);
  if (direct) return direct;
  const m = /^(\d{1,2})[\s\-/.]([a-z]{3})[a-z]*\.?[\s\-/.](\d{2,4})/.exec(s);
  if (m && MONTHS[m[2]]) {
    const y = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
    return `${y}-${String(MONTHS[m[2]]).padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  }
  return null;
}

function installmentOf(desc: string): StatementLine["installment"] {
  const m = /\b(?:c(?:uota)?\.?\s*)(\d{1,2})\s*\/\s*(\d{1,2})\b/i.exec(desc);
  if (!m) return null;
  const number = Number(m[1]);
  const total = Number(m[2]);
  return total > 1 && number >= 1 && number <= total ? { number, total } : null;
}

// ─── CSV ────────────────────────────────────────────────────────────────────

/** Separa una línea CSV respetando comillas. */
function splitCsvLine(line: string, sep: string): string[] {
  const out: string[] = [];
  let cur = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (quoted) {
      if (c === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cur += c;
    } else if (c === '"') quoted = true;
    else if (c === sep) {
      out.push(cur);
      cur = "";
    } else cur += c;
  }
  out.push(cur);
  return out.map((v) => v.trim());
}

const norm = (h: string) => h.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z_ ]/g, "").trim();
const HEADERS = {
  date: /^(fecha( de (operacion|movimiento|compra|origen))?|date|release_date|fecha_operacion|dia)$/,
  description: /^(descripcion|detalle|concepto|movimiento|comercio|establecimiento|description|transaction_type|referencia|nombre)$/,
  amount: /^(monto|importe|amount|transaction_net_amount|valor|importe en pesos|importe pesos|monto en pesos|pesos)$/,
  debit: /^(debito|debitos|egreso|egresos|salida|cargo|debe)$/,
  credit: /^(credito|creditos|ingreso|ingresos|entrada|abono|haber)$/,
};

function parseCsv(text: string): StatementLine[] | null {
  const lines = text.replace(/^﻿/, "").split(/\r?\n/).filter((l) => l.trim());
  // La fila de títulos puede no ser la primera (algunos bancos ponen datos de la cuenta arriba).
  for (let h = 0; h < Math.min(lines.length, 15); h++) {
    const sep = [";", ",", "\t"].sort((a, b) => lines[h].split(b).length - lines[h].split(a).length)[0];
    const cols = splitCsvLine(lines[h], sep).map(norm);
    const find = (re: RegExp) => cols.findIndex((c) => re.test(c));
    const iDate = find(HEADERS.date);
    const iDesc = find(HEADERS.description);
    const iAmount = find(HEADERS.amount);
    const iDebit = find(HEADERS.debit);
    const iCredit = find(HEADERS.credit);
    if (iDate < 0 || (iAmount < 0 && iDebit < 0)) continue;

    const out: StatementLine[] = [];
    for (const line of lines.slice(h + 1)) {
      const v = splitCsvLine(line, sep);
      const date = statementDate(v[iDate] ?? "");
      if (!date) continue;
      const description = (iDesc >= 0 ? v[iDesc] : "")?.replace(/\s+/g, " ").trim() || "Movimiento";
      let signed: number | null = null;
      if (iAmount >= 0) {
        const raw = (v[iAmount] ?? "").replace(/\s/g, "");
        const cents = parseAmountToCents(raw.replace(/^[-−]/, "").replace(/^\((.*)\)$/, "$1"));
        if (cents !== null) signed = /^[-−(]/.test(raw) ? -cents : cents;
      } else {
        const debit = parseAmountToCents(v[iDebit] ?? "") ?? 0;
        const credit = iCredit >= 0 ? (parseAmountToCents(v[iCredit] ?? "") ?? 0) : 0;
        signed = credit - Math.abs(debit);
      }
      if (!signed) continue;
      out.push({ date, description, amountCents: Math.abs(signed), isIncome: false, installment: installmentOf(description), ...{ signed } } as StatementLine & { signed: number });
    }
    if (!out.length) continue;
    // En los extractos los gastos son negativos. Si TODO es positivo (resumen de tarjeta), son gastos.
    const rows = out as (StatementLine & { signed: number })[];
    const allPositive = rows.every((r) => r.signed > 0);
    return rows.map(({ signed, ...r }) => ({ ...r, isIncome: !allPositive && signed > 0 }));
  }
  return null;
}

// ─── Texto de PDF ───────────────────────────────────────────────────────────

const DATE_START = String.raw`(\d{1,2}[/.-]\d{1,2}(?:[/.-]\d{2,4})?|\d{1,2}[\s\-/.](?:ene|feb|mar|abr|may|jun|jul|ago|sep|set|oct|nov|dic)[a-z]*\.?(?:[\s\-/.]\d{2,4})?)`;
const AMOUNT_END = String.raw`(-?\$?\s?-?\d{1,3}(?:\.\d{3})*,\d{2}-?|-?\$?\s?-?\d+,\d{2}-?|-?\$?\s?-?\d{1,3}(?:,\d{3})*\.\d{2}-?)`;
const SKIP = /\b(saldo (anterior|actual|inicial|final)|total|subtotal|pago minimo|su pago|vencimiento|cierre|limite|tasa|intereses? (financ|punit)|cft|tna|tea)\b/i;

function parseText(text: string, year: number): StatementLine[] {
  const out: StatementLine[] = [];
  const re = new RegExp(String.raw`^\s*${DATE_START}\s+(.+?)\s+${AMOUNT_END}(?:\s+${AMOUNT_END})?\s*$`, "i");
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/\s+/g, " ").trim();
    const m = re.exec(line);
    if (!m) continue;
    const description = m[2].replace(/^\*\s*/, "").replace(/\s+\d{6,}$/, "").trim();
    if (!description || SKIP.test(description)) continue;
    const dateRaw = m[1];
    const date = /^\d{1,2}[/.-]\d{1,2}$/.test(dateRaw) ? statementDate(`${dateRaw}/${year}`) : (statementDate(dateRaw) ?? statementDate(`${dateRaw} ${year}`));
    if (!date) continue;
    // Con dos montos (pesos y dólares, o importe y saldo) vale el primero.
    const amountRaw = m[3].replace(/[$\s]/g, "");
    const negative = amountRaw.startsWith("-") || amountRaw.endsWith("-");
    const cents = parseAmountToCents(amountRaw.replace(/-/g, ""));
    if (!cents) continue;
    out.push({ date, description, amountCents: cents, isIncome: false, installment: installmentOf(description), ...{ negative } } as StatementLine & { negative: boolean });
  }
  // Resumen de tarjeta: los montos van positivos (gastos) y los negativos son pagos o bonificaciones.
  // Extracto: si hay negativos y positivos, los negativos son gastos.
  const rows = out as (StatementLine & { negative: boolean })[];
  const negatives = rows.filter((r) => r.negative).length;
  const expensesAreNegative = negatives > rows.length / 2;
  return rows.map(({ negative, ...r }) => ({ ...r, isIncome: expensesAreNegative ? !negative : negative }));
}

/** Lee un CSV o el texto de un PDF. `year` completa las fechas sin año ("05/11"). */
export function parseStatement(content: string, opts: { year: number; kind: "csv" | "text" }): StatementLine[] {
  const rows = (opts.kind === "csv" ? parseCsv(content) : null) ?? parseText(content, opts.year);
  return rows.sort((a, b) => a.date.localeCompare(b.date));
}
