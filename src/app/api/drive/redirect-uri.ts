/** URL a la que Google vuelve después de dar permiso. Tiene que estar cargada igual en Google Cloud. */
export function driveRedirectUri(req: Request): string {
  const fixed = process.env.GOOGLE_REDIRECT_URI?.trim();
  if (fixed) return fixed;
  return `${new URL(req.url).origin}/api/drive/callback`;
}

export const DRIVE_STATE_COOKIE = "fz_drive_state";
