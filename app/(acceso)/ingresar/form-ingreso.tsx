"use client";

import { useActionState } from "react";
import { ingresar, type EstadoIngreso } from "@/app/acciones/sesion";
import { Campo, Entrada, claseBoton } from "@/components/ui";

export default function FormIngreso() {
  const [estado, accion, cargando] = useActionState<EstadoIngreso, FormData>(ingresar, {});
  return (
    <form action={accion} className="flex flex-col gap-5" noValidate>
      <h2 className="text-[26px] font-bold tracking-[-0.02em]">Ingresar</h2>
      <Campo etiqueta="Correo" htmlFor="correo" ayuda="El correo del restaurante o el tuyo. Ej.: caja@turestaurante.pe">
        <Entrada id="correo" name="correo" type="email" autoComplete="username" inputMode="email" required defaultValue={estado.correo} />
      </Campo>
      <Campo etiqueta="Contraseña" htmlFor="clave" ayuda="Te la dio el admin o soporte de Luvio.">
        <Entrada id="clave" name="clave" type="password" autoComplete="current-password" required />
      </Campo>
      {estado.error && (
        <p role="alert" className="rounded-[18px] bg-mal-suave px-4 py-3 font-semibold text-mal">
          {estado.error}
        </p>
      )}
      <button type="submit" disabled={cargando} className={claseBoton("principal", "w-full text-[18px]")}>
        {cargando ? "Revisando…" : "Ingresar"}
      </button>
    </form>
  );
}
