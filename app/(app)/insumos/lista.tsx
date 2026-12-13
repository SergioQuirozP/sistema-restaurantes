"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { cantidadLegible, costoPorUnidadGrande, exacto, pct, sol } from "@/lib/formato";
import { ConExacto } from "@/components/numero";
import { ListaAgrupada, normalizar, ponerEnDireccion, useBusqueda, type Grupo } from "@/components/lista-virtual";
import { BotonEnlace, Campo, Entrada, Pildora, Selector, Vacio, cx } from "@/components/ui";

export interface FilaInsumo {
  id: string;
  nombre: string;
  categoria: string;
  unidad_compra: string;
  cantidad_compra: string;
  precio_compra: string;
  unidad_uso: string;
  costo_actual: string;
  rendimiento_pct: string;
  stock_minimo: string;
  stock_actual: string;
  proveedor_id: string | null;
  proveedor: string | null;
  activo: boolean;
  es_ejemplo: boolean;
}

export function ListaInsumos({
  filas,
  inicial,
  puedeEditar,
}: {
  filas: FilaInsumo[];
  inicial: { q: string; categoria: string; inactivos: boolean };
  puedeEditar: boolean;
}) {
  const { texto, setTexto, busqueda } = useBusqueda(inicial.q);
  const [cat, setCat] = useState(inicial.categoria);
  const [inactivos, setInactivos] = useState(inicial.inactivos);

  const categorias = useMemo(() => [...new Set(filas.filter((f) => f.activo).map((f) => f.categoria))].sort((a, b) => a.localeCompare(b, "es")), [filas]);
  const indice = useMemo(() => filas.map((f) => ({ f, n: normalizar(`${f.nombre} ${f.proveedor ?? ""}`) })), [filas]);

  const grupos = useMemo(() => {
    const q = normalizar(busqueda);
    const m = new Map<string, FilaInsumo[]>();
    for (const { f, n } of indice) {
      if (!inactivos && !f.activo) continue;
      if (cat && f.categoria !== cat) continue;
      if (q && !n.includes(q)) continue;
      m.set(f.categoria, [...(m.get(f.categoria) ?? []), f]);
    }
    return [...m.entries()].map(([g, items]): Grupo<FilaInsumo> => ({ id: g, titulo: g, items }));
  }, [indice, busqueda, cat, inactivos]);
  const total = grupos.reduce((s, g) => s + g.items.length, 0);
  const bajos = useMemo(() => filas.filter((f) => f.activo && bajoMinimo(f)).length, [filas]);
  const filtrando = Boolean(texto || cat);

  return (
    <>
      <form
        role="search"
        onSubmit={(e) => e.preventDefault()}
        className="vidrio mb-6 grid gap-4 rounded-[var(--radius-tarjeta)] p-4 sm:grid-cols-2 sm:p-5 lg:grid-cols-[2fr_1fr_auto] lg:items-end"
      >
        <Campo etiqueta="Buscar" htmlFor="f-q">
          <Entrada
            id="f-q"
            name="q"
            type="search"
            value={texto}
            autoComplete="off"
            onChange={(e) => {
              setTexto(e.target.value);
              ponerEnDireccion({ q: e.target.value.trim() });
            }}
            placeholder="Ej.: pollo"
          />
        </Campo>
        <Campo etiqueta="Categoría" htmlFor="f-cat">
          <Selector
            id="f-cat"
            name="categoria"
            value={cat}
            onChange={(e) => {
              setCat(e.target.value);
              ponerEnDireccion({ categoria: e.target.value });
            }}
          >
            <option value="">Todas</option>
            {categorias.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </Selector>
        </Campo>
        <label className="flex min-h-12 cursor-pointer items-center gap-2 self-end rounded-full bg-white/70 px-4 font-semibold sm:col-span-2 lg:col-span-1">
          <input
            type="checkbox"
            name="inactivos"
            checked={inactivos}
            onChange={(e) => {
              setInactivos(e.target.checked);
              ponerEnDireccion({ inactivos: e.target.checked ? "1" : "" });
            }}
            className="size-5 accent-[var(--color-luvio)]"
          />
          Ver desactivados
        </label>
      </form>

      <p className="mb-3 px-1 text-[16px] text-tinta-2" aria-live="polite">
        <span className="num font-semibold text-tinta">{total}</span> {total === 1 ? "insumo" : "insumos"}
        {bajos > 0 && (
          <>
            {" · "}
            <span className="font-semibold text-mal">
              {bajos} {bajos === 1 ? "está" : "están"} por debajo del stock mínimo
            </span>
          </>
        )}
        {" · "}El stock sube con cada compra y baja solo con cada venta.
      </p>

      {total === 0 ? (
        <Vacio
          titulo={filtrando ? "No encontramos insumos con esa búsqueda" : "Todavía no tienes insumos"}
          texto={filtrando ? "Prueba con otra palabra o categoría." : "Agrégalos uno por uno o súbelos todos juntos con la plantilla de Excel."}
          accion={puedeEditar && !filtrando ? <BotonEnlace href="/importar" variante="secundario">Importar desde Excel</BotonEnlace> : undefined}
        />
      ) : (
        <div role="table" aria-label="Insumos">
          <Cabecera />
          <ListaAgrupada grupos={grupos} clave={claveInsumo} render={verInsumo} estimado={58} dosColumnas={false} rol="rowgroup" claseTitulo="px-1 text-[18px] font-bold" />
        </div>
      )}
    </>
  );
}

const claveInsumo = (f: FilaInsumo) => f.id;
const verInsumo = (f: FilaInsumo) => <Insumo f={f} />;

/** Columnas de la tabla: en celular cada fila se apila; desde md se alinean en columnas. */
const COLUMNAS = "md:grid md:grid-cols-[minmax(0,2fr)_minmax(0,1.3fr)_64px_minmax(160px,1.2fr)_minmax(130px,1fr)_minmax(0,1fr)] md:items-center md:gap-4";

/** Por debajo del mínimo configurado (si hay mínimo). */
function bajoMinimo(f: FilaInsumo) {
  return Number(f.stock_minimo) > 0 && Number(f.stock_actual) < Number(f.stock_minimo);
}

function Cabecera() {
  return (
    <div role="row" className={cx("hidden px-5 pb-2 text-[14px] font-semibold tracking-wide text-tinta-3 uppercase", COLUMNAS)}>
      <span role="columnheader">Insumo</span>
      <span role="columnheader">Lo compras a</span>
      <span role="columnheader" className="text-right">Rinde</span>
      <span role="columnheader" className="text-right">Costo limpio</span>
      <span role="columnheader" className="text-right">Stock actual</span>
      <span role="columnheader">Proveedor</span>
    </div>
  );
}

function Insumo({ f }: { f: FilaInsumo }) {
  return (
    <Link
      href={`/insumos/${f.id}`}
      role="row"
      className={cx("fila presionable flex flex-col gap-1 rounded-[18px] px-4 py-3 sm:px-5", COLUMNAS, !f.activo && "opacity-60")}
    >
      <span role="cell" className="flex min-w-0 items-center gap-2 font-semibold [overflow-wrap:anywhere]">
        {f.nombre}
        {!f.activo && <Pildora tono="gris">Desactivado</Pildora>}
      </span>
      <span role="cell" className="num text-[16px] text-tinta-2">
        {sol(f.precio_compra)} por {cantidadLegible(f.cantidad_compra, f.unidad_compra)}
      </span>
      <span role="cell" className="num text-[16px] text-tinta-2 md:text-right">
        <span className="md:hidden">Rinde </span>
        {pct(f.rendimiento_pct)}
      </span>
      <span role="cell" className="num font-semibold md:text-right md:whitespace-nowrap">
        <ConExacto exacto={exacto(f.costo_actual, f.unidad_uso)}>{costoPorUnidadGrande(f.costo_actual, f.unidad_uso)}</ConExacto>
      </span>
      <span role="cell" className="num flex items-center gap-2 md:flex-col md:items-end md:gap-0.5" title={Number(f.stock_minimo) > 0 ? `Mínimo: ${cantidadLegible(f.stock_minimo, f.unidad_uso)}` : undefined}>
        <span className="md:hidden text-[16px] text-tinta-2">Stock </span>
        <span className={cx("font-semibold whitespace-nowrap", bajoMinimo(f) ? "text-mal" : "text-tinta")}>{cantidadLegible(f.stock_actual, f.unidad_uso)}</span>
        {bajoMinimo(f) && <span className="rounded-full bg-mal-suave px-2 py-0.5 text-[13px] font-bold whitespace-nowrap text-mal md:py-0 md:text-[12px]">Bajo el mínimo</span>}
      </span>
      <span role="cell" className="truncate text-[16px] text-tinta-2">{f.proveedor ?? "—"}</span>
    </Link>
  );
}