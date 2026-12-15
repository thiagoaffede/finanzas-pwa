/**
 * Cliente mínimo de Google Drive (REST, sin SDK) para los backups automáticos.
 *
 * Usa OAuth con la cuenta de Google de la persona y el permiso `drive.file`: la app sólo ve y toca
 * los archivos que creó ella (la carpeta de backups), no el resto del Drive.
 */

export const DRIVE_SCOPES = ["https://www.googleapis.com/auth/drive.file", "openid", "email"];

const AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const REVOKE_URL = "https://oauth2.googleapis.com/revoke";
const API = "https://www.googleapis.com/drive/v3";
const UPLOAD = "https://www.googleapis.com/upload/drive/v3";

export const FOLDER_MIME = "application/vnd.google-apps.folder";
export const SHEET_MIME = "application/vnd.google-apps.spreadsheet";
export const XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export interface GoogleCreds {
  clientId: string;
  clientSecret: string;
}

/** Credenciales del cliente OAuth (variables de entorno de Vercel), o null si faltan. */
export function googleCreds(): GoogleCreds | null {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
  return clientId && clientSecret ? { clientId, clientSecret } : null;
}

export function authUrl(creds: GoogleCreds, redirectUri: string, state: string): string {
  const q = new URLSearchParams({
    client_id: creds.clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: DRIVE_SCOPES.join(" "),
    // offline + consent: Google devuelve un refresh token (para subir sin que estés en la app).
    access_type: "offline",
    prompt: "consent",
    include_granted_scopes: "true",
    state,
  });
  return `${AUTH_URL}?${q}`;
}

export class DriveError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

async function fail(res: Response, what: string): Promise<never> {
  let detail = "";
  try {
    const body = (await res.json()) as { error?: { message?: string } | string; error_description?: string };
    detail = typeof body.error === "string" ? (body.error_description ?? body.error) : (body.error?.message ?? "");
  } catch {}
  throw new DriveError(`${what}: ${res.status}${detail ? ` (${detail})` : ""}`, res.status);
}

/** Email del id_token (sin verificar la firma: viene directo de Google por HTTPS y sólo se muestra). */
export function emailFromIdToken(idToken: string | undefined): string | null {
  const part = idToken?.split(".")[1];
  if (!part) return null;
  try {
    const payload = JSON.parse(Buffer.from(part, "base64url").toString("utf8")) as { email?: unknown };
    return typeof payload.email === "string" ? payload.email : null;
  } catch {
    return null;
  }
}

export async function exchangeCode(
  creds: GoogleCreds,
  code: string,
  redirectUri: string,
  fetchImpl: FetchLike = fetch,
): Promise<{ refreshToken: string | null; accessToken: string; email: string | null }> {
  const res = await fetchImpl(TOKEN_URL, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ code, client_id: creds.clientId, client_secret: creds.clientSecret, redirect_uri: redirectUri, grant_type: "authorization_code" }),
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) await fail(res, "Google no aceptó el código");
  const body = (await res.json()) as { access_token: string; refresh_token?: string; id_token?: string };
  return { accessToken: body.access_token, refreshToken: body.refresh_token ?? null, email: emailFromIdToken(body.id_token) };
}

export async function refreshAccessToken(creds: GoogleCreds, refreshToken: string, fetchImpl: FetchLike = fetch): Promise<string> {
  const res = await fetchImpl(TOKEN_URL, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ refresh_token: refreshToken, client_id: creds.clientId, client_secret: creds.clientSecret, grant_type: "refresh_token" }),
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) await fail(res, "No se pudo renovar el permiso de Google");
  return ((await res.json()) as { access_token: string }).access_token;
}

export async function revokeToken(token: string, fetchImpl: FetchLike = fetch): Promise<void> {
  await fetchImpl(`${REVOKE_URL}?token=${encodeURIComponent(token)}`, { method: "POST", signal: AbortSignal.timeout(10_000) }).catch(() => undefined);
}

export interface DriveFile {
  id: string;
  name: string;
  mimeType?: string;
  createdTime?: string;
  webViewLink?: string;
  trashed?: boolean;
}

const FIELDS = "id,name,mimeType,createdTime,webViewLink,trashed";

