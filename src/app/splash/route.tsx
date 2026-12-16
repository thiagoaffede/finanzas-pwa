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
        {/* El ícono de Pila: tres barras apiladas, la de arriba en lima. */}
        <svg width={tile} height={tile} viewBox="0 0 100 100">
          <rect width="100" height="100" rx="23" fill={dark ? "#1f2b44" : "#111a2c"} />
          <rect x="19" y="62" width="62" height="15" rx="7.5" fill="#ffffff" fillOpacity="0.38" />
          <rect x="26" y="43" width="50" height="15" rx="7.5" fill="#ffffff" fillOpacity="0.72" />
          <rect x="22" y="24" width="42" height="15" rx="7.5" fill="#b8f25c" />
        </svg>
        <div style={{ marginTop: 16 * scale, display: "flex", alignItems: "center", gap: 5 * scale, fontSize: 26 * scale, fontWeight: 700, letterSpacing: -0.8 * scale, color: dark ? "#e6ecf5" : "#111a2c" }}>
          pila
          <div style={{ width: 6 * scale, height: 6 * scale, borderRadius: 999, background: dark ? "#b8f25c" : "#5f9a14" }} />
        </div>
      </div>
    ),
    { width: w, height: h, headers: { "Cache-Control": "public, max-age=31536000, immutable" } },
  );
}
