import { z } from "zod";
import { json, parseBody } from "@/lib/api";
import { requireDb } from "@/lib/api-db";
import { applyPicks } from "@/lib/hogar/autopick-server";
import { STORES } from "@/lib/hogar/types";
import { todayAR } from "@/lib/finance";
import type { Candidate } from "@/lib/hogar/autopick";

export const maxDuration = 60;

type Ctx = { params: Promise<{ id: string }> };

const text = (max: number) => z.string().trim().max(max);
const hit = z.object({
  store: z.enum(STORES),
  code: text(40).regex(/^[\w-]*$/),
  name: text(300),
  brand: text(120).nullable(),
  ean: text(14).regex(/^\d*$/).nullable(),
  priceCents: z.number().int().min(0).nullable(),
  promoCents: z.number().int().min(0).nullable(),
  promoLabel: text(60).nullable(),
  imageUrl: text(500).nullish(),
});
const candidate = z.object({
  key: text(80),
  kind: z.enum(["mine", "store"]),
  productId: z.string().uuid().nullable(),
  name: text(300).min(1),
  brand: text(120).nullable(),
  ean: text(14).regex(/^\d*$/).nullable(),
  imageUrl: text(500)
    .refine((v) => !v || /^https:\/\//i.test(v))
    .nullable(),
  // Renglones de una revisión abierta antes de sacar Vital pueden traer "vital": se ignora.
  hits: z.record(z.string(), z.unknown()).transform((h) => Object.fromEntries(Object.entries(h).filter(([k]) => (STORES as readonly string[]).includes(k)))).pipe(z.partialRecord(z.enum(STORES), hit)),
});

const body = z.object({
  picks: z.array(z.object({ itemId: z.string().uuid(), candidate })).min(1).max(60),
});

/** Guarda lo elegido en "Elegir por mí": vincula los renglones y crea los productos nuevos. */
export async function POST(req: Request, { params }: Ctx) {
  const b = await parseBody(req, body);
  if (!b.ok) return b.res;
  const { db, res } = requireDb();
  if (!db) return res;
  const picks = b.data.picks.map((p) => ({ itemId: p.itemId, candidate: p.candidate as unknown as Candidate }));
  return json(await applyPicks(db, (await params).id, picks, todayAR()));
}
