import { json } from "@/lib/api";
import { requireDb } from "@/lib/api-db";
import { getBillMailConfig, receiveBillPdf, tokenMatches } from "@/lib/bill-mail";
import { formatARS } from "@/lib/finance/money";
import { dateLabel } from "@/lib/labels";
import { pdfText } from "@/lib/parsers/text-extraction";
import { pushConfigured, sendToAll } from "@/lib/push";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const MAX_BYTES = 4 * 1024 * 1024;

/** Recibe un PDF del script de Gmail. Se autentica con la clave del script, no con la sesión. */
export async function POST(req: Request) {
  const { db, res } = requireDb();
  if (!db) return res;
  const config = await getBillMailConfig(db);
  if (!config || !tokenMatches(config, req.headers.get("authorization"))) return json({ error: "No autorizado" }, { status: 401 });

  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return json({ error: "Falta el archivo" }, { status: 400 });
  if (file.size > MAX_BYTES) return json({ status: "ignored" });

  const data = new Uint8Array(await file.arrayBuffer());
  // pdf.js se queda con el buffer que recibe: va una copia.
  const text = await pdfText(data.slice()).catch(() => "");
  const result = await receiveBillPdf(db, config, { name: file.name, data, text });
  if (result.status === "new" && pushConfigured()) {
    await sendToAll(db, {
      title: `Llegó la factura de ${result.bill.provider === "BVC" ? "BVC" : "Personal"}`,
      body: `${formatARS(result.bill.amountCents)}, vence el ${dateLabel(result.bill.dueDate)}. Entrá para confirmarla.`,
      url: "/movimientos",
      tag: `factura-${result.bill.provider}`,
    }).catch((e) => console.error("push factura", e));
  }
  return json({ status: result.status });
}
