/** Traduce errores de la base a mensajes claros en español, sin filtrar detalles internos. */
export type Resultado<T = undefined> = { ok: true; datos?: T; mensaje?: string } | { ok: false; error: string };

interface ErrorPg {
  code?: string;
  message?: string;
  constraint?: string;
}

export function mensajeDeError(e: unknown): string {
  const err = (e ?? {}) as ErrorPg;
  const msg = err.message ?? "";
  switch (err.code) {
    case "42501":
      return /^(Solo|No tienes|Para anular|El PIN)/.test(msg) ? msg : "No tienes permiso para hacer esto. Pídeselo al admin.";
    case "23505":
      return "Ya existe uno con ese nombre. Usa otro nombre o edita el que ya está.";
    case "23503":
      return "Ese dato está relacionado con algo que no existe o es de otro restaurante.";
    case "23502":
      return "Falta completar un dato obligatorio.";
    case "22003":
      return "El número es demasiado grande.";
    case "22P02":
      return "Uno de los datos no tiene el formato correcto.";
    case "23514":
    case "22023":
    case "P0001":
    case "P0002":
      return msg || "Revisa los datos.";
    default:
      if (/row-level security/i.test(msg)) return "No tienes permiso para hacer esto. Pídeselo al admin.";
      if (/check constraint/i.test(msg)) return "Algún dato está fuera de lo permitido. Revisa los números.";
      console.error(e);
      return "Algo salió mal. Intenta de nuevo; si sigue pasando, avisa a soporte de Luvio.";
  }
}

export function fallo(e: unknown): { ok: false; error: string } {
  return { ok: false, error: mensajeDeError(e) };
}
