import type { ISODate } from "@/types/finance";

/** Rubros del catálogo. El rubro decide la categoría del movimiento al cerrar una compra. */
export const AREAS = ["alimentos", "bebidas", "limpieza", "higiene", "bazar", "mascotas", "otros"] as const;
export type Area = (typeof AREAS)[number];
export const AREA_LABEL: Record<Area, string> = {
  alimentos: "Alimentos",
  bebidas: "Bebidas",
  limpieza: "Limpieza",
  higiene: "Higiene",
  bazar: "Bazar",
  mascotas: "Mascotas",
  otros: "Otros",
};
/** Categoría de gasto de cada rubro. */
export const AREA_CATEGORY: Record<Area, string> = {
  alimentos: "Comida",
  bebidas: "Comida",
  limpieza: "Hogar",
  higiene: "Hogar",
  bazar: "Hogar",
  mascotas: "Hogar",
  otros: "Hogar",
};

/** Ambientes de la lista de la mudanza. */
export const ROOMS = ["cocina", "dormitorio", "baño", "living", "lavadero", "otros"] as const;
export type Room = (typeof ROOMS)[number];
export const ROOM_LABEL: Record<Room, string> = {
  cocina: "Cocina",
  dormitorio: "Dormitorio",
  baño: "Baño",
  living: "Living",
  lavadero: "Lavadero",
  otros: "Otros",
};

/** Súper de los que se leen precios. */
export const STORES = ["coope", "mas", "carrefour"] as const;
export type Store = (typeof STORES)[number];
export const STORE_LABEL: Record<Store, string> = { coope: "La Coope", mas: "ChangoMás", carrefour: "Carrefour" };
/** Súper cuyos precios salen de la base oficial SEPA (catálogo de la sucursal de Bahía, un día de atraso). */
export const SEPA_STORES = ["mas", "carrefour"] as const satisfies readonly Store[];
export type SepaStore = (typeof SEPA_STORES)[number];
/** De dónde sale cada precio, para mostrarlo. */
export const STORE_SOURCE: Record<Store, string> = {
  coope: "La Coope en Casa (al día)",
  mas: "ChangoMás Sarmiento 4114, Bahía Blanca (base oficial SEPA, un día de atraso)",
  carrefour: "Carrefour Market Brown 51, Bahía Blanca (base oficial SEPA, un día de atraso)",
};

export const MONTH_STATUSES = ["pendiente", "carrito", "comprado"] as const;
export const MOVE_STATUSES = ["idea", "elegido", "comprado"] as const;
export const PRIORITIES = ["antes", "despues"] as const;
export type Priority = (typeof PRIORITIES)[number];
export const PRIORITY_LABEL: Record<Priority, string> = { antes: "Antes de mudarme", despues: "Después" };

export interface StorePrice {
  store: Store;
  date: ISODate;
  /** Precio normal por unidad. */
  priceCents: number;
  /** Precio con promo por unidad, si hay. */
  promoCents: number | null;
  promoLabel: string | null;
}

export interface HomeProduct {
  id: string;
  name: string;
  area: Area;
  usualQty: number;
  monthly: boolean;
  ean: string | null;
  coopeCode: string | null;
  imageUrl: string | null;
  lastPaidCents: number | null;
  notes: string | null;
  /** Lo que pediste en la lista cuando se eligió ("Yerba 1 kg"). */
  wanted: string | null;
  /** Último precio conocido en cada súper. */
  prices: Partial<Record<Store, StorePrice>>;
}

export interface HomeListItem {
  id: string;
  listId: string;
  productId: string | null;
  name: string;
  qty: number;
  estimateCents: number | null;
  status: string;
  room: Room | null;
  priority: Priority | null;
  link: string | null;
  notes: string | null;
  paidCents: number | null;
  store: string | null;
  purchasedOn: ISODate | null;
  transactionId: string | null;
  position: number;
}

export interface HomeList {
  id: string;
  kind: "mes" | "mudanza";
  month: string | null;
  name: string;
  budgetCents: number | null;
  goalId: string | null;
  /** Lista del mes: cómo armar el changuito (ver shop-plan.ts). Sin tipo acá para no importar en círculo. */
  shopPlan?: unknown;
  items: HomeListItem[];
}

export interface HomeOwned {
  id: string;
  name: string;
  room: Room | null;
  acquiredOn: ISODate | null;
  itemId: string | null;
  notes: string | null;
}
