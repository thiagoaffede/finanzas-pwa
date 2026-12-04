import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import { Wallet } from "lucide-react";
import "./globals.css";
import { ServiceWorkerRegister } from "@/components/layout/sw-register";
import { splashImages } from "@/lib/ui/splash";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });

export const metadata: Metadata = {
  title: { default: "Mis Finanzas", template: "%s · Mis Finanzas" },
  description: "Finanzas personales: cuánto puedo gastar, vencimientos, sueldo, alquiler y objetivos.",
  applicationName: "Mis Finanzas",
  appleWebApp: { capable: true, title: "Mis Finanzas", statusBarStyle: "default", startupImage: splashImages() },
  icons: { icon: "/icons/icon-192.png", apple: "/icons/apple-touch-icon.png" },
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
    <html lang="es-AR" className={inter.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="font-sans antialiased">
        {/* Al abrir la app instalada: el ícono en el medio, que se agranda y se desvanece (solo CSS). */}
        <div id="app-splash" aria-hidden>
          <span className="flex h-[84px] w-[84px] items-center justify-center rounded-[24px] bg-ink text-paper shadow-[0_12px_30px_-10px_rgba(17,26,44,0.55)]">
            <Wallet className="h-10 w-10" strokeWidth={1.7} />
          </span>
          <span className="mt-[18px] text-[19px] font-semibold tracking-tight text-ink">Mis Finanzas</span>
        </div>
        {children}
        <ServiceWorkerRegister />
      </body>
    </html>
  );
}
