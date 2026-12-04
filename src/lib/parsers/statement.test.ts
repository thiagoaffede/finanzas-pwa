import { describe, expect, it } from "vitest";
import { parseStatement, statementDate } from "./statement";

describe("importar resumen o extracto", () => {
  it("fechas de resúmenes", () => {
    expect(statementDate("05/11/26")).toBe("2026-11-05");
    expect(statementDate("05-Nov-26")).toBe("2026-11-05");
    expect(statementDate("5 nov 2026")).toBe("2026-11-05");
    expect(statementDate("2026-11-05 10:22")).toBe("2026-11-05");
  });

  it("CSV de extracto con ; y signo: negativos son gastos", () => {
    const csv = ["Banco X - Cuenta 123", "Fecha;Concepto;Importe;Saldo", "03/11/2026;Compra Coto;-12.345,67;100.000,00", "04/11/2026;Transferencia recibida;50.000,00;150.000,00", "05/11/2026;Saldo;0;0"].join("\n");
    const rows = parseStatement(csv, { year: 2026, kind: "csv" });
    expect(rows).toEqual([
      { date: "2026-11-03", description: "Compra Coto", amountCents: 1_234_567, isIncome: false, installment: null },
      { date: "2026-11-04", description: "Transferencia recibida", amountCents: 5_000_000, isIncome: true, installment: null },
    ]);
  });

  it("CSV tipo Mercado Pago (coma y punto decimal)", () => {
    const csv = ['RELEASE_DATE,TRANSACTION_TYPE,REFERENCE_ID,TRANSACTION_NET_AMOUNT,PARTIAL_BALANCE', '2026-11-02,"Pago Spotify",111,-4299.00,1000.00', "2026-11-03,Ingreso de dinero,222,20000.00,21000.00"].join("\n");
    const rows = parseStatement(csv, { year: 2026, kind: "csv" });
    expect(rows.map((r) => [r.description, r.amountCents, r.isIncome])).toEqual([
      ["Pago Spotify", 429_900, false],
      ["Ingreso de dinero", 2_000_000, true],
    ]);
  });

  it("CSV con columnas débito y crédito", () => {
    const csv = ["fecha,descripcion,debito,credito", "01/12/2026,Nafta YPF,30.000,00,", "02/12/2026,Sueldo,,900.000,00"].join("\n").replace(/30\.000,00/, '"30.000,00"').replace(/900\.000,00/, '"900.000,00"');
    const rows = parseStatement(csv, { year: 2026, kind: "csv" });
    expect(rows.map((r) => [r.description, r.amountCents, r.isIncome])).toEqual([
      ["Nafta YPF", 3_000_000, false],
      ["Sueldo", 90_000_000, true],
    ]);
  });

  it("texto de resumen de tarjeta: gastos positivos, cuotas marcadas, totales afuera", () => {
    const text = [
      "SALDO ANTERIOR 150.000,00",
      "05/11 * MERPAGO*COTO 123456789 12.345,67",
      "07/11 NETFLIX.COM 8.999,00",
      "10/11 FRAVEGA C.03/06 25.000,00",
      "15/11 SU PAGO EN PESOS -150.000,00",
      "TOTAL CONSUMOS DEL MES 46.344,67",
    ].join("\n");
    const rows = parseStatement(text, { year: 2026, kind: "text" });
    expect(rows.map((r) => [r.date, r.description, r.amountCents, r.isIncome, r.installment?.number ?? null])).toEqual([
      ["2026-11-05", "MERPAGO*COTO", 1_234_567, false, null],
      ["2026-11-07", "NETFLIX.COM", 899_900, false, null],
      ["2026-11-10", "FRAVEGA C.03/06", 2_500_000, false, 3],
    ]);
  });
});
