import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import * as schema from "@/lib/db/schema";
import type { Db } from "@/lib/data/db-type";
import * as repo from "@/lib/data/repository";
import { createBackup, parseBackup, restoreBackup } from "@/lib/backup";
import { authUrl, emailFromIdToken, type FetchLike } from "@/lib/google-drive";
import { backupsToPrune, clearDriveState, getDriveState, runDriveBackup, saveDriveState } from "./drive-backup";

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

type FakeFile = { id: string; name: string; mimeType: string; parents: string[]; size: number; trashed?: boolean };

/** Drive falso en memoria: alcanza para las llamadas que hace el backup. */
function fakeDrive(opts: { tokenError?: string; failReplaceSheet?: boolean } = {}) {
  const files = new Map<string, FakeFile>();
  let n = 0;
  const calls: string[] = [];
  const out = (f: FakeFile) => new Response(JSON.stringify({ id: f.id, name: f.name, mimeType: f.mimeType, trashed: f.trashed ?? false }), { status: 200 });
  const fetchImpl: FetchLike = async (input, init = {}) => {
    const url = new URL(input);
    const method = init.method ?? "GET";
    calls.push(`${method} ${url.pathname}`);
    if (url.hostname === "oauth2.googleapis.com") {
      if (url.pathname === "/revoke") return new Response("{}");
      if (opts.tokenError) return new Response(JSON.stringify({ error: opts.tokenError }), { status: 400 });
      return new Response(JSON.stringify({ access_token: "tok" }));
    }
    const m = url.pathname.match(/^\/(upload\/)?drive\/v3\/files(?:\/([^/]+))?$/);
    if (!m) return new Response("{}", { status: 404 });
    const [, upload, id] = m;
    if (id && method === "GET") {
      const f = files.get(id);
      return f ? out(f) : new Response(JSON.stringify({ error: { message: "not found" } }), { status: 404 });
    }
    if (id && method === "DELETE") {
      files.delete(id);
      return new Response(null, { status: 204 });
    }
    if (id && method === "PATCH") {
      const f = files.get(id)!;
      if (opts.failReplaceSheet && f.mimeType === "application/vnd.google-apps.spreadsheet") return new Response("{}", { status: 400 });
      f.size = (init.body as Uint8Array | string).length;
      return out(f);
    }
    if (method === "GET") {
      const parent = url.searchParams.get("q")!.match(/'([^']+)' in parents/)![1];
      return new Response(JSON.stringify({ files: [...files.values()].filter((f) => f.parents.includes(parent)).map((f) => ({ id: f.id, name: f.name })) }));
    }
    let meta: { name: string; mimeType?: string; parents?: string[] };
    if (upload) {
      const text = new TextDecoder().decode(init.body as Uint8Array);
      meta = JSON.parse(text.split("\r\n\r\n")[1].split("\r\n")[0]);
    } else meta = JSON.parse(init.body as string);
    const f: FakeFile = { id: `f${++n}`, name: meta.name, mimeType: meta.mimeType ?? "application/json", parents: meta.parents ?? [], size: 1 };
    files.set(f.id, f);
    return out(f);
  };
  return { files, fetchImpl, calls };
}

const creds = { clientId: "cid", clientSecret: "secret" };

