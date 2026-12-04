import { createHash } from "node:crypto";
import { z } from "zod";
import { json, parseBody } from "@/lib/api";
import { requireDb } from "@/lib/api-db";
import { createTransaction } from "@/lib/data/repository";
import { checkBudgetAlerts } from "@/lib/budget-alerts";
import { todayAR } from "@/lib/finance";
import { PAYMENT_METHODS } from "@/types/finance";

const body = z.object({
  accountId: z.string().uuid().nullish(),
  paymentMethod: z.enum(PAYMENT_METHODS).default("debito"),
  rows: z
    .array(
      z.object({
        date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        description: z.string().min(1).max(200),
        amountCents: z.number().int().positive(),
        isIncome: z.boolean(),
        category: z.string().max(60),
      }),
    )
    .min(1)
    .max(500),
});

/**
 * Guarda los movimientos elegidos del resumen. Cada uno lleva un id derivado de sus datos,
 * así importar dos veces el mismo archivo no los duplica.
 */
export async function POST(req: Request) {
  const parsed = await parseBody(req, body);
  if (!parsed.ok) return parsed.res;
  const { db, res } = requireDb();
  if (!db) return res;
  const { accountId, paymentMethod, rows } = parsed.data;
  let created = 0;
  let skipped = 0;
  for (const r of rows) {
    const clientId = "imp-" + createHash("sha256").update([accountId ?? "", r.date, r.description, r.amountCents, r.isIncome].join("|")).digest("hex").slice(0, 40);
    const tx = await createTransaction(db, {
      date: r.date,
      amountCents: r.amountCents,
      isIncome: r.isIncome,
      category: r.category,
      description: r.description,
      accountId: accountId ?? null,
      paymentMethod: r.isIncome ? "transferencia" : paymentMethod,
      installmentsCount: 1,
      owedCents: 0,
      clientId,
    });
    if (tx) created++;
    else skipped++;
  }
  if (created) await checkBudgetAlerts(db, todayAR()).catch(() => null);
  return json({ created, skipped });
}
