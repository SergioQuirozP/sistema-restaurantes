/**
 * Tareas de base de datos.
 *   npm run db:reset          → (local) borra .data/pglite, aplica migraciones y siembra datos de ejemplo
 *   npm run db:migrar         → aplica migraciones pendientes (local o DATABASE_URL)
 *   npm run db:sembrar        → crea usuarios de ejemplo y siembra (local o DATABASE_URL)
 *   npm run limpiar-ejemplos  → borra todo dato con es_ejemplo = true (la bitácora se conserva)
 * Sin DATABASE_URL trabaja con PGlite en LOCAL_DB_DIR (por defecto .data/pglite).
 */
import fs from "node:fs";
import path from "node:path";
import { crearMotorPGlite, crearMotorPostgres, migrar, comoSistema, type Motor } from "../lib/db/motor";
import { borrarUsuarioAuth } from "../lib/auth/proveedor-auth";
import { sembrarEjemplos, textoCredenciales } from "../lib/datos/sembrar";

function cargarEnv() {
  for (const archivo of [".env.local", ".env"]) {
    if (!fs.existsSync(archivo)) continue;
    for (const linea of fs.readFileSync(archivo, "utf8").split(/\r?\n/)) {
      const m = linea.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
      if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
    }
  }
}

const dirLocal = () => process.env.LOCAL_DB_DIR || ".data/pglite";

async function abrir(): Promise<{ motor: Motor; local: boolean }> {
  if (process.env.DATABASE_URL) return { motor: await crearMotorPostgres(process.env.DATABASE_URL), local: false };
  return { motor: await crearMotorPGlite(dirLocal()), local: true };
}

async function sembrarYGuardar(motor: Motor) {
  const cred = await sembrarEjemplos(motor);
  fs.writeFileSync("CREDENCIALES-TEMPORALES.txt", textoCredenciales(cred), "utf8");
  console.log("Datos de ejemplo cargados. Credenciales en CREDENCIALES-TEMPORALES.txt (no se suben al repositorio).");
}

async function main() {
  cargarEnv();
  const orden = process.argv[2];
  if (orden === "reset") {
    if (process.env.DATABASE_URL) throw new Error("db:reset solo es para la base local. Para la nube usa db:migrar y db:sembrar.");
    fs.rmSync(path.resolve(dirLocal()), { recursive: true, force: true });
    const { motor } = await abrir();
    const aplicadas = await migrar(motor, { local: true });
    console.log("Migraciones aplicadas:", aplicadas.join(", "));
    await sembrarYGuardar(motor);
    await motor.cerrar();
    return;
  }
  if (orden === "migrar") {
    const { motor, local } = await abrir();
    const aplicadas = await migrar(motor, { local });
    console.log(aplicadas.length ? `Aplicadas: ${aplicadas.join(", ")}` : "No había migraciones pendientes.");
    await motor.cerrar();
    return;
  }
  if (orden === "sembrar") {
    const { motor } = await abrir();
    await sembrarYGuardar(motor);
    await motor.cerrar();
    return;
  }
  if (orden === "limpiar-ejemplos") {
    const { motor } = await abrir();
    const usuarios = await comoSistema(motor, (c) => c.q<{ user_id: string }>("select user_id from private.limpiar_ejemplos()"));
    for (const u of usuarios) await borrarUsuarioAuth(motor, u.user_id);
    console.log(`Datos de ejemplo borrados. Usuarios de ejemplo eliminados: ${usuarios.length}. La bitácora se conserva.`);
    await motor.cerrar();
    return;
  }
  console.log("Uso: tsx scripts/db.ts reset | migrar | sembrar | limpiar-ejemplos");
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
