import { describe, expect, it } from "vitest";
import { parseMailBill } from "./mail-bill";

// Datos inventados con la forma del texto de una factura de BVNet.
const BVC = `13/12/26 $35180.01
23/12/26 $ 35180.01
BVNET S.A IVA RESPONSABLE INSCRIPTO
ABONO INTERNET FTTH 300MB`;

describe("factura de BVC por mail", () => {
  it("toma importe y los dos vencimientos", () => {
    expect(parseMailBill(BVC, "FB-0002-00000001.PDF", "2914000002")).toEqual({
      provider: "BVC",
      amountCents: 35_180_01,
      totalCents: null,
      dueDate: "2026-12-13",
      secondDueDate: "2026-12-23",
      issueDate: null,
      invoiceNumber: "BVC 0002-00000001",
    });
  });
  it("ignora otros PDF", () => {
    expect(parseMailBill("Recibo de viaje $ 8.000,00", "r.pdf", "2914000002")).toBeNull();
  });
});
