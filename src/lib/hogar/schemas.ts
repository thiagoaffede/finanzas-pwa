import { z } from "zod";
import { AREAS, PRIORITIES, ROOMS, STORES } from "./types";
import { PICK_MODES } from "./autopick";
import { STRATEGIES } from "./shop-plan";

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha YYYY-MM-DD");
const text = (max: number) => z.string().trim().max(max);
const cents = z.number().int().min(0).max(1_000_000_000_00);
const qty = z.number().min(0).max(10_000);
const code = text(40).regex(/^[\w-]*$/, "Código inválido");

const productFields = {
  name: text(120).min(1),
  area: z.enum(AREAS),
  usualQty: qty,
  monthly: z.boolean(),
  ean: text(14).regex(/^\d{0,14}$/, "Código de barras: solo números").nullish(),
  coopeCode: code.nullish(),
  vitalSku: code.nullish(),
  vitalPackUnits: z.number().int().min(1).max(1000).nullish(),
  vitalByPack: z.boolean(),
  imageUrl: text(500)
    .refine((v) => !v || /^https:\/\//i.test(v), "Foto: link https")
    .nullish(),
  notes: text(300).nullish(),
  wanted: text(120).nullish(),
};
export const productInput = z.object({
  ...productFields,
  area: productFields.area.default("alimentos"),
  usualQty: productFields.usualQty.default(1),
  monthly: productFields.monthly.default(false),
  vitalByPack: productFields.vitalByPack.default(false),
  /** Al crearlo, sumarlo a la lista de este mes. */
  addToMonth: z.boolean().optional(),
});
/** Para editar: solo lo que se manda (sin valores por defecto que pisen lo guardado). */
export const productPatch = z.object(productFields).partial();

const itemFields = {
  productId: z.string().uuid().nullish(),
  name: text(120).min(1),
  qty,
  estimateCents: cents.nullish(),
  status: z.enum(["pendiente", "carrito", "comprado", "idea", "elegido"]),
  room: z.enum(ROOMS).nullish(),
  priority: z.enum(PRIORITIES).nullish(),
  link: text(500)
    .refine((v) => !v || /^https?:\/\//i.test(v), "Link http(s)")
    .nullish(),
  notes: text(300).nullish(),
};
export const itemInput = z.object({ ...itemFields, qty: qty.default(1), status: itemFields.status.optional() });
export const itemPatch = z.object(itemFields).partial();

export const shopPlanInput = z.object({
  mode: z.enum(PICK_MODES),
  strategy: z.enum(STRATEGIES),
  store: z.enum(STORES).nullable(),
  areaStores: z.partialRecord(z.enum(AREAS), z.enum(STORES)),
});

export const listPatch = z.object({
  budgetCents: cents.nullable().optional(),
  goalId: z.string().uuid().nullable().optional(),
  shopPlan: shopPlanInput.optional(),
});

export const checkoutInput = z.object({
  itemIds: z.array(z.string().uuid()).min(1).max(300),
  totalCents: cents.refine((n) => n > 0, "Poné cuánto pagaste."),
  accountId: z.string().uuid(),
  date: isoDate,
  store: text(60).nullish(),
  category: text(60).nullish(),
  paymentMethod: z.enum(["contado", "debito", "tarjeta", "transferencia"]).default("debito"),
});

export const buyInput = z.object({
  paidCents: cents.refine((n) => n > 0, "Poné cuánto pagaste."),
  accountId: z.string().uuid(),
  date: isoDate,
  store: text(60).nullish(),
  fromGoal: z.boolean().default(false),
  paymentMethod: z.enum(["contado", "debito", "tarjeta", "cuotas", "transferencia"]).default("debito"),
  installmentsCount: z.number().int().min(1).max(60).optional(),
  addToOwned: z.boolean().default(true),
});

export const ownedInput = z.object({
  name: text(120).min(1),
  room: z.enum(ROOMS).nullish(),
  acquiredOn: isoDate.nullish(),
  notes: text(300).nullish(),
});
