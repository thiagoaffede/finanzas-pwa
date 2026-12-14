import {
  ArrowRightLeft,
  Banknote,
  Bus,
  Dumbbell,
  GraduationCap,
  Gift,
  HandCoins,
  HeartPulse,
  House,
  type LucideIcon,
  Plug,
  Repeat,
  School,
  Shirt,
  ShoppingBasket,
  Tag,
  Wine,
} from "lucide-react";
import { LOAN_CATEGORY, isLoan } from "@/lib/labels";

/** Ícono y color de cada categoría, para los cuadraditos estilo iOS de las listas. */
const STYLE: Record<string, { icon: LucideIcon; tint: string }> = {
  Comida: { icon: ShoppingBasket, tint: "#eb6834" },
  Hogar: { icon: House, tint: "#2a78d6" },
  Traslados: { icon: Bus, tint: "#0e8fa8" },
  Salud: { icon: HeartPulse, tint: "#d6455a" },
  Deporte: { icon: Dumbbell, tint: "#1baf7a" },
  Salidas: { icon: Wine, tint: "#b0469c" },
  Ropa: { icon: Shirt, tint: "#6250d6" },
  Servicios: { icon: Plug, tint: "#d48f00" },
  Suscripciones: { icon: Repeat, tint: "#c0392b" },
  Educación: { icon: GraduationCap, tint: "#4a5fd6" },
  Facultad: { icon: School, tint: "#6250d6" },
  Regalos: { icon: Gift, tint: "#d6455a" },
  [LOAN_CATEGORY]: { icon: HandCoins, tint: "#64748b" },
};

export function categoryStyle(category: string, isIncome = false): { icon: LucideIcon; tint: string } {
  if (isIncome) return isLoan(category) ? STYLE[LOAN_CATEGORY] : { icon: Banknote, tint: "#0f7b3e" };
  return STYLE[category] ?? { icon: Tag, tint: "#8790a0" };
}

export const TRANSFER_STYLE = { icon: ArrowRightLeft, tint: "#64748b" };
