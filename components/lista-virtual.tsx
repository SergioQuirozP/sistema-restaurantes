"use client";
/**
 * Listas largas sin trabas (Correcciones 01, Bloque 3).
 * Hasta 100 elementos se dibujan todos (con content-visibility: el navegador no pinta lo que no se ve).
 * Con más de 100 se virtualiza: solo existen en pantalla las filas visibles y unas pocas alrededor,
 * y la página sigue desplazándose con el scroll normal de la ventana.
 */
import { useWindowVirtualizer } from "@tanstack/react-virtual";
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, useTransition, type ReactNode } from "react";
import { cx } from "./ui";

export const UMBRAL_VIRTUAL = 100;

const CONSULTA_LG = "(min-width: 1024px)";
function suscribirLg(cb: () => void) {
  const m = window.matchMedia(CONSULTA_LG);
  m.addEventListener("change", cb);
  return () => m.removeEventListener("change", cb);
}
/** 2 columnas en pantallas anchas (lg), 1 en el resto. En el servidor, 1. */
function useColumnas(dos: boolean) {
  const ancho = useSyncExternalStore(
    suscribirLg,
    () => window.matchMedia(CONSULTA_LG).matches,
    () => false,
  );
  return dos && ancho ? 2 : 1;
}

export interface Grupo<T> {
  id: string;
  titulo?: ReactNode;
  items: T[];
}

interface Props<T> {
  grupos: Grupo<T>[];
  clave: (t: T) => string;
  /** Cada elemento ya con su rol (listitem o row). */
  render: (t: T) => ReactNode;
  /** Dos columnas en pantallas anchas. */
  dosColumnas?: boolean;
  /** Alto estimado de una fila en px (se mide de verdad al dibujarla). */
  estimado?: number;
  /** Rol del contenedor de cada tanda de filas. */
  rol?: "list" | "rowgroup";
  claseTitulo?: string;
  etiqueta?: string;
  /** Filas que van juntas en cada bloque virtual (menos bloques = menos trabajo al hacer scroll). */
  filasPorBloque?: number;
}

export function ListaAgrupada<T>(p: Props<T>) {
  const total = p.grupos.reduce((s, g) => s + g.items.length, 0);
  return total > UMBRAL_VIRTUAL ? <ListaVirtual {...p} /> : <ListaCompleta {...p} />;
}

const CLASE_TITULO = "text-[20px] font-bold tracking-[-0.01em]";

/** Título de grupo resaltado: píldora azul suave con un punto de color y la cantidad de filas. */
function TituloGrupo({ titulo, cantidad, clase }: { titulo: ReactNode; cantidad: number; clase?: string }) {
  return (
    <span className={cx("inline-flex max-w-full items-center gap-2.5 rounded-full bg-luvio-suave py-1.5 pr-2 pl-3.5 text-luvio-hondo", clase)}>
      <span aria-hidden className="size-2.5 shrink-0 rounded-full bg-luvio" />
      <span className="min-w-0 truncate">{titulo}</span>
      <span className="num rounded-full bg-white px-2.5 py-0.5 text-[14px] font-bold text-luvio">{cantidad}</span>
    </span>
  );
}

function ListaCompleta<T>({ grupos, clave, render, dosColumnas = true, rol = "list", claseTitulo, etiqueta }: Props<T>) {
  const tanda = (g: Grupo<T>) => (
    <div role={rol} className={cx("grid gap-2", dosColumnas && "lg:grid-cols-2")}>
      {g.items.map((t) => (
        <Pieza key={clave(t)} item={t} render={render} />
      ))}
    </div>
  );
  if (grupos.length === 1 && !grupos[0].titulo) return <div aria-label={etiqueta}>{tanda(grupos[0])}</div>;
  return (
    <div className="flex flex-col gap-7" aria-label={etiqueta}>
      {grupos.map((g) => (
        <section key={g.id}>
          {g.titulo && (
            <h2 className="mb-3">
              <TituloGrupo titulo={g.titulo} cantidad={g.items.length} clase={(claseTitulo ?? CLASE_TITULO).replace("px-1", "")} />
            </h2>
          )}
          {tanda(g)}
        </section>
      ))}
    </div>
  );
}

/** Cada fila se dibuja una sola vez: al hacer scroll React no vuelve a pintar las que ya están. */
const Pieza = memo(function Pieza<T>({ item, render }: { item: T; render: (t: T) => ReactNode }) {
  return <>{render(item)}</>;
}) as <T>(p: { item: T; render: (t: T) => ReactNode }) => ReactNode;

