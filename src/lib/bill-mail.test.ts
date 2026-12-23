import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { describe, expect, it } from "vitest";
import * as schema from "@/lib/db/schema";
import type { Db } from "@/lib/data/db-type";
import { createBill, listBills } from "@/lib/data/repository";
import { confirmMailBill, pendingMailBills, receiveBillPdf, setupBillMail, gmailScript, gmailTestScript, tokenMatches } from "./bill-mail";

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
    expect(p.existing).toEqual({ label: "Personal", amountCents: 1_000_00, paid: false });
    await confirmMailBill(db, p.id);
    const bills = await listBills(db, { from: "2027-01-01" });
    expect(bills).toHaveLength(1);
    expect(bills[0]).toMatchObject({ amountCents: 14_000_00, dueDate: "2027-01-05" });
    expect(await pendingMailBills(db)).toHaveLength(0);

    await receiveBillPdf(db, config, pdf(2, "02"));
    await confirmMailBill(db, (await pendingMailBills(db))[0].id);
    expect(await listBills(db, { from: "2027-02-01" })).toMatchObject([{ provider: "PERSONAL", amountCents: 14_000_00 }]);
  }, 30_000);

  it("usa el fijo «Linea Movil» y no toca un préstamo personal", async () => {
    const db = await freshDb();
    const config = await setupBillMail(db, "2914000002");
    const base = { provider: "OTRO" as const, billingPeriod: "2027-01", dueDate: "2027-01-03", status: "pending" as const };
    await createBill(db, { ...base, providerLabel: "Préstamo personal", amountCents: 55_000_00, recurring: true });
    await createBill(db, { ...base, providerLabel: "Linea Movil", amountCents: 14_000_00, recurring: true });
    await receiveBillPdf(db, config, pdf(1, "01"));
    await confirmMailBill(db, (await pendingMailBills(db))[0].id);
    const bills = await listBills(db, { from: "2027-01-01" });
    expect(bills).toHaveLength(2);
    expect(bills.find((b) => b.providerLabel === "Linea Movil")).toMatchObject({ dueDate: "2027-01-05", recurring: true });
    expect(bills.find((b) => b.providerLabel === "Préstamo personal")?.amountCents).toBe(55_000_00);
  }, 30_000);

  it("BVC: queda con su segundo vencimiento y reemplaza el fijo de ese mes", async () => {
    const db = await freshDb();
    const config = await setupBillMail(db, "2914000002");
    await createBill(db, { provider: "OTRO", providerLabel: "Internet", billingPeriod: "2026-12", dueDate: "2026-12-10", amountCents: 30_000_00, status: "pending", recurring: true });
    const file = { name: "FB-0002-00000001.PDF", data: new Uint8Array([1]), text: "13/12/26 $35180.01\n23/12/26 $ 35180.01\nBVNET S.A" };
    expect((await receiveBillPdf(db, config, file)).status).toBe("new");
    await confirmMailBill(db, (await pendingMailBills(db))[0].id);
    expect(await listBills(db, { from: "2026-12-01" })).toMatchObject([{ amountCents: 35_180_01, secondDueDate: "2026-12-23", recurring: true }]);
  }, 30_000);
});

