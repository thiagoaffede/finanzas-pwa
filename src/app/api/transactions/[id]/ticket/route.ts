import { json } from "@/lib/api";
import { requireDb } from "@/lib/api-db";
import { removeTransactionTicket, setTransactionTicket } from "@/lib/data/repository";

const UUID = /^[0-9a-f-]{36}$/i;
/** Vercel corta los pedidos de más de 4,5 MB; las fotos se achican en el celu antes de subir. */
const MAX_BYTES = 4 * 1024 * 1024;
const TYPES = ["image/jpeg", "image/png", "image/webp", "application/pdf"];

/** Foto (o PDF) del ticket de un gasto: la guarda o la reemplaza. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) return json({ error: "No encontrado" }, { status: 404 });
  const { db, res } = requireDb();
  if (!db) return res;
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return json({ error: "Falta el archivo" }, { status: 400 });
  if (file.size > MAX_BYTES) return json({ error: "El archivo supera 4 MB." }, { status: 413 });
  if (!TYPES.includes(file.type)) return json({ error: "Subí una foto (JPG, PNG o WEBP) o un PDF." }, { status: 415 });
  const documentId = await setTransactionTicket(db, id, { mimeType: file.type, fileName: file.name || null, data: new Uint8Array(await file.arrayBuffer()) });
  if (!documentId) return json({ error: "Movimiento no encontrado" }, { status: 404 });
  return json({ documentId });
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) return json({ error: "No encontrado" }, { status: 404 });
  const { db, res } = requireDb();
  if (!db) return res;
  return json({ removed: await removeTransactionTicket(db, id) });
}
