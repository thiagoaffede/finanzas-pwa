import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import * as schema from "@/lib/db/schema";
import type { Db } from "./db-type";
import * as home from "./home";
import { addGoalContribution, createAccount, createGoal, listAccounts, listGoals, listTransactions } from "./repository";
import { createBackup, parseBackup, restoreBackup } from "@/lib/backup";
import { homeAlerts } from "@/lib/hogar/alerts";
import { makeProductParser, latestResource, type SepaRow } from "@/lib/hogar/sepa";

async function freshDb(): Promise<Db> {
  const client = new PGlite();
  const dir = path.resolve(import.meta.dirname, "../../../drizzle");
  for (const file of readdirSync(dir).filter((f) => f.endsWith(".sql")).sort()) {
    for (const stmt of readFileSync(path.join(dir, file), "utf8").split("--> statement-breakpoint")) {
      if (stmt.trim()) await client.exec(stmt);
    }
  }
  return drizzle(client, { schema }) as unknown as Db;
}

describe("hogar (PGlite)", () => {
  let db: Db;
  let accountId: string;
  beforeAll(async () => {
    db = await freshDb();
    const acc = await createAccount(db, { name: "Mercado Pago", kind: "billetera", balanceCents: 50_000_00 });
    accountId = acc.id;
  }, 30_000);

  it("la lista del mes se arma sola con los productos de todos los meses", async () => {
    await home.createProduct(db, { name: "Yerba Playadito 1 kg", area: "alimentos", usualQty: 2, monthly: true, ean: "7793704000928" });
    await home.createProduct(db, { name: "Lavandina", area: "limpieza", usualQty: 1, monthly: true });
    await home.createProduct(db, { name: "Pilas", area: "otros", monthly: false });
    const list = await home.getMonthList(db, "2027-01");
    expect(list.name).toBe("Súper de enero");
    expect(list.items.map((i) => [i.name, i.qty])).toEqual([
      ["Yerba Playadito 1 kg", 2],
      ["Lavandina", 1],
    ]);
    // Pedirla de nuevo no la duplica.
    expect((await home.getMonthList(db, "2027-01")).items).toHaveLength(2);
    await home.updateList(db, list.id, { budgetCents: 250_000_00 });
    // El mes siguiente arranca con el mismo presupuesto.
    expect((await home.getMonthList(db, "2027-02")).budgetCents).toBe(250_000_00);
  });

  it("eliminar lista saca lo no comprado y no la vuelve a armar", async () => {
    const list = await home.getMonthList(db, "2028-05");
    await home.updateItem(db, list.items[0].id, { status: "carrito" });
    expect(await home.clearOpenItems(db, list.id)).toBe(2);
    expect((await home.getMonthList(db, "2028-05")).items).toHaveLength(0);
    expect((await home.getMonthList(db, "2027-01")).items).toHaveLength(2);
  });

  it("guarda precios por súper y suma Carrefour del catálogo SEPA por código de barras", async () => {
    const [yerba] = (await home.listProducts(db)).filter((p) => p.ean);
    await home.savePrice(db, yerba.id, { store: "coope", date: "2027-01-05", priceCents: 529000, promoCents: null, promoLabel: null });
    await home.savePrice(db, yerba.id, { store: "coope", date: "2027-01-06", priceCents: 529000, promoCents: 459000, promoLabel: "hasta 10/01" });
    await home.savePrice(db, yerba.id, { store: "mas", date: "2027-01-06", priceCents: 412900, promoCents: null, promoLabel: null });
    const rows: SepaRow[] = [{ ean: "7793704000928", name: "YERBA PLAYADITO", brand: "PLAYADITO", priceCents: 520000, promoCents: null, promoLabel: null }];
    expect(await home.replaceStoreCatalog(db, "carrefour", "2027-01-05", rows)).toBe(1);
    const p = (await home.listProducts(db)).find((x) => x.id === yerba.id)!;
    expect(p.prices.coope).toMatchObject({ date: "2027-01-06", promoCents: 459000 });
    expect(p.prices.mas?.priceCents).toBe(412900);
    expect(p.prices.carrefour).toMatchObject({ date: "2027-01-05", priceCents: 520000 });
    expect((await home.searchStoreCatalog(db, "carrefour", "yerba playadito")).length).toBe(1);
    expect((await home.searchStoreCatalog(db, "carrefour", "7793704000928")).length).toBe(1);
  });

  it("la lista prearmada no repite lo que ya está y guarda la foto del producto", async () => {
    const list = await home.getMonthList(db, "2027-03");
    const before = list.items.length;
    expect(await home.addPresetItems(db, list.id, [{ name: "Detergente", qty: 1 }, { name: "detergente ", qty: 2 }, { name: "Shampoo", qty: 1 }])).toBe(2);
    expect(await home.addPresetItems(db, list.id, [{ name: "Shampoo", qty: 1 }])).toBe(0);
    const after = await home.getMonthList(db, "2027-03");
    expect(after.items).toHaveLength(before + 2);
    expect(after.items.find((i) => i.name === "Detergente")?.productId).toBeNull();
    const p = await home.createProduct(db, { name: "Detergente Magistral", imageUrl: "https://x.vtexassets.com/a.jpg" });
    expect((await home.listProducts(db)).find((x) => x.id === p.id)?.imageUrl).toBe("https://x.vtexassets.com/a.jpg");
    await home.deleteProduct(db, p.id);
  });

  it("cerrar compra crea un movimiento con el total y marca lo comprado", async () => {
    const list = await home.getMonthList(db, "2027-01");
    const r = await home.checkout(db, list.id, { itemIds: list.items.map((i) => i.id), totalCents: 12_000_00, accountId, date: "2027-01-06", store: "Vital" });
    expect(r.category).toBe("Comida");
    const txs = await listTransactions(db, { month: "2027-01" });
    expect(txs).toHaveLength(1);
    expect(txs[0]).toMatchObject({ amountCents: 12_000_00, category: "Comida", accountId, isIncome: false });
    expect(txs[0].description).toContain("Compra en Vital");
    const after = await home.getMonthList(db, "2027-01");
    expect(after.items.every((i) => i.status === "comprado" && i.transactionId === txs[0].id)).toBe(true);
    expect(after.items.reduce((a, i) => a + (i.paidCents ?? 0), 0)).toBe(12_000_00);
    expect((await listAccounts(db)).find((a) => a.id === accountId)?.balanceCents).toBe(38_000_00);
  });

  it("comprar algo de la mudanza saca la plata del objetivo, crea el gasto y lo pasa a Lo que tengo", async () => {
    const goal = await createGoal(db, { name: "Mudanza", targetCents: 2_800_000_00 });
    await addGoalContribution(db, goal.id, { date: "2027-01-02", amountCents: 900_000_00 });
    const moving = await home.getMovingList(db);
    expect(moving.goalId).toBe(goal.id);
    const item = await home.addItem(db, moving.id, { name: "Sommier 140x190", room: "dormitorio", priority: "antes", estimateCents: 700_000_00, status: "idea" });
    await home.buyMovingItem(db, item.id, { paidCents: 680_000_00, accountId, date: "2027-01-10", fromGoal: true, paymentMethod: "transferencia" });
    const g = (await listGoals(db)).find((x) => x.id === goal.id)!;
    expect(g.savedCents).toBe(220_000_00);
    // Sale del objetivo a la cuenta y se gasta: el saldo de la cuenta queda igual.
    expect((await listAccounts(db)).find((a) => a.id === accountId)?.balanceCents).toBe(38_000_00);
    const tx = (await listTransactions(db, { month: "2027-01" })).find((t) => t.description?.startsWith("Mudanza"));
    expect(tx).toMatchObject({ amountCents: 680_000_00, category: "Hogar" });
    const owned = await home.listOwned(db);
    expect(owned.map((o) => [o.name, o.room])).toContainEqual(["Sommier 140x190", "dormitorio"]);
    const data = await home.loadHome(db, "2027-01");
    expect(data.goal).toMatchObject({ id: goal.id, savedCents: 220_000_00 });
    expect(data.moving.items[0]).toMatchObject({ status: "comprado", paidCents: 680_000_00 });
  });

  it("el backup incluye Hogar y se restaura", async () => {
    const backup = await createBackup(db);
    expect(backup.tables.homeProducts).toHaveLength(3);
    expect(backup.tables.homeListItems.length).toBeGreaterThan(0);
    const parsed = parseBackup(JSON.parse(JSON.stringify(backup)));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    await restoreBackup(db, parsed.backup);
    expect((await home.listProducts(db)).length).toBe(3);
    expect((await home.listOwned(db)).length).toBe(1);
  });

  it("avisa en el tablero si la compra del mes se pasa o hay promos", async () => {
    const list = await home.getMonthList(db, "2027-02");
    const products = await home.listProducts(db);
    const yerba = products.find((p) => p.ean)!;
    await home.updateList(db, list.id, { budgetCents: 5_000_00 });
    const { list: l2, products: p2 } = await home.loadHomeAlertsData(db, "2027-02");
    const alerts = homeAlerts(l2, p2);
    expect(alerts.map((a) => a.id)).toEqual(["hogar-presupuesto", "hogar-promos"]);
    expect(alerts[1].text).toContain(`${yerba.name} (La Coope)`);
    expect((await home.loadHomeAlertsData(db, "2030-01")).list).toBeNull();
  });
});

