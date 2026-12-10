"use client";

import { useState, useTransition } from "react";
import type { DefCampo } from "@/lib/config/tablas";
import { guardarRestaurante, guardarUmbrales } from "@/app/acciones/configuracion";
import { CampoDinamico, type ValorForm } from "@/components/campo-dinamico";
import { Aviso, Boton, cx } from "@/components/ui";

/** Formulario de un solo registro (datos del local o umbrales). */
export function FormUnico({
  tipo,
  campos,
  valores,
  puedeEditar,
}: {
  tipo: "restaurante" | "umbrales";
  campos: DefCampo[];
  valores: Record<string, string | number | boolean | null>;
  puedeEditar: boolean;
}) {
  const inicial = Object.fromEntries(
    campos.map((c) => {
      const v = valores[c.campo];
      if (c.tipo === "bool") return [c.campo, v === true];
      if (c.tipo === "hora" && typeof v === "string") return [c.campo, v.slice(0, 5)];
      return [c.campo, v === null || v === undefined ? "" : String(v)];
    }),
  ) as Record<string, ValorForm>;
  const [form, setForm] = useState(inicial);
  const [mensaje, setMensaje] = useState<{ tono: "bien" | "mal"; texto: string } | null>(null);
  const [pendiente, iniciar] = useTransition();
  const cambiado = JSON.stringify(form) !== JSON.stringify(inicial);

  return (
    <form
      className="flex flex-col gap-6"
      onSubmit={(e) => {
        e.preventDefault();
        iniciar(async () => {
          const r = tipo === "restaurante" ? await guardarRestaurante(form) : await guardarUmbrales(form);
          setMensaje(r.ok ? { tono: "bien", texto: r.mensaje ?? "Guardado." } : { tono: "mal", texto: r.error });
        });
      }}
    >
      <div className="grid gap-5 md:grid-cols-2">
        {campos.map((c) => (
          <div key={c.campo} className={cx(c.tipo === "bool" && "md:col-span-2")}>
            <CampoDinamico id={`${tipo}-${c.campo}`} def={c} valor={form[c.campo]} deshabilitado={!puedeEditar} onCambio={(v) => setForm((f) => ({ ...f, [c.campo]: v }))} />
          </div>
        ))}
      </div>
      {mensaje && <Aviso tono={mensaje.tono}>{mensaje.texto}</Aviso>}
      {puedeEditar && (
        <div className="flex flex-wrap gap-3">
          <Boton type="submit" disabled={pendiente || !cambiado}>
            {pendiente ? "Guardando…" : "Guardar cambios"}
          </Boton>
          {cambiado && (
            <Boton variante="fantasma" onClick={() => setForm(inicial)}>
              Deshacer
            </Boton>
          )}
        </div>
      )}
    </form>
  );
}
