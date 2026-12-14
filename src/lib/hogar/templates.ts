import type { Priority, Room } from "./types";

/** Lista de la mudanza que armamos en diciembre de 2026 (montos que definiste). Se puede editar todo después. */
export const MOVING_TEMPLATE: { name: string; room: Room; priority: Priority; estimateCents: number | null; notes?: string }[] = [
  { name: "Sommier 140x190", room: "dormitorio", priority: "antes", estimateCents: 700_000_00, notes: "Mirando el Viggo Zafiro" },
  { name: "Ropa de cama y almohadas", room: "dormitorio", priority: "antes", estimateCents: 100_000_00 },
  { name: "Lavarropas automático usado", room: "lavadero", priority: "antes", estimateCents: 200_000_00, notes: "Marketplace" },
  { name: "Carrito de bazar (cocina, baño, cortina, cestos, alfombra)", room: "cocina", priority: "antes", estimateCents: 246_000_00, notes: "Con 30% off pagando por transferencia" },
  { name: "Platos", room: "cocina", priority: "antes", estimateCents: null, notes: "No estaban en el carrito" },
  { name: "Ollas y sartén", room: "cocina", priority: "antes", estimateCents: null, notes: "No estaban en el carrito" },
  { name: "Higiene personal", room: "baño", priority: "antes", estimateCents: 110_000_00 },
  { name: "Limpieza del hogar", room: "otros", priority: "antes", estimateCents: 60_000_00 },
  { name: "Tele", room: "living", priority: "despues", estimateCents: 300_000_00, notes: "En 3 cuotas de $100.000" },
];

export const OWNED_TEMPLATE: { name: string; room: Room }[] = [
  { name: "Heladera", room: "cocina" },
  { name: "Cafetera", room: "cocina" },
  { name: "Ropa", room: "dormitorio" },
];

/**
 * Lista prearmada: lo básico de un mes para alguien que vive solo (y come al mediodía en el trabajo).
 * Son nombres genéricos: cada renglón se vincula después al producto que elijas, con sus precios.
 */
export interface PresetItem {
  name: string;
  qty: number;
  area: "alimentos" | "bebidas" | "limpieza" | "higiene";
}

export const BASICS_SOLO: PresetItem[] = [
  { name: "Yerba 1 kg", qty: 1, area: "alimentos" },
  { name: "Café", qty: 1, area: "alimentos" },
  { name: "Azúcar 1 kg", qty: 1, area: "alimentos" },
  { name: "Leche 1 L", qty: 4, area: "alimentos" },
  { name: "Pan lactal", qty: 2, area: "alimentos" },
  { name: "Galletitas", qty: 3, area: "alimentos" },
  { name: "Manteca", qty: 1, area: "alimentos" },
  { name: "Mermelada", qty: 1, area: "alimentos" },
  { name: "Huevos x12", qty: 1, area: "alimentos" },
  { name: "Queso cremoso", qty: 1, area: "alimentos" },
  { name: "Fideos 500 g", qty: 4, area: "alimentos" },
  { name: "Arroz 1 kg", qty: 1, area: "alimentos" },
  { name: "Puré de tomate", qty: 3, area: "alimentos" },
  { name: "Aceite de girasol 1,5 L", qty: 1, area: "alimentos" },
  { name: "Atún en lata", qty: 3, area: "alimentos" },
  { name: "Lentejas en lata", qty: 2, area: "alimentos" },
  { name: "Sal fina", qty: 1, area: "alimentos" },
  { name: "Caldo en cubos", qty: 1, area: "alimentos" },
  { name: "Mayonesa", qty: 1, area: "alimentos" },
  { name: "Agua mineral 2 L", qty: 6, area: "bebidas" },
  { name: "Detergente", qty: 1, area: "limpieza" },
  { name: "Lavandina", qty: 1, area: "limpieza" },
  { name: "Limpiador de pisos", qty: 1, area: "limpieza" },
  { name: "Jabón para la ropa", qty: 1, area: "limpieza" },
  { name: "Suavizante", qty: 1, area: "limpieza" },
  { name: "Esponja", qty: 2, area: "limpieza" },
  { name: "Bolsas de residuos", qty: 1, area: "limpieza" },
  { name: "Rollo de cocina", qty: 1, area: "limpieza" },
  { name: "Papel higiénico x4", qty: 2, area: "higiene" },
  { name: "Shampoo", qty: 1, area: "higiene" },
  { name: "Acondicionador", qty: 1, area: "higiene" },
  { name: "Jabón de tocador", qty: 3, area: "higiene" },
  { name: "Desodorante", qty: 1, area: "higiene" },
  { name: "Pasta dental", qty: 1, area: "higiene" },
];

export const PRESETS = [
  { id: "todo", label: "Todo lo básico", hint: "Almacén, limpieza e higiene para un mes.", areas: ["alimentos", "bebidas", "limpieza", "higiene"] },
  { id: "almacen", label: "Almacén", hint: "Desayuno, cena y algo de heladera.", areas: ["alimentos", "bebidas"] },
  { id: "limpieza", label: "Limpieza e higiene", hint: "Casa, ropa y baño.", areas: ["limpieza", "higiene"] },
] as const;