type FilaVirtual<T> = { tipo: "titulo"; clave: string; titulo: ReactNode; primera: boolean; cantidad: number } | { tipo: "items"; clave: string; items: T[] };

function ListaVirtual<T>({ grupos, clave, render, dosColumnas = true, estimado = 92, rol = "list", claseTitulo, etiqueta, filasPorBloque = 1 }: Props<T>) {
  const columnas = useColumnas(dosColumnas);
  const filas = useMemo(() => {
    const r: FilaVirtual<T>[] = [];
    grupos.forEach((g, gi) => {
      if (g.titulo) r.push({ tipo: "titulo", clave: `t-${g.id}`, titulo: g.titulo, primera: gi === 0, cantidad: g.items.length });
      const paso = columnas * filasPorBloque;
      for (let i = 0; i < g.items.length; i += paso) {
        const items = g.items.slice(i, i + paso);
        r.push({ tipo: "items", clave: `i-${g.id}-${clave(items[0])}`, items });
      }
    });
    return r;
  }, [grupos, columnas, clave, filasPorBloque]);

  const caja = useRef<HTMLDivElement>(null);
  const [margen, setMargen] = useState(0);
  useLayoutEffect(() => {
    const medir = () => {
      if (caja.current) setMargen(caja.current.getBoundingClientRect().top + window.scrollY);
    };
    medir();
    const ro = new ResizeObserver(medir);
    ro.observe(document.body);
    return () => ro.disconnect();
  }, []);

  const v = useWindowVirtualizer({
    count: filas.length,
    estimateSize: (i) => {
      const f = filas[i];
      return f.tipo === "titulo" ? 60 : Math.ceil(f.items.length / columnas) * (estimado + 8);
    },
    overscan: 8,
    // Sin flushSync: el scroll no obliga a React a dibujar en el mismo cuadro.
    useFlushSync: false,
    scrollMargin: margen,
    getItemKey: (i) => filas[i].clave,
    initialRect: { width: 1200, height: 1000 },
  });

  return (
    <div ref={caja} aria-label={etiqueta} style={{ height: v.getTotalSize(), position: "relative" }}>
      {v.getVirtualItems().map((vi) => {
        const f = filas[vi.index];
        return (
          <div
            key={vi.key}
            data-index={vi.index}
            ref={v.measureElement}
            className="absolute top-0 left-0 w-full"
            style={{ transform: `translateY(${vi.start - v.options.scrollMargin}px)` }}
          >
            {f.tipo === "titulo" ? (
              <h2 className={f.primera ? "pb-3" : "pt-7 pb-3"}>
                <TituloGrupo titulo={f.titulo} cantidad={f.cantidad} clase={(claseTitulo ?? CLASE_TITULO).replace("px-1", "")} />
              </h2>
            ) : (
              <div role={rol} className={cx("grid gap-2 pb-2", columnas === 2 && "grid-cols-2")}>
                {f.items.map((t) => (
                  <Pieza key={clave(t)} item={t} render={render} />
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

/**
 * Buscador que no traba al escribir: la letra aparece al instante y el filtrado de la lista
 * espera 150 ms sin teclear y corre como transición (de baja prioridad, interrumpible).
 */
export function useBusqueda(inicial: string, ms = 150) {
  const [texto, setTextoInmediato] = useState(inicial);
  const [busqueda, setBusqueda] = useState(inicial);
  const [pendiente, iniciar] = useTransition();
  const temporizador = useRef<number | undefined>(undefined);
  const setTexto = useCallback(
    (t: string) => {
      setTextoInmediato(t);
      window.clearTimeout(temporizador.current);
      temporizador.current = window.setTimeout(() => iniciar(() => setBusqueda(t)), ms);
    },
    [ms],
  );
  useEffect(() => () => window.clearTimeout(temporizador.current), []);
  return { texto, setTexto, busqueda, pendiente: pendiente || texto !== busqueda };
}

/** Normaliza para buscar sin tildes ni mayúsculas. */
export function normalizar(t: string) {
  return t
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();
}

/** Cambia la dirección sin pedir nada al servidor (para que un enlace compartido abra con los mismos filtros). */
export function ponerEnDireccion(valores: Record<string, string>) {
  const u = new URL(window.location.href);
  for (const [k, v] of Object.entries(valores)) {
    if (v) u.searchParams.set(k, v);
    else u.searchParams.delete(k);
  }
  window.history.replaceState(window.history.state, "", u.pathname + (u.search ? u.search : ""));
}
