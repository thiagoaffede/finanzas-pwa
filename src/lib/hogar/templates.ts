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
