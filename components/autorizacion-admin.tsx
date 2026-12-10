"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { autorizarConPinAdmin } from "@/app/acciones/sesion";
import { TecladoPin } from "./teclado-pin";
import { Boton } from "./ui";

export interface Autorizacion {
  nombre: string;
  usuarioRestauranteId: string;
}

/**
 * Patrón "autorización del admin": la acción se detiene hasta que un admin pone su PIN
 * en este mismo equipo. Devuelve quién autorizó (o null si se canceló).
 *
 *   const { pedir, dialogo } = useAutorizacionAdmin();
 *   const quien = await pedir("Descuento de 10 % en la mesa 4");
 *   if (quien) aplicarDescuento({ autorizadoPor: quien.usuarioRestauranteId });
 */
export function useAutorizacionAdmin() {
  const [accion, setAccion] = useState<string | null>(null);
  const resolver = useRef<((a: Autorizacion | null) => void) | null>(null);

  const pedir = useCallback((descripcion: string) => {
    setAccion(descripcion);
    return new Promise<Autorizacion | null>((res) => {
      resolver.current = res;
    });
  }, []);

  const cerrar = useCallback((a: Autorizacion | null) => {
    resolver.current?.(a);
    resolver.current = null;
    setAccion(null);
  }, []);

  const dialogo = accion ? <DialogoAutorizacion accion={accion} onFin={cerrar} /> : null;
  return { pedir, dialogo };
}

function DialogoAutorizacion({ accion, onFin }: { accion: string; onFin: (a: Autorizacion | null) => void }) {
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const cancelar = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    cancelar.current?.focus();
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onFin(null);
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [onFin]);

  async function probar(pin: string) {
    setOcupado(true);
    setError(null);
    const r = await autorizarConPinAdmin(pin, accion);
    setOcupado(false);
    if (r.ok) {
      onFin({ nombre: r.nombre, usuarioRestauranteId: r.usuarioRestauranteId });
      return true;
    }
    setError(r.mensaje);
    return false;
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center p-3 sm:items-center" role="dialog" aria-modal="true" aria-labelledby="titulo-autorizacion">
      <div className="velo absolute inset-0 bg-tinta/30" onClick={() => onFin(null)} />
      <div className="hoja vidrio-fuerte relative flex w-full max-w-md flex-col items-center gap-5 rounded-[32px] p-6 sm:p-8">
        <div className="text-center">
          <h2 id="titulo-autorizacion" className="text-[26px] font-bold tracking-[-0.02em]">
            Necesita autorización del admin
          </h2>
          <p className="mt-2 text-tinta-2">
            Para seguir con <strong className="text-tinta">{accion}</strong>, un admin debe poner su PIN en este equipo.
          </p>
        </div>
        <TecladoPin onCompleto={probar} ocupado={ocupado} error={error} etiqueta="PIN del admin" />
        <Boton ref={cancelar} variante="secundario" className="w-full" onClick={() => onFin(null)}>
          Cancelar
        </Boton>
      </div>
    </div>
  );
}
