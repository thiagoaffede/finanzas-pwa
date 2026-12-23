import { parseAmountToCents } from "@/lib/finance/money";
import { normalizeDate } from "./normalize";

/**
 * Factura de Personal con varias líneas a nombre de una misma persona: saca solo lo de una línea.
 * La hoja de detalle ("LÍNEA MOVIL (291)…") incluye los adicionales de la línea; el resumen
 * ("MÓVIL - LINEA (291)…") no, así que solo se usa si falta el detalle.
 */
export interface PhoneBill {
  lineCents: number;
  totalCents: number | null;
  dueDate: string;
  issueDate: string | null;
  invoiceNumber: string;
}

export const phoneDigits = (s: string) => s.replace(/\D/g, "");

const AMOUNT = String.raw`\$\s*(\d{1,3}(?:\.\d{3})*,\d{2})`;
const NUMBER = String.raw`\((\d{2,4})\)\s*(\d[\d-]{5,8}\d)`;

export function parsePhoneBill(text: string, line: string): PhoneBill | null {
  if (!/telecom|personal/i.test(text)) return null;
  const want = phoneDigits(line);
  const amountAfter = (label: string) => {
    for (const m of text.matchAll(new RegExp(String.raw`${label}\s*${NUMBER}\s*${AMOUNT}`, "gi"))) {
      if (phoneDigits(m[1] + m[2]) === want) return parseAmountToCents(m[3]);
    }
    return null;
  };
  const lineCents = amountAfter(String.raw`L[IÍií]NEA\s+M[OÓoó]VIL`) ?? amountAfter(String.raw`M[OÓoó]VIL\s*-\s*L[IÍií]NEA`);
  const due = /(?:fecha de vencimiento|fecha vencimiento|vencimiento)\s*:?\s*(\d{1,2}\/\d{1,2}\/\d{4})/i.exec(text);
  const dueDate = due ? normalizeDate(due[1]) : null;
  const invoice = /factura\s*n[°º]?\s*:?\s*(?:n[°º]\s*)?[A-C]?(\d{4,5}-\d{8})/i.exec(text);
  if (!lineCents || lineCents <= 0 || !dueDate || !invoice) return null;
  const total = new RegExp(String.raw`total a pagar\s*:?\s*${AMOUNT}`, "i").exec(text);
  const issued = /fecha de emisi[oó]n\s*:?\s*(\d{1,2}\/\d{1,2}\/\d{4})/i.exec(text);
  return {
    lineCents,
    totalCents: total ? parseAmountToCents(total[1]) : null,
    dueDate,
    issueDate: issued ? normalizeDate(issued[1]) : null,
    invoiceNumber: invoice[1],
  };
}