describe("backup automático a Google Drive", () => {
  let db: Db;
  beforeAll(async () => {
    db = await freshDb();
  }, 30_000);

  it("sin conexión no hace nada", async () => {
    const r = await runDriveBackup(db, creds, { fetchImpl: fakeDrive().fetchImpl });
    expect(r.ok).toBe(false);
  });

  it("crea carpeta, sube el JSON del día y la planilla, y guarda el estado", async () => {
    await saveDriveState(db, { refreshToken: "rt", email: "yo@gmail.com", connectedAt: "2026-12-15T00:00:00Z" });
    const d = fakeDrive();
    const now = new Date("2026-12-15T12:00:00Z");
    const r = await runDriveBackup(db, creds, { now, fetchImpl: d.fetchImpl });
    expect(r.ok).toBe(true);
    const names = [...d.files.values()].map((f) => f.name).sort();
    expect(names).toEqual(["Finanzas - backups", "Finanzas - datos", "finanzas-backup-20261215.json"]);
    const sheet = [...d.files.values()].find((f) => f.name === "Finanzas - datos")!;
    expect(sheet.mimeType).toBe("application/vnd.google-apps.spreadsheet");
    const st = (await getDriveState(db))!;
    expect(st.lastOkAt).toBe(now.toISOString());
    expect(st.sheetId).toBe(sheet.id);
    expect((await repo.getSettings(db)).lastBackupAt).toBe(now.toISOString());

    // Segunda corrida el mismo día: pisa el JSON y la planilla, no duplica.
    const again = await runDriveBackup(db, creds, { now, fetchImpl: d.fetchImpl });
    expect(again.ok).toBe(true);
    expect(d.files.size).toBe(3);
    expect(d.calls.filter((c) => c.startsWith("PATCH")).length).toBe(2);
  });

  it("si Drive no deja pisar la planilla, crea otra y borra la vieja", async () => {
    const d = fakeDrive({ failReplaceSheet: true });
    await saveDriveState(db, { refreshToken: "rt", email: null, connectedAt: "x" });
    await runDriveBackup(db, creds, { now: new Date("2026-12-15T12:00:00Z"), fetchImpl: d.fetchImpl });
    const first = (await getDriveState(db))!.sheetId;
    await runDriveBackup(db, creds, { now: new Date("2026-12-16T12:00:00Z"), fetchImpl: d.fetchImpl });
    const second = (await getDriveState(db))!.sheetId;
    expect(second).not.toBe(first);
    expect(d.files.has(first!)).toBe(false);
    expect([...d.files.values()].filter((f) => f.name === "Finanzas - datos")).toHaveLength(1);
  });

  it("deja sólo los últimos 30 backups diarios", () => {
    const files = Array.from({ length: 33 }, (_, i) => ({ name: `finanzas-backup-202611${String(i + 1).padStart(2, "0")}.json` }));
    const pruned = backupsToPrune([...files, { name: "Finanzas - datos" }, { name: "otra cosa.json" }]);
    expect(pruned.map((f) => f.name)).toEqual(["finanzas-backup-20261103.json", "finanzas-backup-20261102.json", "finanzas-backup-20261101.json"]);
  });

  it("si Google corta el permiso, pide reconectar", async () => {
    await saveDriveState(db, { refreshToken: "rt", email: null, connectedAt: "x" });
    const r = await runDriveBackup(db, creds, { fetchImpl: fakeDrive({ tokenError: "invalid_grant" }).fetchImpl });
    expect(r).toMatchObject({ ok: false, reconnect: true });
    expect((await getDriveState(db))!.lastError).toMatch(/Volvé a conectar/);
  });

  it("el token no viaja en el backup ni se borra al restaurar", async () => {
    await saveDriveState(db, { refreshToken: "secreto-rt", email: null, connectedAt: "x" });
    const backup = await createBackup(db);
    expect(JSON.stringify(backup)).not.toContain("secreto-rt");
    const parsed = parseBackup(JSON.parse(JSON.stringify(backup)));
    if (!parsed.ok) throw new Error(parsed.error);
    await restoreBackup(db, parsed.backup);
    expect((await getDriveState(db))?.refreshToken).toBe("secreto-rt");
    await clearDriveState(db, fakeDrive().fetchImpl);
    expect(await getDriveState(db)).toBeNull();
  });

  it("arma la URL de permiso con acceso offline y sólo drive.file", () => {
    const u = new URL(authUrl(creds, "https://app.example/api/drive/callback", "st"));
    expect(u.searchParams.get("access_type")).toBe("offline");
    expect(u.searchParams.get("scope")).toContain("https://www.googleapis.com/auth/drive.file");
    expect(u.searchParams.get("scope")).not.toMatch(/auth\/drive( |$)/);
    const idToken = `x.${Buffer.from(JSON.stringify({ email: "a@b.com" })).toString("base64url")}.y`;
    expect(emailFromIdToken(idToken)).toBe("a@b.com");
  });
});
