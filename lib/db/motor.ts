/**
 * Motor de base de datos con una sola interfaz para dos destinos:
 *  - PGlite (Postgres embebido) en desarrollo local, guardado en .data/pglite.
 *  - Postgres de Supabase (postgres.js) en la nube, por DATABASE_URL (solo servidor).
 * En ambos casos las consultas del usuario corren con el rol "authenticated" y su
 * user_id en request.jwt.claims, así que las políticas RLS son la única barrera real.
 */
import fs from "node:fs";
import path from "node:path";

export type Fila = Record<string, unknown>;

export interface Consultor {
  q<T = Fila>(texto: string, params?: unknown[]): Promise<T[]>;
  exec(texto: string): Promise<void>;
}

export interface Motor {
  tipo: "pglite" | "postgres";
  transaccion<T>(fn: (c: Consultor) => Promise<T>): Promise<T>;
  /** Una sola consulta sin transacción ni RLS (una ida y vuelta). Solo para lecturas del sistema. */
  consulta<T = Fila>(texto: string, params?: unknown[]): Promise<T[]>;
  exec(texto: string): Promise<void>;
  cerrar(): Promise<void>;
}

/**
 * Medición opcional (solo diagnóstico local): con SR_MEDIR_SQL=ruta, anota cada ida y vuelta
 * a la base (inicio de transacción, consultas y cierre) en ese archivo. Nunca anota parámetros.
 */
const ARCHIVO_MEDICION = process.env.SR_MEDIR_SQL;
function anotar(tipo: string, ms: number, texto = "") {
  if (!ARCHIVO_MEDICION) return;
  fs.appendFileSync(ARCHIVO_MEDICION, `${Date.now()}\t${tipo}\t${ms.toFixed(1)}\t${texto.replace(/\s+/g, " ").slice(0, 90)}\n`);
}
async function medido<T>(tipo: string, texto: string, fn: () => Promise<T>): Promise<T> {
  if (!ARCHIVO_MEDICION) return fn();
  const t = performance.now();
  try {
    return await fn();
  } finally {
    anotar(tipo, performance.now() - t, texto);
  }
}

const OID_NUMERIC = 1700;
const OID_DATE = 1082;
const OID_INT8 = 20;

export async function crearMotorPGlite(dir?: string): Promise<Motor> {
  const { PGlite } = await import("@electric-sql/pglite");
  const { pgcrypto } = await import("@electric-sql/pglite/contrib/pgcrypto");
  if (dir) fs.mkdirSync(path.resolve(dir), { recursive: true });
  // Ojo: con dataDir undefined PGlite no carga extensiones; "memory://" sí.
  const db = new PGlite(dir ? path.resolve(dir) : "memory://", {
    extensions: { pgcrypto },
    parsers: {
      [OID_NUMERIC]: (v: string) => v,
      [OID_DATE]: (v: string) => v,
      [OID_INT8]: (v: string) => v,
    },
  });
  await db.waitReady;
  return {
    tipo: "pglite",
    async transaccion(fn) {
      return medido("tx", "", () =>
        db.transaction(async (tx) =>
          fn({
            async q(texto, params) {
              const r = await medido("q", texto, () => tx.query(texto, params as unknown[]));
              return r.rows as never[];
            },
            async exec(texto) {
              await medido("q", texto, () => tx.exec(texto));
            },
          }),
        ),
      );
    },
    async consulta(texto, params) {
      const r = await medido("q1", texto, () => db.query(texto, params as unknown[]));
      return r.rows as never[];
    },
    async exec(texto) {
      await db.exec(texto);
    },
    async cerrar() {
      await db.close();
    },
  };
}

