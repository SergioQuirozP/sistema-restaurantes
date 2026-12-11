"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { guardarSubreceta, type SubrecetaForm } from "@/app/acciones/carta";
import { EditorReceta, costoLinea, type Componente, type UnidadSimple } from "@/components/editor-receta";
import { Aviso, Boton, Campo, Entrada, Selector } from "@/components/ui";
import { costoPorUnidadGrande, exacto } from "@/lib/formato";
import { ConExacto } from "@/components/numero";

export function FormSubreceta({
  id,
  inicial,
  componentes,
  unidades,
  puedeEditar,
}: {
  id: string | null;
  inicial: SubrecetaForm;
  componentes: Componente[];
  unidades: UnidadSimple[];
  puedeEditar: boolean;
}) {
  const [f, setF] = useState(inicial);
  const [motivo, setMotivo] = useState("");
  const [mensaje, setMensaje] = useState<{ tono: "bien" | "mal"; texto: string } | null>(null);
  const [pendiente, iniciar] = useTransition();
  const router = useRouter();
  const cambiado = JSON.stringify(f) !== JSON.stringify(inicial);
  const total = f.items.reduce((s, it) => s + (costoLinea(it, componentes.find((c) => c.id === it.id && c.tipo === it.tipo), unidades) ?? 0), 0);
  const rinde = Number(String(f.rendimiento_cantidad).replace(",", "."));
  const porUnidad = rinde > 0 ? total / rinde : null;

  function guardar(e: React.FormEvent) {
    e.preventDefault();
    iniciar(async () => {
      const r = await guardarSubreceta(id, f, motivo);
      if (!r.ok) return setMensaje({ tono: "mal", texto: r.error });
      setMensaje({ tono: "bien", texto: r.mensaje ?? "Guardado." });
      setMotivo("");
      if (!id && r.datos) router.push(`/subrecetas/${r.datos.id}`);
      else router.refresh();
    });
  }

  return (
    <form onSubmit={guardar} className="flex flex-col gap-6">
      <div className="grid gap-5 md:grid-cols-[2fr_1fr_1fr]">
        <Campo etiqueta="Nombre" htmlFor="s-nombre" ayuda="Ej.: Salsa de la casa">
          <Entrada id="s-nombre" value={f.nombre} onChange={(e) => setF({ ...f, nombre: e.target.value })} maxLength={120} disabled={!puedeEditar} required />
        </Campo>
        <Campo etiqueta="Rinde" htmlFor="s-rinde" ayuda="Cuánto sale de esta preparación. Ej.: 1000">
          <Entrada id="s-rinde" inputMode="decimal" className="num" value={f.rendimiento_cantidad} onChange={(e) => setF({ ...f, rendimiento_cantidad: e.target.value })} disabled={!puedeEditar} required />
        </Campo>
        <Campo etiqueta="Unidad" htmlFor="s-unidad" ayuda="Ej.: g o ml">
          <Selector id="s-unidad" value={f.rendimiento_unidad} onChange={(e) => setF({ ...f, rendimiento_unidad: e.target.value })} disabled={!puedeEditar}>
            {unidades.map((u) => (
              <option key={u.codigo} value={u.codigo}>
                {u.codigo}
              </option>
            ))}
          </Selector>
        </Campo>
      </div>

      <div>
        <h3 className="mb-3 text-[20px] font-bold">Ingredientes</h3>
        <EditorReceta items={f.items} onCambio={(items) => setF({ ...f, items })} componentes={componentes} unidades={unidades} deshabilitado={!puedeEditar} excluir={id ?? undefined} />
        <p className="mt-3 text-right text-[17px] text-tinta-2" aria-live="polite">
          Cada <strong className="text-tinta">1 {f.rendimiento_unidad}</strong> cuesta{" "}
          <span className="num font-bold text-tinta">{porUnidad === null ? "—" : <ConExacto exacto={exacto(porUnidad, f.rendimiento_unidad)}>{costoPorUnidadGrande(porUnidad, f.rendimiento_unidad)}</ConExacto>}</span>
        </p>
      </div>

      {puedeEditar && id && cambiado && (
        <Campo etiqueta="Motivo del cambio" htmlFor="s-motivo" ayuda="Queda en la bitácora. Ej.: Ahora la hacemos con menos mayonesa">
          <Entrada id="s-motivo" value={motivo} onChange={(e) => setMotivo(e.target.value)} maxLength={200} required />
        </Campo>
      )}
      {mensaje && <Aviso tono={mensaje.tono}>{mensaje.texto}</Aviso>}
      {puedeEditar && (
        <div className="flex flex-wrap gap-3">
          <Boton type="submit" disabled={pendiente || (!!id && !cambiado)}>
            {pendiente ? "Guardando…" : id ? "Guardar cambios" : "Crear sub-receta"}
          </Boton>
          {id && cambiado && (
            <Boton variante="fantasma" onClick={() => setF(inicial)}>
              Deshacer
            </Boton>
          )}
        </div>
      )}
    </form>
  );
}
