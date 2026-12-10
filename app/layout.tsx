import type { Metadata, Viewport } from "next";
import "@fontsource-variable/bricolage-grotesque/index.css";
import "@fontsource-variable/instrument-sans/index.css";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Sistema Restaurantes", template: "%s · Sistema Restaurantes" },
  description: "Costeo, carta y configuración para restaurantes. Hecho por Luvio Studio.",
  applicationName: "Sistema Restaurantes",
  icons: { icon: "/iconos/icono.svg", apple: "/iconos/icono-192.png" },
  appleWebApp: { capable: true, title: "Restaurantes", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  themeColor: "#e8f3fd",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es-PE" className="h-full antialiased">
      <body className="min-h-full">{children}</body>
    </html>
  );
}
