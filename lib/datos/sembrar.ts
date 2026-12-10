import crypto from "node:crypto";
import { comoSistema, leerSemilla, type Motor } from "@/lib/db/motor";
import { crearUsuarioAuth, borrarUsuarioAuth, buscarUsuarioAuthPorEmail } from "@/lib/auth/proveedor-auth";
import { USUARIOS_EJEMPLO } from "./usuarios-ejemplo";

export interface CredencialEjemplo {
  clave: string;
  email: string;
  nombre: string;
  rol: string;
  password: string;
  pin: string;
  userId: string;
}

/** Crea los usuarios de ejemplo (contraseña aleatoria) y carga supabase/seed/seed.sql. */
export async function sembrarEjemplos(motor: Motor): Promise<CredencialEjemplo[]> {
  const credenciales: CredencialEjemplo[] = [];
  for (const u of USUARIOS_EJEMPLO) {
    const existente = await buscarUsuarioAuthPorEmail(motor, u.email);
    if (existente) await borrarUsuarioAuth(motor, existente);
    const password = crypto.randomBytes(12).toString("base64url");
    const userId = await crearUsuarioAuth(motor, u.email, password);
    credenciales.push({ ...u, password, userId });
  }
  const semilla = leerSemilla();
  await comoSistema(motor, (c) => c.exec(semilla));
  return credenciales;
}

export function textoCredenciales(cred: CredencialEjemplo[]): string {
  return [
    "CREDENCIALES TEMPORALES · Sistema Restaurantes (datos de ejemplo)",
    `Generadas: ${new Date().toISOString()}`,
    "No compartas este archivo. Está en .gitignore.",
    "",
    ...cred.map(
      (u) => `${u.rol.padEnd(8)} ${u.nombre.padEnd(16)} correo: ${u.email.padEnd(32)} contraseña: ${u.password}  PIN: ${u.pin}`,
    ),
    "",
  ].join("\n");
}
