import { ImageResponse } from "next/og";
import { SPLASH_SIZES } from "@/lib/ui/splash";

/**
 * Pantalla de arranque de iPhone (apple-touch-startup-image): el fondo de la app con el ícono al medio.
 * iOS la muestra mientras abre la app instalada; sin esto se ve un blanco.
 * /splash?w=1179&h=2556&t=dark
 */
export function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const w = Number(q.get("w"));
  const h = Number(q.get("h"));
  // Solo los tamaños de la lista (no se generan imágenes arbitrarias).
  if (!SPLASH_SIZES.some((s) => s.w * s.dpr === w && s.h * s.dpr === h)) return new Response("Tamaño no soportado", { status: 400 });
  const dark = q.get("t") === "dark";
  const scale = w / 390;
  const tile = Math.round(84 * scale);
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          background: dark ? "linear-gradient(160deg, #111a28 0%, #0d131d 55%, #0a0f17 100%)" : "linear-gradient(160deg, #eef2f6 0%, #e2e8ee 55%, #d8e0e8 100%)",
        }}
      >
        <div
          style={{
            width: tile,
            height: tile,
            borderRadius: tile * 0.28,
            background: dark ? "#e6ecf5" : "#111a2c",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            boxShadow: `0 ${12 * scale}px ${30 * scale}px -${10 * scale}px rgba(17,26,44,0.55)`,
          }}
        >
          <svg width={tile * 0.5} height={tile * 0.5} viewBox="0 0 24 24" fill="none" stroke={dark ? "#0d131d" : "#ffffff"} strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round">
            <path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1" />
            <path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4" />
          </svg>
        </div>
        <div style={{ marginTop: 18 * scale, fontSize: 19 * scale, fontWeight: 600, letterSpacing: -0.3 * scale, color: dark ? "#e6ecf5" : "#111a2c" }}>Mis Finanzas</div>
      </div>
    ),
    { width: w, height: h, headers: { "Cache-Control": "public, max-age=31536000, immutable" } },
  );
}
