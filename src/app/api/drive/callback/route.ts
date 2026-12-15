import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { getDb, hasDatabase } from "@/lib/db";
import { exchangeCode, googleCreds } from "@/lib/google-drive";
import { getDriveState, runDriveBackup, saveDriveState } from "@/lib/drive-backup";
import { DRIVE_STATE_COOKIE, driveRedirectUri } from "../redirect-uri";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** GET /api/drive/callback: Google vuelve acá con el código; se guarda el permiso y se hace el primer backup. */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const jar = await cookies();
  const expected = jar.get(DRIVE_STATE_COOKIE)?.value;
  jar.delete({ name: DRIVE_STATE_COOKIE, path: "/api/drive" });
  const back = new URL("/backup", req.url);
  const done = (result: string) => {
    back.searchParams.set("drive", result);
    return NextResponse.redirect(back);
  };

  const creds = googleCreds();
  if (!creds) return done("sin-claves");
  if (!hasDatabase()) return done("error");
  if (url.searchParams.get("error")) return done("cancelado");
  const code = url.searchParams.get("code");
  if (!code || !expected || url.searchParams.get("state") !== expected) return done("error");

  const db = getDb();
  try {
    const got = await exchangeCode(creds, code, driveRedirectUri(req));
    const prev = await getDriveState(db);
    const refreshToken = got.refreshToken ?? prev?.refreshToken;
    if (!refreshToken) return done("error");
    await saveDriveState(db, {
      // Mantiene carpeta y planilla si se reconecta la misma cuenta.
      ...(prev && prev.email === got.email ? prev : {}),
      refreshToken,
      email: got.email,
      connectedAt: new Date().toISOString(),
      lastError: null,
    });
  } catch {
    return done("error");
  }
  const run = await runDriveBackup(db, creds);
  return done(run.ok ? "ok" : "conectado");
}
