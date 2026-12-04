/** Cuentas en pesos con plata que se puede usar hoy: no son tarjetas ni plazos fijos (están inmovilizados hasta que vencen). */
export function isSpendableAccount(a: { kind: string; currency?: "ARS" | "USD" }) {
  return a.kind !== "tarjeta" && a.kind !== "plazo_fijo" && (a.currency ?? "ARS") === "ARS";
}
