/** Cookies firmadas con HMAC-SHA256 (SESSION_SECRET). Solo servidor. */
import crypto from "node:crypto";

function secreto(): Buffer {
  const s = process.env.SESSION_SECRET;
  if (s && s.length >= 32) return Buffer.from(s);
  if (process.env.NODE_ENV === "production") throw new Error("Falta SESSION_SECRET (mínimo 32 caracteres).");
  // Solo en desarrollo local: clave derivada de la carpeta, nunca se usa en producción.
  return crypto.createHash("sha256").update(`dev-local:${process.cwd()}`).digest();
}

export function firmar(datos: object): string {
  const cuerpo = Buffer.from(JSON.stringify(datos)).toString("base64url");
  const sello = crypto.createHmac("sha256", secreto()).update(cuerpo).digest("base64url");
  return `${cuerpo}.${sello}`;
}

export function verificar<T extends { exp: number }>(valor: string | undefined): T | null {
  if (!valor) return null;
  const [cuerpo, sello] = valor.split(".");
  if (!cuerpo || !sello) return null;
  const esperado = crypto.createHmac("sha256", secreto()).update(cuerpo).digest();
  const recibido = Buffer.from(sello, "base64url");
  if (recibido.length !== esperado.length || !crypto.timingSafeEqual(recibido, esperado)) return null;
  try {
    const datos = JSON.parse(Buffer.from(cuerpo, "base64url").toString()) as T;
    if (typeof datos.exp !== "number" || datos.exp < Date.now()) return null;
    return datos;
  } catch {
    return null;
  }
}
