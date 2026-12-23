import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import * as schema from "@/lib/db/schema";
import type { Db } from "@/lib/data/db-type";
import { listAccounts, listTransactions } from "@/lib/data/repository";
import { confirmMovements, getMpState, parseReport, pendingWithDuplicates, syncMercadoPago, type MpFetch } from "./mercadopago";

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

const HEAD = "SOURCE_ID;PAYMENT_METHOD_TYPE;PAYMENT_METHOD;TRANSACTION_TYPE;TRANSACTION_AMOUNT;TRANSACTION_CURRENCY;TRANSACTION_DATE;FEE_AMOUNT;SETTLEMENT_NET_AMOUNT;SETTLEMENT_DATE;REAL_AMOUNT;DESCRIPTION";
const row = (id: string, method: string, amount: string, at: string) => `${id};${method};${method};SETTLEMENT;${amount};ARS;${at};0.00;${amount};${at};${amount};`;
const CSV = [
  HEAD,
  row("1", "", "2.65", "2026-12-23T03:58:01.000-03:00"),
  row("2", "available_money", "-15000.00", "2026-12-22T20:59:31.000-03:00"),
  row("3", "bank_transfer", "20000.00", "2026-12-10T12:00:00.000-03:00"),
].join("\n");

/** Mercado Pago de mentira: el reporte aparece recién después de pedirlo. */
function fakeMp(): { fetch: MpFetch; posts: number } {
  const mp = { posts: 0, fetch: null as unknown as MpFetch };
  mp.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    const send = (body: unknown, status = 200) => new Response(typeof body === "string" ? body : JSON.stringify(body), { status });
    if (url.endsWith("/list")) return send(mp.posts ? [{ file_name: "a.csv" }] : []);
    if (url.endsWith("/config")) return send({});
    if (url.endsWith("/settlement_report") && init?.method === "POST") {
      mp.posts++;
      return send({}, 202);
    }
    if (url.endsWith("/a.csv")) return send(CSV);
    if (url.endsWith("/payments/2")) return send({ description: "Kiosco" });
    return send({}, 404);
  }) as MpFetch;
  return mp;
}

describe("Mercado Pago", () => {
  let db: Db;
  let mpAccount: string;
  let bank: string;
  beforeAll(async () => {
    db = await freshDb();
    const set = new Date("2026-12-20T00:00:00Z");
    const rows = await db
      .insert(schema.accounts)
      .values([
        { name: "Mercado Pago", kind: "billetera", openingBalanceCents: 100_000_00, balanceSetAt: set },
        { name: "Banco", kind: "banco", openingBalanceCents: 0, balanceSetAt: set },
      ])
      .returning();
    [mpAccount, bank] = rows.map((r) => r.id);
  }, 30_000);

  it("lee el reporte con montos con signo y texto cuando no hay detalle", () => {
    const rows = parseReport(CSV);
    expect(rows.map((r) => r.cents)).toEqual([265, -15_000_00, 20_000_00]);
    expect(rows[0].description).toBe("Rendimiento de Mercado Pago");
    expect(rows[2].date).toBe("2026-12-10");
  });

  it("pide el reporte, lo lee en el paso siguiente y no repite", async () => {
    const mp = fakeMp();
    const now = new Date("2026-12-23T13:00:00Z");
    expect(await syncMercadoPago(db, "t", { fetchImpl: mp.fetch, now })).toEqual({ status: "waiting" });
    expect(await syncMercadoPago(db, "t", { fetchImpl: mp.fetch, now })).toEqual({ status: "done", added: 3 });
    const state = await getMpState(db);
    expect(state.pending.find((m) => m.sourceId === "2")?.description).toBe("Kiosco");
    expect(mp.posts).toBe(1);
  });

  it("carga gasto y transferencia sin mover el saldo con lo anterior a fijarlo", async () => {
    const pending = await pendingWithDuplicates(db, (await getMpState(db)).pending);
    expect(pending.every((m) => !m.duplicate)).toBe(true);
    const key = (id: string) => pending.find((m) => m.sourceId === id)!.key;
    const result = await confirmMovements(db, mpAccount, [
      { key: key("2"), action: "move", category: "Comida", description: "Kiosco" },
      { key: key("3"), action: "transfer", otherAccountId: bank },
      { key: key("1"), action: "ignore" },
    ]);
    expect(result).toEqual({ created: 2, ignored: 1 });
    const accounts = await listAccounts(db);
    expect(accounts.find((a) => a.id === mpAccount)?.balanceCents).toBe(85_000_00);
    expect(accounts.find((a) => a.id === bank)?.balanceCents).toBe(0);
    expect((await getMpState(db)).pending).toEqual([]);
    expect(await listTransactions(db, {})).toHaveLength(1);
  });

  it("una clave rechazada queda avisada", async () => {
    const run = await syncMercadoPago(db, "t", { fetchImpl: (async () => new Response("{}", { status: 403 })) as MpFetch });
    expect(run.status).toBe("error");
    expect((await getMpState(db)).lastError).toContain("MP_ACCESS_TOKEN");
  });
});
