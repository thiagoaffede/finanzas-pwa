import { Unzip, UnzipInflate } from "fflate";
import type { ISODate } from "@/types/finance";

/**
 * Precios de la base oficial SEPA (Precios Claros), que los súper grandes informan por ley cada día, por sucursal.
 * El archivo del día (~335 MB) trae un zip por cadena; se baja en streaming y se queda solo con la sucursal pedida,
 * sin guardar nada más en memoria. El servidor no deja bajar solo una parte.
 */

export const SEPA_PACKAGE = "https://datos.produccion.gob.ar/api/3/action/package_show?id=sepa-precios";

/** Carrefour Market "Bahia Blanca I", Brown 51: la única sucursal de Carrefour en Bahía que figura en SEPA. */
export const CARREFOUR_BAHIA = { comercio: "10", sucursal: "114", label: "Carrefour Market Brown 51 (Bahía Blanca)" } as const;

export interface SepaRow {
  ean: string;
  name: string;
  brand: string | null;
  priceCents: number;
  promoCents: number | null;
  promoLabel: string | null;
}

const toCents = (v: string | undefined): number | null => {
  const n = Number((v ?? "").trim().replace(",", "."));
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) : null;
};

/** El archivo más nuevo del paquete (uno por día de la semana). */
export function latestResource(pkg: unknown): { url: string; modified: string } | null {
  const res = (pkg as { result?: { resources?: { url?: string; last_modified?: string | null; created?: string }[] } })?.result?.resources ?? [];
  const zips = res
    .filter((r) => r.url && /sepa_[a-z]+\.zip$/i.test(r.url))
    .map((r) => ({ url: r.url!, modified: r.last_modified ?? r.created ?? "" }))
    .sort((a, b) => b.modified.localeCompare(a.modified));
  return zips[0] ?? null;
}

/** Arma las filas de productos.csv de una sucursal. Pública para testear con texto. */
export function makeProductParser(sucursal: string, onRow: (r: SepaRow) => void) {
  let header: string[] | null = null;
  let idx: Record<string, number> = {};
  const tag = `|${sucursal}|`;
  return (line: string) => {
    // Casi todas las filas son de otras sucursales: se descartan sin partirlas.
    if (header && !line.includes(tag)) return;
    const clean = line.replace(/^﻿/, "").replace(/\r$/, "");
    if (!clean) return;
    const cols = clean.split("|");
    if (!header) {
      header = cols.map((c) => c.trim());
      idx = Object.fromEntries(header.map((h, i) => [h, i]));
      return;
    }
    if (cols.length < 10 || cols[idx.id_sucursal]?.trim() !== sucursal) return;
    // id_producto es el código de barras cuando productos_ean = 1.
    if (cols[idx.productos_ean]?.trim() !== "1") return;
    const ean = cols[idx.id_producto]?.trim();
    const price = toCents(cols[idx.productos_precio_lista]);
    if (!ean || !/^\d{8,14}$/.test(ean) || price == null) return;
    const promo = toCents(cols[idx.productos_precio_unitario_promo1]);
    onRow({
      ean,
      name: (cols[idx.productos_descripcion] ?? "").trim(),
      brand: (cols[idx.productos_marca] ?? "").trim() || null,
      priceCents: price,
      promoCents: promo != null && promo < price ? promo : null,
      promoLabel: promo != null && promo < price ? (cols[idx.productos_leyenda_promo1] ?? "").trim() || "promo" : null,
    });
  };
}

/** Corta texto en líneas aunque lleguen partidas entre pedazos. */
function lineSplitter(onLine: (l: string) => void) {
  const dec = new TextDecoder("utf-8");
  let rest = "";
  return (chunk: Uint8Array, final: boolean) => {
    rest += dec.decode(chunk, { stream: !final });
    const lines = rest.split("\n");
    rest = final ? "" : lines.pop()!;
    for (const l of lines) onLine(l);
  };
}

/**
 * Lee el zip del día en streaming: entra al zip de la cadena (`comercio-sepa-<id>_`) y de ahí a productos.csv,
 * y devuelve solo las filas de la sucursal. También devuelve la fecha de los datos (carpeta YYYY-MM-DD del zip).
 * Corta la descarga apenas termina productos.csv de la cadena, así no baja el resto del archivo.
 */
export async function extractSepaStore(body: ReadableStream<Uint8Array>, opts: { comercio: string; sucursal: string }): Promise<{ date: ISODate | null; rows: SepaRow[] }> {
  const rows: SepaRow[] = [];
  let date: ISODate | null = null;
  let found = false;
  let complete = false;
  let error: unknown = null;
  const chainRe = new RegExp(`comercio-sepa-${opts.comercio}_`);

  const outer = new Unzip();
  outer.onfile = (f) => {
    const m = /^(\d{4}-\d{2}-\d{2})\//.exec(f.name);
    if (m) date = m[1];
    if (!chainRe.test(f.name) || !f.name.endsWith(".zip")) return;
    found = true;
    const inner = new Unzip();
    inner.register(UnzipInflate);
    inner.onfile = (g) => {
      if (!/productos\.csv$/i.test(g.name)) return;
      const split = lineSplitter(makeProductParser(opts.sucursal, (r) => rows.push(r)));
      g.ondata = (err, chunk, final) => {
        if (err) error = err;
        else {
          split(chunk, final);
          if (final) complete = true;
        }
      };
      g.start();
    };
    f.ondata = (err, chunk, final) => {
      if (err) error = err;
      else inner.push(chunk, final);
    };
    f.start();
  };

  const reader = body.getReader();
  for (;;) {
    const { value, done } = await reader.read();
    if (done) {
      outer.push(new Uint8Array(0), true);
      break;
    }
    outer.push(value);
    if (error) break;
    if (complete) {
      await reader.cancel().catch(() => {});
      break;
    }
  }
  if (error) throw error instanceof Error ? error : new Error(String(error));
  if (!found) throw new Error(`El archivo de SEPA no trae la cadena ${opts.comercio}.`);
  return { date, rows };
}
