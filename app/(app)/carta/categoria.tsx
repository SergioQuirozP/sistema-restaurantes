"use client";

import { useState, useTransition } from "react";
import { guardarCategoria } from "@/app/acciones/carta";
import { Aviso, Boton, Campo, Entrada, Tarjeta } from "@/components/ui";

export function NuevaCategoria({ categorias }: { categorias: { id: string; nombre: string }[] }) {
  const [nombre, setNombre] = useState("");
  const [mensaje, setMensaje] = useState<{ tono: "bien" | "mal"; texto: string } | null>(null);
  const [pendiente, iniciar] = useTransition();
  return (
    <Tarjeta>
      <h2 className="text-[22px] font-bold">Categorías</h2>
      <p className="mt-1 text-tinta-2">Agrupan la carta en la caja y en el celular del mozo. Ej.: Broaster, Hamburguesas, Bebidas.</p>
      <p className="mt-3 flex flex-wrap gap-2">
        {categorias.map((c) => (
          <span key={c.id} className="rounded-full bg-white/80 px-4 py-2 font-semibold">
            {c.nombre}
          </span>
        ))}
      </p>
      <form
        className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-end"
        onSubmit={(e) => {
          e.preventDefault();
          iniciar(async () => {
            const r = await guardarCategoria(null, nombre, String(categorias.length + 1));
            setMensaje(r.ok ? { tono: "bien", texto: r.mensaje ?? "Listo." } : { tono: "mal", texto: r.error });
            if (r.ok) setNombre("");
          });
        }}
      >
        <Campo etiqueta="Nueva categoría" htmlFor="cat-nueva" className="flex-1">
          <Entrada id="cat-nueva" value={nombre} onChange={(e) => setNombre(e.target.value)} maxLength={60} placeholder="Ej.: Postres" />
        </Campo>
        <Boton type="submit" variante="suave" disabled={pendiente || !nombre.trim()}>
          Agregar categoría
        </Boton>
      </form>
      {mensaje && <div className="mt-3"><Aviso tono={mensaje.tono}>{mensaje.texto}</Aviso></div>}
    </Tarjeta>
  );
}