export async function crearMotorPostgres(url: string): Promise<Motor> {
  const postgres = (await import("postgres")).default;
  const sql = postgres(url, {
    prepare: false, // compatible con el pooler de Supabase en modo transacción
    max: 5,
    idle_timeout: 20,
    types: {
      numeric: { to: OID_NUMERIC, from: [OID_NUMERIC], serialize: (x: unknown) => String(x), parse: (x: string) => x },
      date: { to: OID_DATE, from: [OID_DATE], serialize: (x: unknown) => String(x), parse: (x: string) => x },
    },
  });
  return {
    tipo: "postgres",
    async transaccion(fn) {
      return medido("tx", "", async () =>
        (await sql.begin(async (tx) =>
          fn({
            async q(texto, params) {
              const r = await medido("q", texto, () => tx.unsafe(texto, (params ?? []) as never[]));
              return [...r] as never[];
            },
            async exec(texto) {
              await medido("q", texto, () => tx.unsafe(texto));
            },
          }),
        )) as never,
      );
    },
    async consulta(texto, params) {
      const r = await medido("q1", texto, () => sql.unsafe(texto, (params ?? []) as never[]));
      return [...r] as never[];
    },
    async exec(texto) {
      await sql.unsafe(texto);
    },
    async cerrar() {
      await sql.end();
    },
  };
}

export interface ContextoUsuario {
  userId: string;
  motivo?: string | null;
  dispositivo?: string | null;
  origenCosto?: "manual" | "importacion" | "compra";
}

/** Ejecuta fn como el usuario indicado: rol authenticated + claims, igual que la API de Supabase. */
export function comoUsuario<T>(motor: Motor, ctx: ContextoUsuario, fn: (c: Consultor) => Promise<T>): Promise<T> {
  return motor.transaccion(async (c) => {
    // Un solo comando fija claims y rol (set_config('role') equivale a SET LOCAL ROLE).
    const preparar = c.q(
      `select set_config('request.jwt.claims', $1, true),
              set_config('app.motivo', $2, true),
              set_config('app.dispositivo', $3, true),
              set_config('app.origen_costo', $4, true),
              set_config('role', 'authenticated', true)`,
      [
        JSON.stringify({ sub: ctx.userId, role: "authenticated" }),
        ctx.motivo ?? "",
        ctx.dispositivo ?? "",
        ctx.origenCosto ?? "manual",
      ],
    );
    if (motor.tipo === "pglite") {
      await preparar;
      return fn(c);
    }
    // Postgres: la conexión de la transacción ejecuta en orden; se envía todo junto (pipeline)
    // y la preparación siempre corre antes que la primera consulta de fn.
    const [, r] = await Promise.all([preparar, fn(c)]);
    return r;
  });
}

/** Ejecuta fn con privilegios del sistema (sin RLS). Solo para semillas, inicio de sesión y administración. */
export function comoSistema<T>(motor: Motor, fn: (c: Consultor) => Promise<T>): Promise<T> {
  return motor.transaccion(fn);
}

const RAIZ = process.cwd();

export function archivosMigracion(): string[] {
  const dir = path.join(RAIZ, "supabase", "migrations");
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith(".sql"))
    .sort()
    .map((f) => path.join(dir, f));
}

/** Aplica la compatibilidad local (solo PGlite) y las migraciones pendientes, en orden. */
export async function migrar(motor: Motor, opciones: { local: boolean }): Promise<string[]> {
  if (opciones.local) {
    await motor.exec(fs.readFileSync(path.join(RAIZ, "supabase", "local", "00_supabase_shim.sql"), "utf8"));
  }
  await motor.exec(`create schema if not exists supabase_migrations;
    create table if not exists supabase_migrations.schema_migrations (version text primary key, name text, statements text[]);`);
  const aplicadas: string[] = [];
  for (const archivo of archivosMigracion()) {
    const base = path.basename(archivo, ".sql");
    const [version, ...resto] = base.split("_");
    const ya = await motor.transaccion((c) =>
      c.q<{ version: string }>("select version from supabase_migrations.schema_migrations where version = $1", [version]),
    );
    if (ya.length) continue;
    const sql = fs.readFileSync(archivo, "utf8");
    await motor.transaccion(async (c) => {
      await c.exec(sql);
      await c.q("insert into supabase_migrations.schema_migrations (version, name) values ($1, $2)", [
        version,
        resto.join("_"),
      ]);
    });
    aplicadas.push(base);
  }
  return aplicadas;
}

export function leerSemilla(): string {
  return fs.readFileSync(path.join(RAIZ, "supabase", "seed", "seed.sql"), "utf8");
}
