"use client";

import { useMemo } from "react";
import { Plus, X } from "lucide-react";
import type { ItemForm } from "@/app/acciones/carta";
import { Boton, Entrada, Selector, cx } from "./ui";

export interface Componente {
  tipo: "insumo" | "subreceta";
  id: string;
  nombre: string;
  unidad: string; // unidad de uso (insumo) o de rendimiento (sub-receta)
  costoUnidad: string; // S/ por 1 unidad
}
export interface UnidadSimple {
  codigo: string;
  unidad_base: string;
  factor_base: string;
}

export function costoLinea(it: ItemForm, comp: Componente | undefined, unidades: UnidadSimple[]): number | null {
  if (!comp) return null;
  const d = unidades.find((u) => u.codigo === it.unidad);
  const h = unidades.find((u) => u.codigo === comp.unidad);
  const cant = Number(String(it.cantidad).replace(",", "."));
  if (!d || !h || d.unidad_base !== h.unidad_base || !(cant > 0)) return null;
  return (cant * Number(d.factor_base)) / Number(h.factor_base) * Number(comp.costoUnidad);
}

const soles = (n: number) => `S/ ${n.toLocaleString("es-PE", { minimumFractionDigits: 2, maximumFractionDigits: n < 1 ? 4 : 2 })}`;

/** Editor de ingredientes con costo en vivo por línea y total. */
export function EditorReceta({
  items,
  onCambio,
  componentes,
  unidades,
  deshabilitado,
  excluir,
}: {
  items: ItemForm[];
  onCambio: (items: ItemForm[]) => void;
  componentes: Componente[];
  unidades: UnidadSimple[];
  deshabilitado?: boolean;
  excluir?: string;
}) {
  const disponibles = componentes.filter((c) => c.id !== excluir);
  const total = useMemo(
    () => items.reduce((s, it) => s + (costoLinea(it, componentes.find((c) => c.id === it.id && c.tipo === it.tipo), unidades) ?? 0), 0),
    [items, componentes, unidades],
  );
  const pesoMax = Math.max(0, ...items.map((it) => costoLinea(it, componentes.find((c) => c.id === it.id && c.tipo === it.tipo), unidades) ?? 0));

  function cambiar(i: number, parcial: Partial<ItemForm>) {
    onCambio(items.map((it, k) => (k === i ? { ...it, ...parcial } : it)));
  }

  return (
    <div className="flex flex-col gap-3">
      {items.length === 0 && <p className="rounded-[20px] bg-white/60 px-5 py-4 text-tinta-2">Sin ingredientes todavía. Usa &quot;Agregar ingrediente&quot;.</p>}
      <ol className="flex flex-col gap-2">
        {items.map((it, i) => {
          const comp = componentes.find((c) => c.id === it.id && c.tipo === it.tipo);
          const costo = costoLinea(it, comp, unidades);
          const compatibles = comp ? unidades.filter((u) => u.unidad_base === unidades.find((x) => x.codigo === comp.unidad)?.unidad_base) : unidades;
          const incompatible = comp && !compatibles.some((u) => u.codigo === it.unidad);
          return (
            <li key={i} className={cx("grid grid-cols-[76px_92px_minmax(0,1fr)_44px] items-center gap-2 rounded-[22px] bg-white/80 p-3 sm:grid-cols-[minmax(0,1fr)_110px_96px_120px_48px]", costo !== null && costo === pesoMax && items.length > 1 && "ring-2 ring-luvio/30")}>
              <label className="sr-only" htmlFor={`ing-${i}`}>
                Ingrediente {i + 1}
              </label>
              <Selector
                id={`ing-${i}`}
                className="col-span-4 sm:col-span-1"
                value={it.id ? `${it.tipo}:${it.id}` : ""}
                disabled={deshabilitado}
                onChange={(e) => {
                  const [tipo, id] = e.target.value.split(":") as ["insumo" | "subreceta", string];
                  const c = componentes.find((x) => x.id === id);
                  cambiar(i, { tipo, id, unidad: c?.unidad ?? it.unidad });
                }}
              >
                <option value="">Elige un ingrediente</option>
                <optgroup label="Insumos">
                  {disponibles
                    .filter((c) => c.tipo === "insumo")
                    .map((c) => (
                      <option key={c.id} value={`insumo:${c.id}`}>
                        {c.nombre}
                      </option>
                    ))}
                </optgroup>
                <optgroup label="Sub-recetas">
                  {disponibles
                    .filter((c) => c.tipo === "subreceta")
                    .map((c) => (
                      <option key={c.id} value={`subreceta:${c.id}`}>
                        {c.nombre}
                      </option>
                    ))}
                </optgroup>
              </Selector>
              <label className="sr-only" htmlFor={`cant-${i}`}>
                Cantidad
              </label>
              <Entrada id={`cant-${i}`} inputMode="decimal" className="num !px-3 text-right" value={it.cantidad} disabled={deshabilitado} onChange={(e) => cambiar(i, { cantidad: e.target.value })} />
              <label className="sr-only" htmlFor={`uni-${i}`}>
                Unidad
              </label>
              <Selector id={`uni-${i}`} value={it.unidad} disabled={deshabilitado} onChange={(e) => cambiar(i, { unidad: e.target.value })} className={cx("!bg-[right_10px_center] !pr-8 !pl-3", incompatible && "border-mal")}>
                {compatibles.map((u) => (
                  <option key={u.codigo} value={u.codigo}>
                    {u.codigo}
                  </option>
                ))}
                {incompatible && <option value={it.unidad}>{it.unidad}</option>}
              </Selector>
              <p className="num text-right text-[15px] font-semibold whitespace-nowrap sm:text-[16px]" aria-label="Costo de esta línea">
                {costo === null ? <span className="text-tinta-3">—</span> : soles(costo)}
              </p>
              {!deshabilitado && (
                <button
                  type="button"
                  onClick={() => onCambio(items.filter((_, k) => k !== i))}
                  aria-label={`Quitar ${comp?.nombre ?? "ingrediente"}`}
                  className="presionable flex size-12 items-center justify-center justify-self-end rounded-full text-tinta-2 hover:bg-mal-suave hover:text-mal"
                >
                  <X size={20} aria-hidden />
                </button>
              )}
              {incompatible && (
                <p role="alert" className="col-span-4 text-[14px] font-semibold text-mal sm:col-span-5">
                  La unidad &quot;{it.unidad}&quot; no se puede convertir a &quot;{comp.unidad}&quot; (unidad de &quot;{comp.nombre}&quot;).
                </p>
              )}
            </li>
          );
        })}
      </ol>
      <div className="flex flex-wrap items-center justify-between gap-3">
        {!deshabilitado ? (
          <Boton variante="suave" onClick={() => onCambio([...items, { tipo: "insumo", id: "", cantidad: "", unidad: "g" }])}>
            <Plus aria-hidden size={18} strokeWidth={2} /> Agregar ingrediente
          </Boton>
        ) : (
          <span />
        )}
        <p className="text-[18px]" aria-live="polite">
          Costo total: <span className="num resaltado font-bold">{soles(total)}</span>
        </p>
      </div>
    </div>
  );
}
