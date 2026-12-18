import { Compass, House, GraduationCap, BarChart3, DatabaseBackup, LayoutDashboard, ListOrdered, Briefcase, Target, Calculator, Settings, PiggyBank, MoreHorizontal, type LucideIcon } from "lucide-react";

export interface NavItem {
  href: string;
  label: string;
  short: string;
  icon: LucideIcon;
  /** Aparece en la barra de abajo del celu (el resto, en "Más"). */
  bottom?: boolean;
  /** Descripción para la página "Más". */
  hint?: string;
  /** Color del cuadradito del ícono en las listas estilo Ajustes. */
  tint?: string;
}

export const NAV_ITEMS: NavItem[] = [
  { href: "/", label: "Tablero", short: "Inicio", icon: LayoutDashboard, bottom: true },
  { href: "/movimientos", label: "Movimientos y servicios", short: "Movim.", icon: ListOrdered, bottom: true },
  { href: "/presupuesto", label: "Presupuesto y vencimientos", short: "Presup.", icon: PiggyBank, bottom: true },
  { href: "/planificacion", label: "Objetivos y planificación", short: "Planes", icon: Target, bottom: true },
  { href: "/plan", label: "Mi plan", short: "Plan", icon: Compass, hint: "Cuánto ahorrar, presupuesto sugerido y cómo venís", tint: "#2a78d6" },
  { href: "/estudio", label: "Estudio", short: "Estudio", icon: GraduationCap, bottom: true, hint: "Tus ATI: temas, ritmo, fechas, tareas, anotador y pomodoro", tint: "var(--color-area-facu)" },
  { href: "/hogar", label: "Hogar", short: "Hogar", icon: House, hint: "Súper del mes, mudanza y precios de la Coope, ChangoMás y Carrefour", tint: "var(--color-area-casa)" },
  { href: "/reporte", label: "Reporte mensual", short: "Reporte", icon: BarChart3, hint: "Ingresos, gastos e inflación: cuánto te rinde la plata", tint: "#eb6834" },
  { href: "/sueldo-alquiler", label: "Sueldo y alquiler", short: "Sueldo", icon: Briefcase, hint: "Recibos, historial de sueldos y ajuste del alquiler", tint: "var(--color-area-plata)" },
  { href: "/calculadoras", label: "Calculadoras", short: "Calcular", icon: Calculator, hint: "Cuotas vs. contado, plazo fijo y más", tint: "#d48f00" },
  { href: "/backup", label: "Backup y exportar", short: "Backup", icon: DatabaseBackup, hint: "Bajar una copia, restaurarla o exportar a Excel", tint: "#64748b" },
];

/** Solo en la barra lateral (en el celu se llega desde el ícono del encabezado o desde "Más"). */
export const SETTINGS_ITEM: NavItem = { href: "/configuracion", label: "Configuración", short: "Ajustes", icon: Settings, hint: "Sueldo, avisos, escalas e índices", tint: "#8790a0" };

export const MORE_ITEM: NavItem = { href: "/mas", label: "Más", short: "Más", icon: MoreHorizontal };
