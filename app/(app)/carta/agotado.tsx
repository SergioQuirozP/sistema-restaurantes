"use client";

import { useOptimistic, useTransition } from "react";
import { cambiarAgotado } from "@/app/acciones/carta";
import { cx } from "@/components/ui";

export function InterruptorAgotado({ productoId, agotado, nombre }: { productoId: string; agotado: boolean; nombre: string }) {
  const [valor, setValor] = useOptimistic(agotado);
  const [pendiente, iniciar] = useTransition();
  return (
    <button
      type="button"
      role="switch"
      aria-checked={valor}
      aria-label={`${nombre}: ${valor ? "agotado" : "disponible"}`}
      disabled={pendiente}
      onClick={() =>
        iniciar(async () => {
          setValor(!valor);
          await cambiarAgotado(productoId, !valor);
        })
      }
      className={cx(
        "presionable inline-flex min-h-12 items-center gap-3 self-start rounded-full px-4 font-semibold",
        valor ? "bg-mal-suave text-mal" : "bg-bien-suave text-bien",
      )}
    >
      <span aria-hidden className={cx("relative h-6 w-10 rounded-full transition-colors", valor ? "bg-mal" : "bg-bien")}>
        <span className={cx("absolute top-1 size-4 rounded-full bg-white transition-transform duration-200", valor ? "translate-x-5" : "translate-x-1")} />
      </span>
      {valor ? "Agotado" : "Disponible"}
    </button>
  );
}
