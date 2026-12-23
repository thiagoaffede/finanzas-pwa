import { z } from "zod";
import { json, parseBody } from "@/lib/api";
import { requireDb } from "@/lib/api-db";
import { checkBudgetAlerts } from "@/lib/budget-alerts";
import { todayAR } from "@/lib/finance";
import { confirmMovements } from "@/lib/mercadopago";

export const maxDuration = 60;

const key = z.string().min(1).max(120);
const body = z.object({
  accountId: z.string().uuid(),
  decisions: z
    .array(
      z.discriminatedUnion("action", [
        z.object({ key, action: z.literal("ignore") }),
        z.object({ key, action: z.literal("move"), category: z.string().min(1).max(60), description: z.string().min(1).max(200) }),
        z.object({ key, action: z.literal("transfer"), otherAccountId: z.string().uuid() }),
      ]),
    )
    .min(1)
    .max(200),
});

export async function POST(req: Request) {
  const parsed = await parseBody(req, body);
  if (!parsed.ok) return parsed.res;
  const { db, res } = requireDb();
  if (!db) return res;
  const result = await confirmMovements(db, parsed.data.accountId, parsed.data.decisions);
  if (result.created) await checkBudgetAlerts(db, todayAR()).catch(() => null);
  return json(result);
}
