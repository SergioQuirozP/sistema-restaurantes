import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Sistema Restaurantes",
    short_name: "Restaurantes",
    description: "Costeo, carta y configuración para restaurantes. Hecho por Luvio Studio.",
    lang: "es-PE",
    start_url: "/inicio",
    scope: "/",
    display: "standalone",
    orientation: "any",
    background_color: "#f1f8fe",
    theme_color: "#e8f3fd",
    icons: [
      { src: "/iconos/icono.svg", sizes: "any", type: "image/svg+xml", purpose: "any" },
      { src: "/iconos/icono-192.png", sizes: "192x192", type: "image/png" },
      { src: "/iconos/icono-512.png", sizes: "512x512", type: "image/png" },
      { src: "/iconos/icono-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
