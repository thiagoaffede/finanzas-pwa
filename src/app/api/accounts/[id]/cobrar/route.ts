import { z } from "zod";
import { json, parseBody } from "@/lib/api";
import { requireDb } from "@/lib/api-db";
import { collectFixedTerm } from "@/lib/data/repository";

const input = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  /** Lo que cobraste en total (capital + intereses). */
  receivedCents: z.number().int().positive(),
  /** Adónde va la plata si no se renueva. */
  toAccountId: z.string().uuid().nullish(),
  renew: z.object({ termDays: z.number().int().min(1).max(3650), annualRateBps: z.number().int().min(0).max(100_000) }).nullish(),
});

/** Cobrar (o renovar) un plazo fijo vencido. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const body = await parseBody(req, input);
  if (!body.ok) return body.res;
  const { db, res } = requireDb();
  if (!db) return res;
  const r = await collectFixedTerm(db, (await params).id, body.data);
  return "error" in r ? json({ error: r.error }, { status: 400 }) : json(r);
}
