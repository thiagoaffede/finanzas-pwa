import { eq } from "drizzle-orm";
import * as s from "@/lib/db/schema";
import type { Db } from "@/lib/data/db-type";
import { createBackup } from "@/lib/backup";
import { workbookFromDb, workbookSheets } from "@/lib/export-workbook";
import { buildXlsx } from "@/lib/xlsx";
import { todayAR } from "@/lib/finance";
import { saveSettings } from "@/lib/data/repository";
import { DriveClient, refreshAccessToken, revokeToken, SHEET_MIME, XLSX_MIME, type FetchLike, type GoogleCreds } from "@/lib/google-drive";

const KEY = "googleDrive";
export const DRIVE_FOLDER_NAME = "Finanzas - backups";
export const DRIVE_SHEET_NAME = "Finanzas - datos";
/** Cuántos backups diarios (JSON) se guardan; los más viejos se borran. */
export const DRIVE_KEEP_BACKUPS = 30;
const BACKUP_NAME = /^finanzas-backup-(\d{8})\.json$/;

export interface DriveState {
  refreshToken: string;
  email: string | null;
  connectedAt: string;
  folderId?: string | null;
  sheetId?: string | null;
  lastRunAt?: string | null;
  lastOkAt?: string | null;
  lastError?: string | null;
  lastFile?: string | null;
}

/** Lo que ve la pantalla (sin el token). */
export interface DriveStatus {
  configured: boolean;
  connected: boolean;
  email: string | null;
  lastRunAt: string | null;
  lastOkAt: string | null;
  lastError: string | null;
  lastFile: string | null;
  folderUrl: string | null;
  sheetUrl: string | null;
}

export async function getDriveState(db: Db): Promise<DriveState | null> {
  const [row] = await db.select().from(s.integrations).where(eq(s.integrations.key, KEY));
  const v = row?.value as DriveState | undefined;
  return v?.refreshToken ? v : null;
}

export async function saveDriveState(db: Db, value: DriveState): Promise<void> {
  await db
    .insert(s.integrations)
    .values({ key: KEY, value })
    .onConflictDoUpdate({ target: s.integrations.key, set: { value, updatedAt: new Date() } });
}

export async function clearDriveState(db: Db, fetchImpl?: FetchLike): Promise<void> {
  const state = await getDriveState(db);
  if (state) await revokeToken(state.refreshToken, fetchImpl);
  await db.delete(s.integrations).where(eq(s.integrations.key, KEY));
}

export function driveStatus(state: DriveState | null, configured: boolean): DriveStatus {
  return {
    configured,
    connected: Boolean(state),
    email: state?.email ?? null,
    lastRunAt: state?.lastRunAt ?? null,
    lastOkAt: state?.lastOkAt ?? null,
    lastError: state?.lastError ?? null,
    lastFile: state?.lastFile ?? null,
    folderUrl: state?.folderId ? `https://drive.google.com/drive/folders/${state.folderId}` : null,
    sheetUrl: state?.sheetId ? `https://docs.google.com/spreadsheets/d/${state.sheetId}/edit` : null,
  };
}

/** Backups diarios que sobran (los más viejos), dejando `keep`. Sólo toca los que siguen el formato del nombre. */
export function backupsToPrune<T extends { name: string }>(files: T[], keep = DRIVE_KEEP_BACKUPS): T[] {
  const dated = files.filter((f) => BACKUP_NAME.test(f.name)).sort((a, b) => b.name.localeCompare(a.name));
  return dated.slice(keep);
}

export type DriveRun = { ok: true; file: string; sheetUrl: string | null; folderUrl: string; pruned: number } | { ok: false; error: string; reconnect?: boolean };

/**
 * Sube el backup completo (JSON, uno por día) y actualiza la planilla de Google Sheets con el Excel
 * de siempre, para analizar los datos. Crea la carpeta si no existe. Guarda el resultado en el estado.
 */
export async function runDriveBackup(db: Db, creds: GoogleCreds, opts: { now?: Date; fetchImpl?: FetchLike } = {}): Promise<DriveRun> {
  const state = await getDriveState(db);
  if (!state) return { ok: false, error: "Google Drive no está conectado." };
  const now = opts.now ?? new Date();
  const today = todayAR(now);
  const next: DriveState = { ...state, lastRunAt: now.toISOString() };

  try {
    let token: string;
    try {
      token = await refreshAccessToken(creds, state.refreshToken, opts.fetchImpl);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      const reconnect = /invalid_grant/.test(msg);
      next.lastError = reconnect ? "Google cortó el permiso (vence si la app está en modo prueba). Volvé a conectar Drive." : msg;
      await saveDriveState(db, next);
      return { ok: false, error: next.lastError, reconnect };
    }
    const drive = new DriveClient(token, opts.fetchImpl);

    // Carpeta: la guardada si sigue existiendo, si no una nueva.
    let folder = state.folderId ? await drive.get(state.folderId) : null;
    if (!folder) folder = await drive.createFolder(DRIVE_FOLDER_NAME);
    next.folderId = folder.id;

    // 1) Backup completo en JSON (sin los PDF/fotos, para que pese poco). Si ya hubo uno hoy, se pisa.
    const backup = await createBackup(db, { now });
    const name = `finanzas-backup-${today.replace(/-/g, "")}.json`;
    const files = await drive.list(folder.id);
    const same = files.find((f) => f.name === name);
    const json = JSON.stringify(backup);
    if (same) await drive.replace(same.id, json, "application/json");
    else await drive.upload({ name, parentId: folder.id, data: json, mimeType: "application/json" });

    // 2) Planilla para analizar: el mismo Excel de "Exportar", convertido a Google Sheets. Siempre el mismo archivo.
    const xlsx = buildXlsx(workbookSheets(await workbookFromDb(db, today.slice(0, 7))));
    const sheet = state.sheetId ? await drive.get(state.sheetId) : null;
    let sheetId: string;
    if (sheet) {
      try {
        sheetId = (await drive.replace(sheet.id, xlsx, XLSX_MIME)).id;
      } catch {
        // Si Drive no deja pisarla, se crea una nueva y se borra la vieja.
        sheetId = (await drive.upload({ name: DRIVE_SHEET_NAME, parentId: folder.id, data: xlsx, mimeType: XLSX_MIME, convertTo: SHEET_MIME })).id;
        await drive.remove(sheet.id).catch(() => undefined);
      }
    } else {
      sheetId = (await drive.upload({ name: DRIVE_SHEET_NAME, parentId: folder.id, data: xlsx, mimeType: XLSX_MIME, convertTo: SHEET_MIME })).id;
    }
    next.sheetId = sheetId;

    // 3) Limpieza: quedan los últimos 30 días.
    const old = backupsToPrune(same ? files : [...files, { id: "", name }]).filter((f) => f.id);
    for (const f of old) await drive.remove(f.id);

    next.lastOkAt = now.toISOString();
    next.lastError = null;
    next.lastFile = name;
    await saveDriveState(db, next);
    await saveSettings(db, { lastBackupAt: now.toISOString() });
    const status = driveStatus(next, true);
    return { ok: true, file: name, sheetUrl: status.sheetUrl, folderUrl: status.folderUrl!, pruned: old.length };
  } catch (e) {
    next.lastError = e instanceof Error ? e.message : String(e);
    await saveDriveState(db, next);
    return { ok: false, error: next.lastError };
  }
}
