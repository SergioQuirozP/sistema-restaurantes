"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { cambiarActivoCarta } from "@/app/acciones/carta";
import { Boton } from "./ui";

/** Desactivar / reactivar con confirmación en dos pasos (no se borra nada). */
export function BotonActivo({ tabla, id, activo }: { tabla: "insumos" | "subrecetas" | "productos" | "categorias_carta"; id: string; activo: boolean }) {
  const [confirmar, setConfirmar] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pendiente, iniciar] = useTransition();
  const router = useRouter();

  function ejecutar() {
    iniciar(async () => {
      const r = await cambiarActivoCarta(tabla, id, !activo);
      if (!r.ok) return setError(r.error);
      setConfirmar(false);
      router.refresh();
    });
  }

  if (activo && confirmar) {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[15px] text-tinta-2">Dejará de aparecer en listas y recetas nuevas.</span>
        <Boton variante="peligro" onClick={ejecutar} disabled={pendiente}>
          Sí, desactivar
        </Boton>
        <Boton variante="fantasma" onClick={() => setConfirmar(false)}>
          Cancelar
        </Boton>
        {error && <span role="alert" className="text-mal">{error}</span>}
      </div>
    );
  }
  return (
    <>
      <Boton variante="secundario" onClick={() => (activo ? setConfirmar(true) : ejecutar())} disabled={pendiente}>
        {activo ? "Desactivar" : "Reactivar"}
      </Boton>
      {error && <span role="alert" className="text-mal">{error}</span>}
    </>
  );
}
