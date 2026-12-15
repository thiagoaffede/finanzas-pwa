import { json } from "@/lib/api";
import { requireDb } from "@/lib/api-db";
import { googleCreds } from "@/lib/google-drive";
import { clearDriveState, driveStatus, getDriveState, runDriveBackup } from "@/lib/drive-backup";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** GET /api/drive: estado de la conexión con Google Drive. */
export async function GET() {
  const { db, res } = requireDb();
  if (!db) return res;
  return json(driveStatus(await getDriveState(db), Boolean(googleCreds())));
}

/** POST /api/drive: subir un backup ahora. */
export async function POST() {
  const { db, res } = requireDb();
  if (!db) return res;
  const creds = googleCreds();
  if (!creds) return json({ error: "Faltan GOOGLE_CLIENT_ID y GOOGLE_CLIENT_SECRET en Vercel." }, { status: 400 });
  const run = await runDriveBackup(db, creds);
  if (!run.ok) return json({ error: run.error, reconnect: run.reconnect ?? false }, { status: 502 });
  return json({ ...run, status: driveStatus(await getDriveState(db), true) });
}

/** DELETE /api/drive: desconectar (revoca el permiso; los archivos quedan en tu Drive). */
export async function DELETE() {
  const { db, res } = requireDb();
  if (!db) return res;
  await clearDriveState(db);
  return json(driveStatus(null, Boolean(googleCreds())));
}
