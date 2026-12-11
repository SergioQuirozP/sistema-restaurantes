"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { PlayCircle } from "lucide-react";
import { borrarDatosEjemplo } from "@/app/acciones/carta";
import { quitarSimulacion, simularDia } from "@/app/acciones/mostrador";

/**
 * Una sola barra discreta arriba mientras el local tenga datos de ejemplo.
 * Reemplaza la etiqueta "Dato de ejemplo" que antes salía en cada fila.
 */
export function BarraEjemplo({ puedeBorrar, simulando = false }: { puedeBorrar: boolean; simulando?: boolean }) {
  const [confirmando, setConfirmando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [listo, setListo] = useState<string | null>(null);
  const [ocupado, iniciarSimulacion] = useTransition();
  const [pendiente, iniciar] = useTransition();
  const router = useRouter();

  function simular() {
    setError(null);
    setListo(null);
    iniciarSimulacion(async () => {
      const r = await simularDia();
      if (r.ok) {
        setListo(r.mensaje ?? "Día simulado.");
        router.refresh();
      } else setError(r.error);
    });
  }

  function quitar() {
    setError(null);
    setListo(null);
    iniciarSimulacion(async () => {
      const r = await quitarSimulacion();
      if (r.ok) router.refresh();
      else setError(r.error);
    });
  }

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
    <div role="status" className="mb-5 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-[22px] border border-atento/25 bg-atento-suave/70 px-4 py-2.5 text-[16px] sm:px-5">
      <p className="min-w-0 text-tinta-2">
        <span className="font-semibold text-tinta">Estás viendo datos de ejemplo.</span> Bórralos cuando quieras cargar tu carta real.
      </p>
      {puedeBorrar && (
        <div className="flex flex-wrap items-center gap-2">
          {confirmando ? (
            <>
              <span className="font-semibold text-tinta">Se borra la carta, la despensa y las ventas de ejemplo. ¿Seguro?</span>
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
            <>
              <button
                type="button"
                onClick={simular}
                disabled={ocupado}
                className="presionable inline-flex min-h-11 items-center gap-2 rounded-full bg-luvio px-4 font-semibold text-white hover:bg-luvio-hondo disabled:opacity-60"
              >
                <PlayCircle aria-hidden className="size-5" /> {ocupado ? "Un momento…" : simulando ? "Simular de nuevo" : "Simular día en operación"}
              </button>
              {simulando && (
                <button type="button" onClick={quitar} disabled={ocupado} className="presionable min-h-11 rounded-full bg-white/85 px-4 font-semibold text-tinta hover:bg-white disabled:opacity-60">
                  Quitar simulación
                </button>
              )}
              <button type="button" onClick={() => setConfirmando(true)} className="presionable min-h-11 rounded-full bg-white/85 px-4 font-semibold text-tinta hover:bg-white">
                Borrar datos de ejemplo
              </button>
            </>
          )}
        </div>
      )}
      {listo && (
        <p role="status" className="w-full font-semibold text-bien">
          {listo} Mira el Inicio, la Caja y la Cocina.
        </p>
      )}
      {error && (
        <p role="alert" className="w-full font-semibold text-mal">
          {error}
        </p>
      )}
    </div>
  );
}
