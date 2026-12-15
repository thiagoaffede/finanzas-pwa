import type { Metadata } from "next";

export const metadata: Metadata = { title: "Privacidad" };

/** Página pública: política de privacidad (la pide Google para el acceso a Drive). */
export default function PrivacyPage() {
  return (
    <article className="space-y-4 text-sm leading-relaxed text-ink-2">
      <h1 className="text-2xl font-semibold text-ink">Mis Finanzas: privacidad</h1>
      <p>Mis Finanzas es una app personal de finanzas de un solo usuario, protegida con contraseña. No tiene cuentas de terceros, publicidad ni analítica.</p>
      <h2 className="text-lg font-semibold text-ink">Qué datos usa</h2>
      <p>Los movimientos, cuentas, servicios y demás datos que carga su dueño se guardan en una base de datos propia de la app y no se comparten con nadie.</p>
      <h2 className="text-lg font-semibold text-ink">Google Drive</h2>
      <p>
        Si se conecta Google Drive, la app pide sólo el permiso <code>drive.file</code>: puede ver y modificar únicamente los archivos que crea ella (la carpeta de
        backups y la planilla de datos), no el resto del Drive. También lee el email de la cuenta para mostrar con cuál se conectó. El permiso se guarda en la base
        de la app y se puede revocar en cualquier momento desde la app (Desconectar) o desde la cuenta de Google.
      </p>
      <h2 className="text-lg font-semibold text-ink">Contacto</h2>
      <p>Por cualquier consulta, escribile al dueño de la app al correo de asistencia que figura en la pantalla de permiso de Google.</p>
    </article>
  );
}
