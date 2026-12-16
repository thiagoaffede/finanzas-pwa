import type { Metadata, Viewport } from "next";
import { Inter, Outfit } from "next/font/google";
import "./globals.css";
import { ServiceWorkerRegister } from "@/components/layout/sw-register";
import { splashImages } from "@/lib/ui/splash";
import { PilaMark, PilaWordmark } from "@/components/brand/pila-mark";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
/** Solo para la marca (el logo escrito y los títulos grandes). */
const outfit = Outfit({ subsets: ["latin"], weight: ["600", "700"], variable: "--font-outfit", display: "swap" });

export const metadata: Metadata = {
  title: { default: "Pila", template: "%s · Pila" },
  description: "Plata, facu y casa, en orden: cuánto podés gastar hoy, vencimientos, estudio y el súper.",
  applicationName: "Pila",
  appleWebApp: { capable: true, title: "Pila", statusBarStyle: "default", startupImage: splashImages() },
  icons: {
    icon: [
      { url: "/icons/icon.svg", type: "image/svg+xml" },
      { url: "/icons/favicon-32.png", sizes: "32x32", type: "image/png" },
    ],
    apple: "/icons/apple-touch-icon.png",
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#e4eaf0" },
    { media: "(prefers-color-scheme: dark)", color: "#0d131d" },
  ],
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

/** Aplica el tema elegido (Configuración → Apariencia) antes de pintar, para que no parpadee. */
// También pinta la barra de estado del celu (theme-color) con el tema elegido, no solo con el del sistema.
const THEME_SCRIPT = `try{var t=localStorage.getItem("theme");if(t==="dark"||t==="light"){document.documentElement.dataset.theme=t;document.addEventListener("DOMContentLoaded",function(){document.querySelectorAll('meta[name="theme-color"]').forEach(function(m){m.setAttribute("content",t==="dark"?"#0d131d":"#e4eaf0")})})}}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es-AR" className={`${inter.variable} ${outfit.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="font-sans antialiased">
        {/* Al abrir la app instalada: el ícono en el medio, que se agranda y se desvanece (solo CSS). */}
        <div id="app-splash" aria-hidden>
          <PilaMark className="h-[84px] w-[84px] drop-shadow-[0_12px_18px_rgba(17,26,44,0.35)]" />
          <PilaWordmark className="mt-[16px] text-[26px] text-ink" />
        </div>
        {children}
        <ServiceWorkerRegister />
      </body>
    </html>
  );
}
