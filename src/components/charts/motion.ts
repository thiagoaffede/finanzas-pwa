/**
 * Entrada de los gráficos: primero suben las barras y enseguida se trazan las líneas.
 * Recharts ya la saltea con "Reducir movimiento".
 */
export const BAR_MOTION = { animationDuration: 500, animationEasing: "ease-out" } as const;
export const LINE_MOTION = { animationBegin: 200, animationDuration: 700, animationEasing: "ease-out" } as const;
