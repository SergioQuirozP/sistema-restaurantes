"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { borrarDatosEjemplo } from "@/app/acciones/carta";

/**
 * Una sola barra discreta arriba mientras el local tenga datos de ejemplo.
 * Reemplaza la etiqueta "Dato de ejemplo" que antes salía en cada fila.
 */
export function BarraEjemplo({ puedeBorrar }: { puedeBorrar: boolean }) {
  const [confirmando, setConfirmando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pendiente, iniciar] = useTransition();
  const router = useRouter();

  function borrar() {
    setError(null);
    iniciar(async () => {
      const r = await borrarDatosEjemplo();
      if (r.ok) {
        setConfirmando(false);
        router.refresh();
      } else setError(r.error);
    });
  }

  return (
    <div role="status" className="mb-5 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-[22px] border border-atento/25 bg-atento-suave/70 px-4 py-2.5 text-[15px] sm:px-5">
      <p className="min-w-0 text-tinta-2">
        <span className="font-semibold text-tinta">Estás viendo datos de ejemplo.</span> Bórralos cuando quieras cargar tu carta real.
      </p>
      {puedeBorrar && (
        <div className="flex flex-wrap items-center gap-2">
          {confirmando ? (
            <>
              <span className="font-semibold text-tinta">Se borra la carta y la despensa de ejemplo. ¿Seguro?</span>
              <button
                type="button"
                onClick={borrar}
                disabled={pendiente}
                className="presionable min-h-11 rounded-full bg-mal px-4 font-semibold text-white disabled:opacity-60"
              >
                {pendiente ? "Borrando…" : "Sí, borrar"}
              </button>
              <button type="button" onClick={() => setConfirmando(false)} disabled={pendiente} className="presionable min-h-11 rounded-full px-4 font-semibold text-tinta-2 hover:bg-white/70">
                No
              </button>
            </>
          ) : (
            <button type="button" onClick={() => setConfirmando(true)} className="presionable min-h-11 rounded-full bg-white/85 px-4 font-semibold text-tinta hover:bg-white">
              Borrar datos de ejemplo
            </button>
          )}
        </div>
      )}
      {error && (
        <p role="alert" className="w-full font-semibold text-mal">
          {error}
        </p>
      )}
    </div>
  );
}
