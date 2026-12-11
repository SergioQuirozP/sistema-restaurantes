"use client";
import Link from "next/link";
import { useCallback, useMemo, useState } from "react";
import { sol } from "@/lib/formato";
import { ListaAgrupada, normalizar, ponerEnDireccion, useBusqueda, type Grupo } from "@/components/lista-virtual";
import { BotonEnlace, Campo, Entrada, Selector, Vacio, claseTono, cx, tonoGanancia } from "@/components/ui";
import { SemaforoReal } from "@/components/semaforo-real";
import { ConExacto } from "@/components/numero";
import { exacto } from "@/lib/formato";
import { InterruptorAgotado } from "./agotado";

export interface ProductoCarta {
  id: string;
  nombre: string;
  categoria_id: string;
  tipo: string;
  agotado: boolean;
  /** Precio base (Salón, o el primer canal con precio). */
  precio: string | null;
  /** Nombre del canal base cuando no es Salón. */
  canalBase: string | null;
  /** Receta + empaques del canal base. */
  costo: string | null;
  ganancia: string | null;
  margen: string | null;
  semaforo: "verde" | "ambar" | "rojo" | "sin_precio" | null;
  /** Algún canal en rojo, ámbar o sin precio. */
  alerta: boolean;
  /** Otros canales (no el base) en ámbar o rojo. Ej.: ["Rappi", "PedidosYa"]. */
  canalesAlerta: { nombre: string; rojo: boolean }[];
}

interface Permisos {
  editar: boolean;
  verCosto: boolean;
  agotar: boolean;
}

export function ListaCarta({
  categorias,
  productos,
  inicial,
  permisos,
}: {
  categorias: { id: string; nombre: string }[];
  productos: ProductoCarta[];
  inicial: { q: string; categoria: string; alertas: boolean };
  permisos: Permisos;
}) {
  const { texto, setTexto, busqueda } = useBusqueda(inicial.q);
  const [cat, setCat] = useState(inicial.categoria);
  const [soloAlertas, setSoloAlertas] = useState(inicial.alertas);
  const indice = useMemo(() => productos.map((p) => ({ p, n: normalizar(p.nombre) })), [productos]);
  const nombreCat = useMemo(() => new Map(categorias.map((c) => [c.id, c.nombre])), [categorias]);
  const conAlerta = useMemo(() => productos.filter((p) => p.alerta).length, [productos]);

  const grupos = useMemo(() => {
    const q = normalizar(busqueda);
    const por = new Map<string, ProductoCarta[]>();
    for (const { p, n } of indice) {
      if (q && !n.includes(q)) continue;
      if (cat && p.categoria_id !== cat) continue;
      if (soloAlertas && !p.alerta) continue;
      por.set(p.categoria_id, [...(por.get(p.categoria_id) ?? []), p]);
    }
    return categorias
      .filter((c) => por.has(c.id))
      .map(
        (c): Grupo<ProductoCarta> => ({
          id: c.id,
          titulo: c.nombre,
          items: por.get(c.id)!,
        }),
      );
  }, [indice, busqueda, cat, soloAlertas, categorias]);
  const total = grupos.reduce((s, g) => s + g.items.length, 0);
  const filtrando = Boolean(texto || cat || soloAlertas);
  const ver = useCallback((p: ProductoCarta) => <Fila p={p} permisos={permisos} categoria={nombreCat.get(p.categoria_id) ?? ""} />, [permisos, nombreCat]);
  const columnas = permisos.verCosto ? COLUMNAS_COSTO : COLUMNAS_SIMPLE;

  return (
    <>
      <form
        role="search"
        onSubmit={(e) => e.preventDefault()}
        className="vidrio mb-6 grid gap-4 rounded-[var(--radius-tarjeta)] p-4 sm:grid-cols-2 sm:p-5 lg:grid-cols-[2fr_1fr_auto] lg:items-end"
      >
        <Campo etiqueta="Buscar plato" htmlFor="c-q">
          <Entrada
            id="c-q"
            type="search"
            name="q"
            value={texto}
            autoComplete="off"
            onChange={(e) => {
              setTexto(e.target.value);
              ponerEnDireccion({ q: e.target.value.trim() });
            }}
            placeholder="Ej.: broaster"
          />
        </Campo>
        <Campo etiqueta="Categoría" htmlFor="c-cat">
          <Selector
            id="c-cat"
            value={cat}
            onChange={(e) => {
              setCat(e.target.value);
              ponerEnDireccion({ categoria: e.target.value });
            }}
          >
            <option value="">Todas</option>
            {categorias.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nombre}
              </option>
            ))}
          </Selector>
        </Campo>
        {permisos.verCosto && (
          <label className="flex min-h-12 cursor-pointer items-center gap-2 self-end rounded-full bg-white/70 px-4 font-semibold sm:col-span-2 lg:col-span-1">
            <input
              type="checkbox"
              checked={soloAlertas}
              onChange={(e) => {
                setSoloAlertas(e.target.checked);
                ponerEnDireccion({ alertas: e.target.checked ? "1" : "" });
              }}
              className="size-5 accent-[var(--color-luvio)]"
            />
            Solo alertas <span className="num font-medium text-tinta-2">({conAlerta})</span>
          </label>
        )}
      </form>

      <p className="mb-3 px-1 text-[16px] text-tinta-2" aria-live="polite">
        <span className="num font-semibold text-tinta">{total}</span> {total === 1 ? "plato" : "platos"}
      </p>

      {total === 0 ? (
        <Vacio
          titulo={filtrando ? "No hay platos con esos filtros" : "Tu carta está vacía"}
          texto={filtrando ? "Prueba con otra palabra o quita los filtros." : "Crea tus categorías y platos, o súbelos con la plantilla de Excel."}
          accion={permisos.editar && !filtrando ? <BotonEnlace href="/importar" variante="secundario">Importar desde Excel</BotonEnlace> : undefined}
        />
      ) : (
        <div role="table" aria-label="Carta">
          <div role="row" className={cx("hidden px-5 pb-2 text-[14px] font-semibold tracking-wide text-tinta-3 uppercase", columnas)}>
            <span role="columnheader">Plato</span>
            {permisos.agotar ? <span role="columnheader">Estado</span> : <span aria-hidden />}
            {permisos.verCosto && (
              <>
                <span role="columnheader" className="text-right">Costo total</span>
                <span role="columnheader" className="text-right">Precio salón</span>
                <span role="columnheader" className="text-right">Ganancia neta</span>
                <span role="columnheader">Margen</span>
              </>
            )}
            {!permisos.verCosto && <span role="columnheader" className="text-right">Precio</span>}
          </div>
          <ListaAgrupada
            grupos={grupos}
            clave={claveProducto}
            render={ver}
            estimado={60}
            dosColumnas={false}
            rol="rowgroup"
            claseTitulo="px-1 text-[18px] font-bold"
            etiqueta="Platos"
          />
        </div>
      )}
    </>
  );
}

