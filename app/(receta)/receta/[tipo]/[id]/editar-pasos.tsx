"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { guardarPreparacion } from "@/app/acciones/receta";

export function BotonesHoja() {
  return (
    <div className="no-imprimir mt-8 flex gap-2">
      <button type="button" onClick={() => window.print()} className="presionable min-h-12 flex-1 rounded-full bg-luvio px-4 font-semibold text-white">
        Imprimir ficha
      </button>
      <button type="button" onClick={() => window.close()} className="presionable min-h-12 flex-1 rounded-full bg-cielo px-4 font-semibold text-tinta">
        Cerrar
      </button>
    </div>
  );
}

/** Solo en pantalla: el admin escribe los pasos (uno por línea) antes de imprimir. */
export function EditarPasos({ tipo, id, inicial }: { tipo: "plato" | "subreceta"; id: string; inicial: string }) {
  const router = useRouter();
  const [texto, setTexto] = useState(inicial);
  const [aviso, setAviso] = useState<string | null>(null);
  const [pendiente, iniciar] = useTransition();
  return (
    <form
      className="no-imprimir mt-6 flex flex-col gap-2 rounded-[18px] bg-cielo/60 p-4"
      onSubmit={(e) => {
        e.preventDefault();
        setAviso(null);
        iniciar(async () => {
          const r = await guardarPreparacion(tipo, id, texto);
          setAviso(r.ok ? "Listo: pasos guardados." : r.error);
          router.refresh();
        });
      }}
    >
      <label htmlFor="pasos" className="font-semibold">
        Pasos de preparación <span className="font-normal text-tinta-2">(uno por línea; solo lo ve el admin en pantalla)</span>
      </label>
      <textarea
        id="pasos"
        rows={6}
        maxLength={2000}
        value={texto}
        onChange={(e) => setTexto(e.target.value)}
        placeholder={"Ej.:\nFreír las papas a 170 °C por 6 minutos.\nEscurrir y salar al momento.\nServir con la salsa aparte."}
        className="rounded-[14px] border border-cielo-2 bg-white p-3 text-[16px]"
      />
      <div className="flex items-center gap-3">
        <button type="submit" disabled={pendiente} className="presionable min-h-11 rounded-full bg-luvio px-5 font-semibold text-white">
          {pendiente ? "Guardando…" : "Guardar pasos"}
        </button>
        {aviso && <p className="text-[15px]" role="status">{aviso}</p>}
      </div>
    </form>
  );
}