import { describe, expect, it } from "vitest";
import { strToU8, zipSync } from "fflate";
import { extractSepaStores, MAS_BAHIA, CARREFOUR_BAHIA } from "./sepa";

const HEADER =
  "id_comercio|id_bandera|id_sucursal|id_producto|productos_ean|productos_descripcion|productos_cantidad_presentacion|productos_unidad_medida_presentacion|productos_marca|productos_precio_lista|productos_precio_referencia|productos_cantidad_referencia|productos_unidad_medida_referencia|productos_precio_unitario_promo1|productos_leyenda_promo1|productos_precio_unitario_promo2|productos_leyenda_promo2";

const chain = (lines: string[]) => zipSync({ "productos.csv": strToU8([HEADER, ...lines].join("\n") + "\n") });

const stream = (bytes: Uint8Array) =>
  new ReadableStream<Uint8Array>({
    start(c) {
      for (let i = 0; i < bytes.length; i += 1000) c.enqueue(bytes.slice(i, i + 1000));
      c.close();
    },
  });

describe("extractSepaStores", () => {
  it("lee ChangoMás y Carrefour de Bahía en una sola pasada, vengan en el orden que vengan", async () => {
    const day = zipSync(
      {
        "2026-12-17/sepa_1_comercio-sepa-11_2026-12-17.zip": chain([
          "11|5|3602|7792900000428|1|DOS ANCLAS SAL FINA 500G|0.5|KG|DOS ANCLAS|1639.00|1639.00|0.5|EA||||",
          "11|2|1007|0000000065252|1|HUEVOS|6|EA|SIN MARCA|1099.00|1099.00|6|EA||||",
        ]),
        "2026-12-17/sepa_1_comercio-sepa-15_2026-12-17.zip": chain(["15|1|1|7790000000001|1|OTRO|1|UN|X|10.00|10.00|1|UN||||"]),
        "2026-12-17/sepa_2_comercio-sepa-10_2026-12-17.zip": chain([
          "10|2|114|7794000006072|1|HELLMANNS MAYONESA 475G|0.475|KG|HELLMANNS|3209.00|3209.00|0.475|EA|2999.00|2x1||",
        ]),
      },
      { level: 0 },
    );
    const { date, rows } = await extractSepaStores(stream(day), [CARREFOUR_BAHIA, MAS_BAHIA]);
    expect(date).toBe("2026-12-17");
    expect(rows[0].map((r) => r.ean)).toEqual(["7794000006072"]);
    expect(rows[0][0].promoCents).toBe(299900);
    expect(rows[1].map((r) => [r.ean, r.priceCents])).toEqual([["7792900000428", 163900]]);
  });
});