function multipart(meta: Record<string, unknown>, media: Uint8Array | string, mediaType: string): { body: Uint8Array; type: string } {
  const boundary = `fz${Math.random().toString(36).slice(2)}${Date.now()}`;
  const head = `--${boundary}\r\ncontent-type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n--${boundary}\r\ncontent-type: ${mediaType}\r\n\r\n`;
  const tail = `\r\n--${boundary}--`;
  const enc = new TextEncoder();
  const data = typeof media === "string" ? enc.encode(media) : media;
  const parts = [enc.encode(head), data, enc.encode(tail)];
  const body = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    body.set(p, at);
    at += p.length;
  }
  return { body, type: `multipart/related; boundary=${boundary}` };
}

/** Llamadas a Drive con un access token ya renovado. */
export class DriveClient {
  constructor(
    private readonly token: string,
    private readonly fetchImpl: FetchLike = fetch,
  ) {}

  private call(url: string, init: RequestInit = {}) {
    return this.fetchImpl(url, {
      ...init,
      headers: { authorization: `Bearer ${this.token}`, ...(init.headers as Record<string, string> | undefined) },
      signal: AbortSignal.timeout(30_000),
    });
  }

  /** Metadatos del archivo, o null si no existe, está en la papelera o la app ya no tiene acceso. */
  async get(id: string): Promise<DriveFile | null> {
    const res = await this.call(`${API}/files/${encodeURIComponent(id)}?fields=${FIELDS}`);
    if (res.status === 404 || res.status === 403) return null;
    if (!res.ok) await fail(res, "Drive no respondió");
    const f = (await res.json()) as DriveFile;
    return f.trashed ? null : f;
  }

  async createFolder(name: string): Promise<DriveFile> {
    const res = await this.call(`${API}/files?fields=${FIELDS}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name, mimeType: FOLDER_MIME }),
    });
    if (!res.ok) await fail(res, "No se pudo crear la carpeta en Drive");
    return (await res.json()) as DriveFile;
  }

  /** Archivos (no borrados) dentro de la carpeta. */
  async list(folderId: string): Promise<DriveFile[]> {
    const out: DriveFile[] = [];
    let pageToken = "";
    do {
      const q = new URLSearchParams({ q: `'${folderId}' in parents and trashed = false`, fields: `nextPageToken,files(${FIELDS})`, pageSize: "200", orderBy: "name" });
      if (pageToken) q.set("pageToken", pageToken);
      const res = await this.call(`${API}/files?${q}`);
      if (!res.ok) await fail(res, "No se pudo listar la carpeta de Drive");
      const body = (await res.json()) as { files: DriveFile[]; nextPageToken?: string };
      out.push(...body.files);
      pageToken = body.nextPageToken ?? "";
    } while (pageToken);
    return out;
  }

  /**
   * Sube un archivo nuevo. Con `convertTo` Drive lo convierte (por ejemplo, el Excel a Google Sheets).
   */
  async upload(opts: { name: string; parentId: string; data: Uint8Array | string; mimeType: string; convertTo?: string }): Promise<DriveFile> {
    const meta = { name: opts.name, parents: [opts.parentId], ...(opts.convertTo ? { mimeType: opts.convertTo } : {}) };
    const { body, type } = multipart(meta, opts.data, opts.mimeType);
    const res = await this.call(`${UPLOAD}/files?uploadType=multipart&fields=${FIELDS}`, { method: "POST", headers: { "content-type": type }, body: body as BodyInit });
    if (!res.ok) await fail(res, `No se pudo subir ${opts.name}`);
    return (await res.json()) as DriveFile;
  }

  /** Reemplaza el contenido de un archivo existente (mismo id y mismo link). */
  async replace(id: string, data: Uint8Array | string, mimeType: string): Promise<DriveFile> {
    const res = await this.call(`${UPLOAD}/files/${encodeURIComponent(id)}?uploadType=media&fields=${FIELDS}`, {
      method: "PATCH",
      headers: { "content-type": mimeType },
      body: data as BodyInit,
    });
    if (!res.ok) await fail(res, "No se pudo actualizar el archivo en Drive");
    return (await res.json()) as DriveFile;
  }

  async remove(id: string): Promise<void> {
    const res = await this.call(`${API}/files/${encodeURIComponent(id)}`, { method: "DELETE" });
    if (!res.ok && res.status !== 404) await fail(res, "No se pudo borrar un backup viejo");
  }
}
