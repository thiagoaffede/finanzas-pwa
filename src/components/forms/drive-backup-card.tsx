"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CloudUpload, ExternalLink, FolderOpen, Link2, Unlink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { send } from "@/lib/client-api";
import type { DriveStatus } from "@/lib/drive-backup";

const RESULT: Record<string, { tone: "ok" | "bad"; text: string }> = {
  ok: { tone: "ok", text: "Listo: Drive quedó conectado y ya se subió el primer backup." },
  conectado: { tone: "bad", text: "Drive quedó conectado, pero el primer backup falló. Probá con \"Subir ahora\"." },
  cancelado: { tone: "bad", text: "No diste el permiso en Google, así que no se conectó." },
  "sin-claves": { tone: "bad", text: "Faltan GOOGLE_CLIENT_ID y GOOGLE_CLIENT_SECRET en Vercel." },
  error: { tone: "bad", text: "No se pudo conectar con Google. Revisá que la URL de redirección en Google Cloud sea la de la app y probá de nuevo." },
};

const when = (iso: string) => new Date(iso).toLocaleString("es-AR", { dateStyle: "long", timeStyle: "short", hourCycle: "h23" });

/** Backups automáticos a Google Drive: conectar, ver el último, subir ahora, desconectar. */
export function DriveBackupCard({ initial, result, canSave }: { initial: DriveStatus | null; result: string | null; canSave: boolean }) {
  const router = useRouter();
  const [status, setStatus] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(result ? (RESULT[result] ?? null) : null);

  async function runNow() {
    setBusy(true);
    setMsg(null);
    const r = await send<{ file: string; status: DriveStatus }>("/api/drive", "POST");
    setBusy(false);
    if (!r.ok) return setMsg({ tone: "bad", text: r.error });
    setStatus(r.data.status);
    setMsg({ tone: "ok", text: `Subido: ${r.data.file} y la planilla actualizada.` });
    router.refresh();
  }

  async function disconnect() {
    if (!window.confirm("¿Desconectar Google Drive? Se dejan de subir backups. Lo que ya está en tu Drive queda ahí.")) return;
    setBusy(true);
    const r = await send<DriveStatus>("/api/drive", "DELETE");
    setBusy(false);
    if (!r.ok) return setMsg({ tone: "bad", text: r.error });
    setStatus(r.data);
    setMsg(null);
  }

  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>Backup automático en Google Drive</CardTitle>
          <CardDescription>
            Todos los días a las 6 de la mañana se sube el backup completo a una carpeta de tu Drive (quedan los últimos 30 días) y se actualiza una planilla de
            Google Sheets con todos tus datos para analizarlos.
          </CardDescription>
        </div>
      </CardHeader>

      {!canSave ? (
        <p className="text-xs text-ink-3">Conectá la base de datos para usar el backup automático.</p>
      ) : !status?.configured ? (
        <p className="text-sm text-ink-2">
          Falta configurar Google: cargá <code>GOOGLE_CLIENT_ID</code> y <code>GOOGLE_CLIENT_SECRET</code> en Vercel y volvé a desplegar. Los pasos están en el README.
        </p>
      ) : !status.connected ? (
        <>
          <p className="mb-3 text-xs text-ink-3">La app sólo puede ver los archivos que crea ella, no el resto de tu Drive.</p>
          <Button asChild>
            <a href="/api/drive/connect">
              <Link2 className="h-4 w-4" /> Conectar Google Drive
            </a>
          </Button>
        </>
      ) : (
        <>
          <div className="mb-3 space-y-1 text-xs text-ink-3">
            <p>Conectado{status.email ? ` como ${status.email}` : ""}.</p>
            <p>{status.lastOkAt ? `Último backup en Drive: ${when(status.lastOkAt)}${status.lastFile ? ` (${status.lastFile})` : ""}` : "Todavía no se subió ningún backup."}</p>
            {status.lastError && status.lastRunAt !== status.lastOkAt && <p className="text-bad">Último intento falló: {status.lastError}</p>}
          </div>
          <div className="flex flex-wrap gap-2">
            {status.sheetUrl && (
              <Button asChild>
                <a href={status.sheetUrl} target="_blank" rel="noreferrer">
                  <ExternalLink className="h-4 w-4" /> Abrir planilla
                </a>
              </Button>
            )}
            {status.folderUrl && (
              <Button asChild variant="outline">
                <a href={status.folderUrl} target="_blank" rel="noreferrer">
                  <FolderOpen className="h-4 w-4" /> Carpeta
                </a>
              </Button>
            )}
            <Button variant="outline" disabled={busy} onClick={runNow}>
              <CloudUpload className="h-4 w-4" /> {busy ? "Subiendo…" : "Subir ahora"}
            </Button>
            {status.lastError?.includes("Volvé a conectar") && (
              <Button asChild variant="outline">
                <a href="/api/drive/connect">
                  <Link2 className="h-4 w-4" /> Volver a conectar
                </a>
              </Button>
            )}
            <Button variant="ghost" disabled={busy} onClick={disconnect}>
              <Unlink className="h-4 w-4" /> Desconectar
            </Button>
          </div>
        </>
      )}
      {msg && <p className={`mt-3 text-sm ${msg.tone === "bad" ? "text-bad" : "text-good"}`}>{msg.text}</p>}
    </Card>
  );
}
