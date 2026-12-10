/**
 * Motor único del servidor. Local: PGlite en .data/pglite (aplica migraciones pendientes al arrancar).
 * Nube: Supabase por DATABASE_URL. Nunca se importa desde un componente de cliente.
 */
import path from "node:path";
import { crearMotorPGlite, crearMotorPostgres, migrar, type Motor } from "./motor";

const g = globalThis as unknown as { __motorRestaurantes?: Promise<Motor> };

async function iniciar(): Promise<Motor> {
  const url = process.env.DATABASE_URL;
  if (url) return crearMotorPostgres(url);
  const dir = process.env.LOCAL_DB_DIR || path.join(process.cwd(), ".data", "pglite");
  const motor = await crearMotorPGlite(dir);
  await migrar(motor, { local: true });
  return motor;
}

export function obtenerMotor(): Promise<Motor> {
  if (!g.__motorRestaurantes) {
    g.__motorRestaurantes = iniciar().catch((e) => {
      g.__motorRestaurantes = undefined;
      throw e;
    });
  }
  return g.__motorRestaurantes;
}
