/**
 * Categoría automática para un gasto nuevo, según el detalle que escribís.
 * 1) Lo que ya cargaste: si "coto" siempre fue Comida, la próxima vez también.
 * 2) Si no hay historia, palabras conocidas (Netflix → Suscripciones, YPF → Traslados…).
 * Es una sugerencia: si elegís otra categoría a mano, se respeta.
 */

export type CategoryHints = Record<string, string>;

/** "  Súper COTO " → "super coto". */
export function normalizeDescription(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9ñ ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const firstWord = (norm: string) => norm.split(" ")[0] ?? "";

/**
 * De tus gastos anteriores: la categoría más usada para cada detalle, y para cada primera palabra
 * cuando siempre fue la misma (así "coto online" sale de "coto"). Lo más reciente desempata.
 */
export function buildCategoryHints(rows: { description: string | null; category: string | null }[]): CategoryHints {
  const counts = new Map<string, Map<string, number>>();
  const add = (key: string, cat: string) => {
    if (!key) return;
    const m = counts.get(key) ?? new Map<string, number>();
    m.set(cat, (m.get(cat) ?? 0) + 1);
    counts.set(key, m);
  };
  for (const r of rows) {
    if (!r.description || !r.category) continue;
    const norm = normalizeDescription(r.description);
    if (!norm || normalizeDescription(r.category) === norm) continue; // el detalle era la categoría misma
    add(`=${norm}`, r.category);
    const w = firstWord(norm);
    if (w.length >= 3) add(`^${w}`, r.category);
  }
  const hints: CategoryHints = {};
  for (const [key, m] of counts) {
    const sorted = [...m.entries()].sort((a, b) => b[1] - a[1]);
    // Por primera palabra solo si no es ambigua (al menos 80 % la misma categoría).
    const total = sorted.reduce((s, [, n]) => s + n, 0);
    if (key.startsWith("^") && sorted[0][1] / total < 0.8) continue;
    hints[key] = sorted[0][0];
  }
  return hints;
}

const KEYWORDS: [RegExp, string][] = [
  [/\b(coto|carrefour|dia|disco|jumbo|vea|changomas|cooperativa|super|supermercado|almacen|verduleria|carniceria|panaderia|kiosco|rappi|pedidosya|delivery)\b/, "Comida"],
  [/\b(ypf|shell|axion|puma|nafta|combustible|uber|cabify|didi|sube|colectivo|taxi|remis|peaje|estacionamiento|tren)\b/, "Traslados"],
  [/\b(farmacia|farmacity|medico|odontologo|dentista|obra social|prepaga|osde|swiss medical|analisis|remedios?)\b/, "Salud"],
  [/\b(netflix|spotify|disney|hbo|max|prime|youtube|icloud|google one|chatgpt|paramount|star)\b/, "Suscripciones"],
  [/\b(gimnasio|gym|club|futbol|padel|natacion|crossfit)\b/, "Deporte"],
  [/\b(bar|cerveza|birra|boliche|cine|teatro|recital|restaurante|resto|pizza|hamburguesa|salida|cumple)\b/, "Salidas"],
  [/\b(zapatillas|remera|pantalon|campera|ropa|buzo|jean)\b/, "Ropa"],
  [/\b(edes|camuzzi|absa|bvc|bvnet|personal|claro|movistar|internet|luz|gas|agua|telefono)\b/, "Servicios"],
  [/\b(fotocopias?|apunte|libro|uns|facultad|cuadernillo)\b/, "Facultad"],
  [/\b(curso|clase|udemy|colegio|cuota escolar)\b/, "Educación"],
  [/\b(regalo|regalos)\b/, "Regalos"],
  [/\b(easy|sodimac|ferreteria|limpieza|muebles?|alquiler|expensas)\b/, "Hogar"],
];

/** Categoría sugerida para un detalle, o null si no hay pista. */
export function guessCategory(hints: CategoryHints, description: string): string | null {
  const norm = normalizeDescription(description);
  if (norm.length < 3) return null;
  const exact = hints[`=${norm}`];
  if (exact) return exact;
  const byWord = hints[`^${firstWord(norm)}`];
  if (byWord) return byWord;
  for (const [re, cat] of KEYWORDS) if (re.test(norm)) return cat;
  return null;
}
