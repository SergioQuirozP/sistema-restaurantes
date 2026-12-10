import { NextResponse, type NextRequest } from "next/server";

/**
 * Filtro rápido: sin la cookie del dispositivo, todo lo que no es acceso va a /ingresar.
 * La verificación real (firma, vencimiento, membresía y PIN) se hace en el servidor de cada página.
 */
export function proxy(request: NextRequest) {
  const tieneDispositivo = request.cookies.has("sr_disp");
  const { pathname } = request.nextUrl;
  const esAcceso = pathname.startsWith("/ingresar");
  if (!tieneDispositivo && !esAcceso) {
    return NextResponse.redirect(new URL("/ingresar", request.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|avatares|iconos|favicon.ico|manifest.webmanifest|sw.js|plantillas).*)"],
};
