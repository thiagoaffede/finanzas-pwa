import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { describe, expect, it } from "vitest";
import * as schema from "@/lib/db/schema";
import type { Db } from "@/lib/data/db-type";
import { createBill, listBills } from "@/lib/data/repository";
import { confirmMailBill, pendingMailBills, receiveBillPdf, setupBillMail, tokenMatches } from "./bill-mail";

async function freshDb(): Promise<Db> {
  const client = new PGlite();
  const dir = path.resolve(import.meta.dirname, "../../drizzle");
  for (const file of readdirSync(dir).filter((f) => f.endsWith(".sql")).sort()) {
    for (const stmt of readFileSync(path.join(dir, file), "utf8").split("--> statement-breakpoint")) {
      if (stmt.trim()) await client.exec(stmt);
    }
  }
  return drizzle(client, { schema }) as unknown as Db;
}

const pdf = (n: number, month: string) => ({
  name: "f.pdf",
  data: new Uint8Array([1]),
  text: `TELECOM Fecha de Vencimiento: 05/${month}/2027 Factura N°: 01234-0000000${n} LÍNEA MOVIL (291)4000002 $ 14.000,00`,
});

describe("facturas por mail", () => {
  it("queda por revisar, no se repite y al confirmar actualiza lo ya cargado", async () => {
    const db = await freshDb();
    const config = await setupBillMail(db, "291 400-0002");
    expect(tokenMatches(config, `Bearer ${config.token}`)).toBe(true);
    expect(tokenMatches(config, "Bearer otra")).toBe(false);

    expect((await receiveBillPdf(db, config, pdf(1, "01"))).status).toBe("new");
    expect((await receiveBillPdf(db, config, pdf(1, "01"))).status).toBe("duplicate");
    expect(await listBills(db, { from: "2027-01-01" })).toHaveLength(0);

    await createBill(db, { provider: "OTRO", providerLabel: "Personal", billingPeriod: "2027-01", dueDate: "2027-01-10", amountCents: 1_000_00, status: "pending" });
    const [p] = await pendingMailBills(db);
    expect(p.existing).toEqual({ amountCents: 1_000_00, paid: false });
    await confirmMailBill(db, p.id);
    const bills = await listBills(db, { from: "2027-01-01" });
    expect(bills).toHaveLength(1);
    expect(bills[0]).toMatchObject({ amountCents: 14_000_00, dueDate: "2027-01-05" });
    expect(await pendingMailBills(db)).toHaveLength(0);

    await receiveBillPdf(db, config, pdf(2, "02"));
    await confirmMailBill(db, (await pendingMailBills(db))[0].id);
    expect(await listBills(db, { from: "2027-02-01" })).toMatchObject([{ provider: "PERSONAL", amountCents: 14_000_00 }]);
  }, 30_000);
});
