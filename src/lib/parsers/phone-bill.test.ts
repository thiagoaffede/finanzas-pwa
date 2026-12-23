import { describe, expect, it } from "vitest";
import { parsePhoneBill } from "./phone-bill";

// Datos inventados con la forma del texto que sale del PDF.
const TEXT = `TOTAL A PAGAR:
$ 50.144,53
Fecha de Vencimiento: 05/01/2027
Factura N°: 01234-00000001
Fecha de Emisión : 14/12/2026
MÓVIL - LINEA (291)4000001 $ 30.000,00
MÓVIL - LINEA (291)4000002 $ 14.000,00
TELECOM ARGENTINA S.A.
LÍNEA MOVIL (291)4000001 $ 36.000,00
LÍNEA MOVIL (291)4000002 $ 14.000,00`;

describe("factura de Personal por línea", () => {
  it("toma solo la línea pedida", () => {
    expect(parsePhoneBill(TEXT, "(291) 400-0002")).toEqual({
      lineCents: 14_000_00,
      totalCents: 50_144_53,
      dueDate: "2027-01-05",
      issueDate: "2026-12-14",
      invoiceNumber: "01234-00000001",
    });
  });
  it("incluye los adicionales de la línea (hoja de detalle)", () => {
    expect(parsePhoneBill(TEXT, "2914000001")?.lineCents).toBe(36_000_00);
  });
  it("ignora otra línea u otro PDF", () => {
    expect(parsePhoneBill(TEXT, "2914999999")).toBeNull();
    expect(parsePhoneBill("Recibo de viaje $ 8.000,00", "2914000002")).toBeNull();
  });
});
