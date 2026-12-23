import { parseBillExtraction } from "./bill-parser";
import { parsePhoneBill } from "./phone-bill";
import { billFromText } from "./text-extraction";

/** Lo que se saca de una factura que llegó por mail: Personal (solo tu línea) o BVC. */
export interface MailBill {
  provider: "PERSONAL" | "BVC";
  amountCents: number;
  /** Total de la factura, cuando lo que pagás es solo una parte. */
  totalCents: number | null;
  dueDate: string;
  secondDueDate: string | null;
  issueDate: string | null;
  /** Para no cargar dos veces la misma. */
  invoiceNumber: string;
}

export function parseMailBill(text: string, fileName: string, line: string): MailBill | null {
  if (/bvnet\s*s\.?\s*a/i.test(text)) {
    const read = parseBillExtraction(billFromText(text).extraction);
    if (!read.ok || read.value.provider !== "BVC") return null;
    const { amountCents, dueDate, secondDueDate } = read.value;
    const number = /(\d{4}-\d{8})/.exec(fileName)?.[1] ?? `${dueDate}-${amountCents}`;
    return { provider: "BVC", amountCents, totalCents: null, dueDate, secondDueDate: secondDueDate ?? null, issueDate: null, invoiceNumber: `BVC ${number}` };
  }
  const phone = parsePhoneBill(text, line);
  if (!phone) return null;
  const { lineCents, ...rest } = phone;
  return { provider: "PERSONAL", amountCents: lineCents, secondDueDate: null, ...rest };
}
