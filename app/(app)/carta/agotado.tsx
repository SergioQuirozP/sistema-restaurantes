"use client";

import { useOptimistic, useTransition } from "react";
import { cambiarAgotado } from "@/app/acciones/carta";
import { cx } from "@/components/ui";

export function InterruptorAgotado({ productoId, agotado, nombre, compacto = false }: { productoId: string; agotado: boolean; nombre: string; compacto?: boolean }) {
  const [valor, setValor] = useOptimistic(agotado);
  const [pendiente, iniciar] = useTransition();
  return (
    <button
      type="button"
      role="switch"
      aria-checked={!valor}
      aria-label={`${nombre}: ${valor ? "agotado" : "disponible"}`}
      disabled={pendiente}
      onClick={() =>
        iniciar(async () => {
          setValor(!valor);
          await cambiarAgotado(productoId, !valor);
        })
      }
      className={cx(
        "presionable inline-flex items-center self-start rounded-full font-semibold",
        compacto ? "min-h-11 gap-2.5 px-3 text-[15px]" : "min-h-12 gap-3 px-4",
        valor ? "bg-mal-suave text-mal" : "bg-bien-suave text-bien",
      )}
    >
      <span aria-hidden className={cx("relative h-6 w-10 shrink-0 rounded-full transition-colors", valor ? "bg-mal" : "bg-bien")}>
        <span className={cx("absolute top-1 left-0 size-4 rounded-full bg-white transition-transform duration-200", valor ? "translate-x-1" : "translate-x-5")} />
      </span>
      {valor ? "Agotado" : "Disponible"}
    </button>
  );
}
