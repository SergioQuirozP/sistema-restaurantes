/**
 * Inicio de sesión con correo y contraseña.
 *  - Nube: Supabase Auth (signInWithPassword) y API de administración para crear usuarios.
 *  - Local: la misma tabla auth.users con contraseñas bcrypt (pgcrypto), en PGlite.
 * La clave de servicio solo se usa aquí, en el servidor.
 */
import { createClient } from "@supabase/supabase-js";
import type { Motor } from "@/lib/db/motor";
import { comoSistema } from "@/lib/db/motor";

export function modoSupabase(): boolean {
  return Boolean(process.env.DATABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_URL);
}

function clientePublico() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function clienteServicio() {
  const clave = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!clave) throw new Error("Falta SUPABASE_SERVICE_ROLE_KEY en el servidor.");
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, clave, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/** Devuelve el user_id si el correo y la contraseña son correctos; si no, null. */
export async function verificarCredenciales(motor: Motor, email: string, password: string): Promise<string | null> {
  const correo = email.trim().toLowerCase();
  if (!correo || !password) return null;
  if (modoSupabase()) {
    const { data, error } = await clientePublico().auth.signInWithPassword({ email: correo, password });
    if (error || !data.user) return null;
    return data.user.id;
  }
  const filas = await comoSistema(motor, (c) =>
    c.q<{ id: string }>(
      `select id from auth.users
        where lower(email) = $1 and encrypted_password = extensions.crypt($2, encrypted_password)`,
      [correo, password],
    ),
  );
  return filas[0]?.id ?? null;
}

export async function crearUsuarioAuth(motor: Motor, email: string, password: string): Promise<string> {
  const correo = email.trim().toLowerCase();
  if (modoSupabase()) {
    const { data, error } = await clienteServicio().auth.admin.createUser({
      email: correo,
      password,
      email_confirm: true,
    });
    if (error || !data.user) throw new Error(error?.message ?? "No se pudo crear el usuario.");
    return data.user.id;
  }
  const filas = await comoSistema(motor, (c) =>
    c.q<{ id: string }>(
      `insert into auth.users (email, encrypted_password, email_confirmed_at)
       values ($1, extensions.crypt($2, extensions.gen_salt('bf', 10)), now())
       on conflict (email) do update set encrypted_password = excluded.encrypted_password
       returning id`,
      [correo, password],
    ),
  );
  return filas[0].id;
}

export async function borrarUsuarioAuth(motor: Motor, id: string): Promise<void> {
  if (modoSupabase()) {
    const { error } = await clienteServicio().auth.admin.deleteUser(id);
    if (error) throw new Error(error.message);
    return;
  }
  await comoSistema(motor, (c) => c.q("delete from auth.users where id = $1", [id]));
}

export async function buscarUsuarioAuthPorEmail(motor: Motor, email: string): Promise<string | null> {
  const filas = await comoSistema(motor, (c) =>
    c.q<{ id: string }>("select id from auth.users where lower(email) = $1", [email.trim().toLowerCase()]),
  );
  return filas[0]?.id ?? null;
}
