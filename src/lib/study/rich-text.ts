/**
 * Las notas del anotador se guardan como HTML (lo que arma el editor con formato).
 * Las notas viejas, en texto plano, se convierten al abrirlas.
 */

/** Si el texto ya es HTML del editor (empieza con una etiqueta). */
export function isHtml(body: string): boolean {
  return /^\s*<(p|h[1-6]|ul|ol|blockquote|pre|hr|div)[\s>/]/i.test(body);
}

const escape = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Texto plano → párrafos (una línea por párrafo; las vacías quedan como separación). */
export function plainToHtml(text: string): string {
  if (!text) return "";
  return text
    .split("\n")
    .map((l) => (l.trim() ? `<p>${escape(l)}</p>` : "<p></p>"))
    .join("");
}

/** Lo que va al editor: el HTML tal cual, o el texto plano convertido. */
export function toEditorHtml(body: string): string {
  return isHtml(body) ? body : plainToHtml(body);
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'", nbsp: " " };

/** HTML → texto (una línea por bloque), para buscar, el título y la vista previa. */
export function htmlToText(body: string): string {
  if (!isHtml(body)) return body;
  return body
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|h[1-6]|li|blockquote|pre|div)>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (_, e: string) => ENTITIES[e])
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
