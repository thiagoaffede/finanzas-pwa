import { z } from "zod";
import { json, parseBody } from "@/lib/api";
import { requireDb } from "@/lib/api-db";
import { confirmMailBill, discardMailBill, getBillMailConfig, gmailScript, pendingMailBills, setupBillMail } from "@/lib/bill-mail";

export const dynamic = "force-dynamic";

/** GET: facturas por revisar y el script para Gmail. */
export async function GET(req: Request) {
  const { db, res } = requireDb();
  if (!db) return res;
  const config = await getBillMailConfig(db);
  return json({
    line: config?.line ?? null,
    lastSeenAt: config?.lastSeenAt ?? null,
    script: config ? gmailScript(new URL(req.url).origin, config.token) : null,
    pending: await pendingMailBills(db),
  });
}

const input = z.discriminatedUnion("action", [
  z.object({ action: z.literal("setup"), line: z.string().refine((v) => /^\d{8,11}$/.test(v.replace(/\D/g, "")), "Número de línea incompleto") }),
  z.object({ action: z.literal("confirm"), id: z.string().uuid() }),
  z.object({ action: z.literal("discard"), id: z.string().uuid() }),
]);

export async function POST(req: Request) {
  const body = await parseBody(req, input);
  if (!body.ok) return body.res;
  const { db, res } = requireDb();
  if (!db) return res;
  const d = body.data;
  if (d.action === "setup") {
    await setupBillMail(db, d.line);
    return json({ ok: true });
  }
  const done = d.action === "confirm" ? await confirmMailBill(db, d.id) : await discardMailBill(db, d.id);
  return done ? json({ ok: true }) : json({ error: "Esa factura ya no está por revisar" }, { status: 404 });
}
