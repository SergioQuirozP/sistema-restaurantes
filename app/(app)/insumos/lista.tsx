"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { cantidadLegible, costoPorUnidadGrande, exacto, pct, sol } from "@/lib/formato";
import { ConExacto } from "@/components/numero";
import { ListaAgrupada, normalizar, ponerEnDireccion, useBusqueda, type Grupo } from "@/components/lista-virtual";
import { BotonEnlace, Campo, DatoEjemplo, Entrada, Pildora, Selector, Vacio, cx } from "@/components/ui";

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

      <p className="mb-3 px-1 text-[15px] text-tinta-2" aria-live="polite">
        <span className="num font-semibold text-tinta">{total}</span> {total === 1 ? "insumo" : "insumos"}
      </p>

      {total === 0 ? (
        <Vacio
          titulo={filtrando ? "No encontramos insumos con esa búsqueda" : "Todavía no tienes insumos"}
          texto={filtrando ? "Prueba con otra palabra o categoría." : "Agrégalos uno por uno o súbelos todos juntos con la plantilla de Excel."}
          accion={puedeEditar && !filtrando ? <BotonEnlace href="/importar" variante="secundario">Importar desde Excel</BotonEnlace> : undefined}
        />
      ) : (
        <ListaAgrupada grupos={grupos} clave={claveInsumo} render={verInsumo} estimado={96} etiqueta="Insumos" />
      )}
    </>
  );
}

const claveInsumo = (f: FilaInsumo) => f.id;
const verInsumo = (f: FilaInsumo) => <Insumo f={f} />;

function Insumo({ f }: { f: FilaInsumo }) {
  return (
    <div role="listitem">
      <Link href={`/insumos/${f.id}`} className={cx("fila presionable flex h-full flex-col gap-2 rounded-[22px] px-4 py-3 sm:px-5", !f.activo && "opacity-60")}>
        <div className="flex items-start justify-between gap-3">
          <p className="min-w-0 font-semibold [overflow-wrap:anywhere]">{f.nombre}</p>
          <p className="num shrink-0 text-right font-semibold">
            <ConExacto exacto={exacto(f.costo_actual, f.unidad_uso)}>{costoPorUnidadGrande(f.costo_actual, f.unidad_uso)}</ConExacto>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[14px] text-tinta-2">
          <span className="num">
            Compras {sol(f.precio_compra)} por {cantidadLegible(f.cantidad_compra, f.unidad_compra)}
          </span>
          <span className="num">Rinde {pct(f.rendimiento_pct)}</span>
          {Number(f.stock_minimo) > 0 && (
            <span className="num">
              Mínimo {cantidadLegible(f.stock_minimo, f.unidad_uso)}
            </span>
          )}
          {f.proveedor && <span className="[overflow-wrap:anywhere]">{f.proveedor}</span>}
          {!f.activo && <Pildora tono="gris">Desactivado</Pildora>}
          <DatoEjemplo si={f.es_ejemplo} />
        </div>
      </Link>
    </div>
  );
}
