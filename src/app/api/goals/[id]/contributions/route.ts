import { json, parseBody } from "@/lib/api";
import { requireDb } from "@/lib/api-db";
import { addGoalContribution, checkGoalContribution } from "@/lib/data/repository";
import { goalContributionInput, normalizeContribution } from "@/lib/schemas";
import { todayAR } from "@/lib/finance";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const body = await parseBody(req, goalContributionInput);
  if (!body.ok) return body.res;
  const { db, res } = requireDb();
  if (!db) return res;
  const goalId = (await params).id;
  const c = normalizeContribution(body.data, todayAR());
  const error = await checkGoalContribution(db, goalId, c);
  if (error) return json({ error }, { status: 400 });
  return json(await addGoalContribution(db, goalId, c), { status: 201 });
}
