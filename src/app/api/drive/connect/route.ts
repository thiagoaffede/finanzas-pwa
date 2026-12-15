import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { authUrl, googleCreds } from "@/lib/google-drive";
import { DRIVE_STATE_COOKIE, driveRedirectUri } from "../redirect-uri";

export const dynamic = "force-dynamic";

/** GET /api/drive/connect: manda a Google para dar permiso a la carpeta de backups. */
export async function GET(req: Request) {
  const creds = googleCreds();
  const back = new URL("/backup", req.url);
  if (!creds) {
    back.searchParams.set("drive", "sin-claves");
    return NextResponse.redirect(back);
  }
  const state = randomBytes(24).toString("base64url");
  const res = NextResponse.redirect(authUrl(creds, driveRedirectUri(req), state));
  res.cookies.set(DRIVE_STATE_COOKIE, state, { httpOnly: true, secure: true, sameSite: "lax", path: "/api/drive", maxAge: 600 });
  return res;
}
