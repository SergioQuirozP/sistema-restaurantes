import { crearMotorPGlite, migrar, comoSistema, comoUsuario, type Motor, type Consultor } from "@/lib/db/motor";
import { sembrarEjemplos, type CredencialEjemplo } from "@/lib/datos/sembrar";

export interface BDPrueba {
  motor: Motor;
  cred: Record<string, CredencialEjemplo>;
  como<T>(clave: string, fn: (c: Consultor) => Promise<T>, motivo?: string): Promise<T>;
  sistema<T>(fn: (c: Consultor) => Promise<T>): Promise<T>;
  urId(clave: string, restauranteId?: string): Promise<string>;
}

/** Base de datos nueva en memoria: migraciones desde cero + datos de ejemplo. */
export async function crearBDPrueba(): Promise<BDPrueba> {
  const motor = await crearMotorPGlite();
  await migrar(motor, { local: true });
  const lista = await sembrarEjemplos(motor);
  const cred = Object.fromEntries(lista.map((c) => [c.clave, c]));
  return {
    motor,
    cred,
    como: (clave, fn, motivo) => comoUsuario(motor, { userId: cred[clave].userId, motivo }, fn),
    sistema: (fn) => comoSistema(motor, fn),
    async urId(clave, restauranteId = "11111111-1111-4111-8111-111111111111") {
      const filas = await comoSistema(motor, (c) =>
        c.q<{ id: string }>("select id from usuarios_restaurante where user_id = $1 and restaurante_id = $2", [
          cred[clave].userId,
          restauranteId,
        ]),
      );
      return filas[0].id;
    },
  };
}

/** Espera que la promesa falle y devuelve el mensaje. */
export async function fallaCon(p: Promise<unknown>): Promise<string> {
  try {
    await p;
  } catch (e) {
    return e instanceof Error ? e.message : String(e);
  }
  throw new Error("Se esperaba un error y no lo hubo.");
}