describe("script de Gmail", () => {
  const run = (responses: Record<string, { location?: string; body?: string }>, href: string) => {
    const opened: string[] = [];
    const sent: unknown[] = [];
    const logs: string[] = [];
    const UrlFetchApp = {
      fetch: (url: string, opts: { method?: string }) => {
        if (opts.method === "post") {
          sent.push(url);
          return { getResponseCode: () => 200, getContentText: () => '{"status":"new"}' };
        }
        opened.push(url);
        const r = responses[url] ?? {};
        const blob = {
          getBytes: () => [...Buffer.from(r.body ?? "")],
          getDataAsString: () => r.body ?? "",
          getContentType: () => "text/html",
          setName: () => blob,
        };
        return { getAllHeaders: () => (r.location ? { Location: r.location } : {}), getBlob: () => blob, getResponseCode: () => 200 };
      },
    };
    const body = `<a href="https://otro.example/x">Pagar factura</a><a href="${href}"><b>Ver\r\n factura</b></a>`;
    const GmailApp = { search: (q: string) => !q.startsWith("facturacion") ? [] : [{ getMessages: () => [{ getBody: () => body, getId: () => "m1" }] }] };
    const saved = new Map<string, string>();
    const PropertiesService = {
      getScriptProperties: () => ({ getProperty: (k: string) => saved.get(k), setProperty: (k: string, v: string) => saved.set(k, v) }),
    };
    // Dos vueltas: la segunda no tiene que volver a bajar ni mandar lo ya entregado.
    new Function("UrlFetchApp", "GmailApp", "console", "PropertiesService", `${gmailScript("https://app.test", "clave")}\nrevisarFacturas();revisarFacturas();`)(
      UrlFetchApp,
      GmailApp,
      { log: (m: string) => logs.push(m) },
      PropertiesService,
    );
    return { opened, sent, logs };
  };

  it("sigue el botón Ver factura hasta el PDF y lo manda", () => {
    const r = run(
      {
        "https://click.info.personal.com.ar/?a=1&b=2": { location: "https://tufactura.personal.com.ar/pdf" },
        "https://tufactura.personal.com.ar/pdf": { body: "%PDF-1.4" },
      },
      "https://click.info.personal.com.ar/?a=1&amp;b=2",
    );
    expect(r.sent).toEqual(["https://app.test/api/inbound/bill"]);
  });

  it("sigue el salto de la página Descargando", () => {
    const r = run(
      {
        "https://click.info.personal.com.ar/x": { location: "https://tufactura.personal.com.ar/facdigital-web/Consulta?q=1" },
        "https://tufactura.personal.com.ar/facdigital-web/Consulta?q=1": {
          body: `<script>location.replace("https://tufactura.personal.com.ar/facdigital-web/ConsultaPersonal?a=1&b=2%3d");</script>`,
        },
        "https://tufactura.personal.com.ar/facdigital-web/ConsultaPersonal?a=1&b=2%3d": { body: "%PDF-1.4" },
      },
      "https://click.info.personal.com.ar/x",
    );
    expect(r.sent).toHaveLength(1);
  });

  it("no abre links que no sean de Personal", () => {
    for (const href of ["https://personal.com.ar.malo.example/f", "https://malo.example/?u=personal.com.ar", "http://tufactura.personal.com.ar/f"]) {
      expect(run({}, href).opened).toEqual([]);
    }
    const r = run({ "https://click.info.personal.com.ar/x": { location: "https://malo.example/f.pdf" } }, "https://click.info.personal.com.ar/x");
    expect(r.opened.filter((u) => u.includes("malo"))).toEqual([]);
    expect(r.sent).toEqual([]);
  });

  it("manda el PDF adjunto de BVC", () => {
    const sent: unknown[] = [];
    const pdf = { getName: () => "FB-0002-00000001.PDF", getSize: () => 100 };
    const mensaje = { getId: () => "b1", getAttachments: () => [pdf] };
    const GmailApp = { search: (q: string) => (q.startsWith("bvnet") ? [{ getMessages: () => [mensaje] }] : []) };
    const UrlFetchApp = {
      fetch: (_url: string, opts: { payload: { file: unknown } }) => {
        sent.push(opts.payload.file);
        return { getResponseCode: () => 200, getContentText: () => '{"status":"new"}' };
      },
    };
    const PropertiesService = { getScriptProperties: () => ({ getProperty: () => null, setProperty: () => {} }) };
    new Function("UrlFetchApp", "GmailApp", "console", "PropertiesService", `${gmailScript("https://app.test", "clave")}\nrevisarFacturas();`)(
      UrlFetchApp,
      GmailApp,
      { log: () => {} },
      PropertiesService,
    );
    expect(sent).toEqual([pdf]);
  });

  it("la prueba no manda nada", () => {
    expect(gmailTestScript()).not.toContain("inbound");
  });
});