const claveProducto = (p: ProductoCarta) => p.id;

const COLUMNAS_COSTO =
  "md:grid md:grid-cols-[minmax(0,2.4fr)_150px_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.1fr)_150px] md:items-center md:gap-4";
const COLUMNAS_SIMPLE = "md:grid md:grid-cols-[minmax(0,3fr)_170px_minmax(0,1fr)] md:items-center md:gap-4";

function Fila({ p, permisos, categoria }: { p: ProductoCarta; permisos: Permisos; categoria: string }) {
  const abrir = permisos.verCosto || permisos.editar;
  const nombre = (
    <span className="flex min-w-0 flex-col">
      <span className="font-semibold [overflow-wrap:anywhere]">{p.nombre}</span>
      <span className="text-[15px] text-tinta-2">{categoria}</span>
    </span>
  );
  return (
    <div role="row" className={cx("fila relative flex flex-col gap-2 rounded-[18px] px-4 py-3 sm:px-5", permisos.verCosto ? COLUMNAS_COSTO : COLUMNAS_SIMPLE, p.agotado && "bg-white/55")}>
      <span role="cell" className="min-w-0">
        {abrir ? (
          <Link href={`/carta/${p.id}`} className="block rounded-[10px] hover:text-luvio after:absolute after:inset-0 after:rounded-[18px] after:content-['']">
            {nombre}
          </Link>
        ) : (
          nombre
        )}
      </span>
      <span role="cell" className="relative z-10">
        {permisos.agotar ? <InterruptorAgotado productoId={p.id} agotado={p.agotado} nombre={p.nombre} compacto /> : p.agotado ? <span className="font-semibold text-mal">Agotado</span> : null}
      </span>
      {permisos.verCosto ? (
        <>
          <Celda etiqueta="Costo total">{p.costo === null ? "—" : <ConExacto exacto={exacto(p.costo)}>{sol(p.costo)}</ConExacto>}</Celda>
          <Celda etiqueta={p.canalBase ? `Precio (${p.canalBase})` : "Precio salón"}>{p.precio === null ? <span className="text-atento">Sin precio</span> : sol(p.precio)}</Celda>
          <Celda etiqueta="Ganancia neta" fuerte>
            <span className={p.ganancia === null ? undefined : claseTono(tonoGanancia(p.semaforo, p.ganancia))}>{p.ganancia === null ? "—" : sol(p.ganancia)}</span>
          </Celda>
          <span role="cell" className="flex flex-wrap items-center gap-1.5 md:flex-col md:items-start">
            {p.semaforo && <SemaforoReal semaforo={p.semaforo} margen={p.margen} />}
            {p.canalesAlerta.length > 0 && (
              <span
                title={`Deja poco o pierde en: ${p.canalesAlerta.map((c) => c.nombre).join(", ")}`}
                className={cx(
                  "rounded-full px-2 py-0.5 text-[13px] font-semibold whitespace-nowrap",
                  p.canalesAlerta.some((c) => c.rojo) ? "bg-mal-suave text-mal" : "bg-atento-suave text-atento",
                )}
              >
                {p.canalesAlerta.length === 1 ? `${p.canalesAlerta[0].nombre} en alerta` : `${p.canalesAlerta.length} canales en alerta`}
              </span>
            )}
          </span>
        </>
      ) : (
        <Celda etiqueta="Precio">{p.precio === null ? "—" : sol(p.precio)}</Celda>
      )}
    </div>
  );
}

function Celda({ etiqueta, fuerte, children }: { etiqueta: string; fuerte?: boolean; children: React.ReactNode }) {
  return (
    <span role="cell" className={cx("num flex items-baseline justify-between gap-3 md:block md:text-right", fuerte ? "font-bold" : "text-tinta")}>
      <span className="text-[15px] font-normal text-tinta-2 md:hidden">{etiqueta}</span>
      {children}
    </span>
  );
}
