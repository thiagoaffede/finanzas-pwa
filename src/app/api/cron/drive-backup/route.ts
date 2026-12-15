import { json } from "@/lib/api";
import { getDb, hasDatabase } from "@/lib/db";
import { cronAuthorized } from "@/lib/cron-auth";
import { googleCreds } from "@/lib/google-drive";
import { getDriveState, runDriveBackup } from "@/lib/drive-backup";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Tarea diaria (vercel.json): backup automático a Google Drive si está conectado. */
export async function GET(req: Request) {
  if (!cronAuthorized(req)) return json({ error: "No autorizado" }, { status: 401 });
  if (!hasDatabase()) return json({ skipped: "sin base" });
  const creds = googleCreds();
  if (!creds) return json({ skipped: "sin claves de Google" });
  const db = getDb();
  if (!(await getDriveState(db))) return json({ skipped: "Drive no conectado" });
  return json(await runDriveBackup(db, creds));
}
