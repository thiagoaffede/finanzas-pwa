import { json } from "@/lib/api";
import { requireDb } from "@/lib/api-db";
import { categoryHistory, listTransactions } from "@/lib/data/repository";
import { buildCategoryHints, guessCategory } from "@/lib/finance/category-guess";
import { addDays, addMonthsToDate } from "@/lib/finance/dates";
import { todayAR } from "@/lib/finance";
import { parseStatement } from "@/lib/parsers/statement";
import { pdfText } from "@/lib/parsers/text-extraction";

export const maxDuration = 60;
const MAX_BYTES = 4 * 1024 * 1024;

/**
 * Lee un resumen de tarjeta o un extracto (CSV o PDF digital) y devuelve los movimientos para revisar.
 * No guarda nada: eso lo hace /api/import/confirm con lo que elijas.
 */
export async function POST(req: Request) {
  const { db, res } = requireDb();
  if (!db) return res;
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return json({ error: "Falta el archivo" }, { status: 400 });
  if (file.size > MAX_BYTES) return json({ error: "El archivo supera 4 MB." }, { status: 413 });

  const isPdf = file.type === "application/pdf" || /\.pdf$/i.test(file.name);
  const isCsv = /\.(csv|txt|tsv)$/i.test(file.name) || file.type.startsWith("text/");
  if (!isPdf && !isCsv) return json({ error: "Subí el CSV o el PDF del resumen (el que bajás de la web o la app del banco)." }, { status: 415 });

  const today = todayAR();
  const content = isPdf ? await pdfText(new Uint8Array(await file.arrayBuffer())).catch(() => "") : await file.text();
  if (content.replace(/\s/g, "").length < 20) return json({ error: "El archivo no tiene texto para leer (¿es un PDF escaneado?)." }, { status: 422 });
  const lines = parseStatement(content, { year: Number(today.slice(0, 4)), kind: isPdf ? "text" : "csv" }).slice(0, 500);
  if (!lines.length) return json({ error: "No encontré movimientos en el archivo. Si es un CSV, fijate que tenga columnas de fecha y monto." }, { status: 422 });

  const from = addDays(lines[0].date, -3);
  const to = addDays(lines[lines.length - 1].date, 3);
  const [history, existing] = await Promise.all([
    categoryHistory(db, addMonthsToDate(today, -12)),
    listTransactions(db, { from, to, limit: 5000 }),
  ]);
  const hints = buildCategoryHints(history);
  const dayMs = 86_400_000;

  return json({
    rows: lines.map((l, i) => {
      // Posible repetido: mismo monto y sentido, con 3 días de diferencia como mucho.
      const duplicate = existing.some((t) => t.amountCents === l.amountCents && t.isIncome === l.isIncome && Math.abs(Date.parse(t.date) - Date.parse(l.date)) <= 3 * dayMs);
      return {
        key: i,
        ...l,
        category: l.isIncome ? "Ingresos" : (guessCategory(hints, l.description) ?? "Otros"),
        duplicate,
        // Lo que probablemente ya está cargado arranca destildado.
        selected: !duplicate && !(l.installment && l.installment.number > 1),
      };
    }),
  });
}
