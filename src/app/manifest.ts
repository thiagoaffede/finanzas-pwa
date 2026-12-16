import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Pila",
    short_name: "Pila",
    description: "Plata, facu y casa, en orden: cuánto podés gastar hoy, vencimientos, estudio y el súper.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#e4eaf0",
    theme_color: "#e4eaf0",
    lang: "es-AR",
    categories: ["finance", "productivity", "education"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Cargar gasto", url: "/movimientos?nuevo=1" },
      { name: "Calculadora cuotas", url: "/calculadoras" },
    ],
  };
}