describe("SEPA", () => {
  it("lee solo la sucursal pedida y los códigos de barras", () => {
    const rows: SepaRow[] = [];
    const parse = makeProductParser("114", (r) => rows.push(r));
    const H = "id_comercio|id_bandera|id_sucursal|id_producto|productos_ean|productos_descripcion|productos_cantidad_presentacion|productos_unidad_medida_presentacion|productos_marca|productos_precio_lista|productos_precio_referencia|productos_cantidad_referencia|productos_unidad_medida_referencia|productos_precio_unitario_promo1|productos_leyenda_promo1|productos_precio_unitario_promo2|productos_leyenda_promo2";
    parse("﻿" + H);
    parse("10|2|114|7793704000928|1|YERBA PLAYADITO X 1 KG.|1|UNI|PLAYADITO|5200.00|5200.00|1000|GRM||||\r");
    parse("10|2|114|7798033332399|1|LIMPIADOR MARINA|1|UNI|CARREFOUR|1650.00|1650.00|900|CC|1490.00|Promo A hasta 17/12/2026||");
    parse("10|2|115|7793704000928|1|YERBA OTRA SUCURSAL|1|UNI|PLAYADITO|5300.00|5300.00|1000|GRM||||");
    parse("10|2|114|0000123|0|PAN POR KILO|1|KG|SIN MARCA|3000.00|3000.00|1|KG||||");
    parse("");
    parse("Última actualización: 2026-12-13T08:30:02-03:00");
    expect(rows).toEqual([
      { ean: "7793704000928", name: "YERBA PLAYADITO X 1 KG.", brand: "PLAYADITO", priceCents: 520000, promoCents: null, promoLabel: null },
      { ean: "7798033332399", name: "LIMPIADOR MARINA", brand: "CARREFOUR", priceCents: 165000, promoCents: 149000, promoLabel: "Promo A hasta 17/12/2026" },
    ]);
  });

  it("elige el archivo más nuevo", () => {
    const pkg = {
      result: {
        resources: [
          { url: "https://x/download/sepa_lunes.zip", last_modified: "2026-12-07T16:18:52" },
          { url: "https://x/download/sepa_domingo.zip", last_modified: "2026-12-13T16:18:52" },
          { url: "https://x/download/maestro-provincias.xlsx", last_modified: "2026-12-20T00:00:00" },
        ],
      },
    };
    expect(latestResource(pkg)?.url).toBe("https://x/download/sepa_domingo.zip");
  });
});
