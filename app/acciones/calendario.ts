"use server";

import { revalidatePath } from "next/cache";
import { consultar } from "@/lib/auth/contexto";
import { fallo, type Resultado } from "@/lib/errores";
import { esFecha, TIPOS, type EventoForm } from "@/lib/calendario";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;
class ErrorDato extends Error {}

function manejar(e: unknown): { ok: false; error: string } {
  if (e instanceof ErrorDato) return { ok: false, error: e.message };
  return fallo(e);
}
function texto(v: unknown, max: number): string | null {
  const t = String(v ?? "").trim();
  if (t.length > max) throw new ErrorDato(`Usa como máximo ${max} letras.`);
  return t || null;
}

function validar(f: EventoForm) {
  const titulo = texto(f.titulo, 120);
  if (!titulo) throw new ErrorDato("Escribe qué es. Ej.: Entrega de pollo.");
  if (!TIPOS.some((t) => t.id === f.tipo)) throw new ErrorDato("Elige el tipo de evento.");
  if (!esFecha(f.fecha)) throw new ErrorDato("La fecha no es válida.");
  const todo = Boolean(f.todo_el_dia);
  let hora = "00:00";
  let fin: string | null = null;
  if (!todo) {
    if (!HORA.test(f.hora ?? "")) throw new ErrorDato("Pon la hora de inicio. Ej.: 09:30.");
    hora = f.hora;
    if (f.hora_fin) {
      if (!HORA.test(f.hora_fin)) throw new ErrorDato("La hora de fin no es válida.");
      if (f.hora_fin <= f.hora) throw new ErrorDato("La hora de fin debe ser después de la de inicio.");
      fin = f.hora_fin;
    }
  }
  const proveedor = f.proveedor_id ? String(f.proveedor_id) : null;
  if (proveedor && !UUID.test(proveedor)) throw new ErrorDato("El proveedor no es válido.");
  return { titulo, tipo: f.tipo, fecha: f.fecha, hora, fin, todo, proveedor, lugar: texto(f.lugar, 120), notas: texto(f.notas, 500) };
}

/** Crea o cambia un evento. La hora se interpreta en hora de Lima. */
export async function guardarEvento(f: EventoForm): Promise<Resultado> {
  try {
    const v = validar(f);
    const id = f.id ? String(f.id) : null;
    if (id && !UUID.test(id)) throw new ErrorDato("El evento no es válido.");
    await consultar((c, ctx) => {
      const params = [v.titulo, v.tipo, v.fecha, v.hora, v.fin, v.todo, v.proveedor, v.lugar, v.notas];
      const inicio = `($3::date + $4::time) at time zone 'America/Lima'`;
      const fin = `case when $5::text is null then null else ($3::date + $5::time) at time zone 'America/Lima' end`;
      return id
        ? c.q(
            `update eventos set titulo = $1, tipo = $2, inicio = ${inicio}, fin = ${fin}, todo_el_dia = $6,
                    proveedor_id = $7, lugar = $8, notas = $9
              where id = $10 and restaurante_id = $11 and activo`,
            [...params, id, ctx.restaurante.id],
          )
        : c.q(
            `insert into eventos (restaurante_id, titulo, tipo, inicio, fin, todo_el_dia, proveedor_id, lugar, notas)
             values ($10, $1, $2, ${inicio}, ${fin}, $6, $7, $8, $9)`,
            [...params, ctx.restaurante.id],
          );
    });
    revalidatePath("/calendario");
    return { ok: true, mensaje: id ? "Evento actualizado." : "Evento agendado." };
  } catch (e) {
    return manejar(e);
  }
}

/** Cancela un evento (no se borra: queda en la bitácora). */
export async function cancelarEvento(id: string): Promise<Resultado> {
  try {
    if (!UUID.test(String(id))) throw new ErrorDato("El evento no es válido.");
    await consultar((c, ctx) => c.q("update eventos set activo = false where id = $1 and restaurante_id = $2", [id, ctx.restaurante.id]));
    revalidatePath("/calendario");
    return { ok: true, mensaje: "Evento cancelado." };
  } catch (e) {
    return manejar(e);
  }
}
