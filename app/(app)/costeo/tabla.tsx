"use client";
/**
 * Costeo interactivo: filtrar, ordenar y ver los indicadores pasa en tu pantalla, sin volver al servidor.
 * Un solo dibujo para celular y computadora (antes había dos listas completas) y, con más de 100 filas,
 * solo se dibujan las que se ven.
 */
import Link from "next/link";
import { useDeferredValue, useMemo, useState } from "react";
import { pct, pctCorto, sol } from "@/lib/formato";
import { ListaAgrupada, ponerEnDireccion } from "@/components/lista-virtual";
import { BotonEnlace, Campo, DatoEjemplo, Selector, Semaforo, Tarjeta, Vacio, cx } from "@/components/ui";

export interface FilaCosteoVista {
  producto_id: string;
  producto: string;
  categoria_id: string;
  categoria: string;
  canal_id: string;
  canal: string;
  precio: string | null;
  costo: string;
  margen: string | null;
  margen_pct: string | null;
  food_cost_pct: string | null;
  food_cost_max_pct: string;
  sobre_umbral: boolean;
  es_ejemplo: boolean;
}

const COLUMNAS = [
  { id: "producto", texto: "Producto", num: false },
  { id: "canal", texto: "Canal", num: false },
  { id: "precio", texto: "Precio", num: true },
  { id: "costo", texto: "Costo", num: true },
  { id: "margen", texto: "Ganas", num: true },
  { id: "margen_pct", texto: "Margen", num: true },
  { id: "food_cost", texto: "Food cost", num: true },
] as const;
export type Orden = (typeof COLUMNAS)[number]["id"];
export const ORDENES = COLUMNAS.map((c) => c.id) as readonly string[];

interface Filtro {
  categoria: string;
  canal: string;
  rojo: boolean;
  orden: Orden;
  dir: "asc" | "desc";
}

function valorOrden(f: FilaCosteoVista, o: Orden): number | string {
  switch (o) {
    case "producto":
      return f.producto.toLowerCase();
    case "canal":
      return f.canal.toLowerCase();
    case "precio":
      return f.precio === null ? -Infinity : Number(f.precio);
    case "costo":
      return Number(f.costo);
    case "margen":
      return f.margen === null ? -Infinity : Number(f.margen);
    case "margen_pct":
      return f.margen_pct === null ? -Infinity : Number(f.margen_pct);
    case "food_cost":
      return f.food_cost_pct === null ? -Infinity : Number(f.food_cost_pct);
  }
}

const COLUMNAS_GRID = "md:grid-cols-[minmax(0,2.3fr)_minmax(0,1.1fr)_repeat(4,minmax(0,1fr))_minmax(0,1.15fr)]";

export function TablaCosteo({ todas, inicial }: { todas: FilaCosteoVista[]; inicial: Filtro }) {
  const [filtro, setFiltro] = useState<Filtro>(inicial);
  // El control responde al instante; la lista se recalcula con prioridad baja (no traba el clic).
  const diferido = useDeferredValue(filtro);
  const cambiar = (cambio: Partial<Filtro>) => {
    const nuevo = { ...filtro, ...cambio };
    setFiltro(nuevo);
    ponerEnDireccion({ categoria: nuevo.categoria, canal: nuevo.canal, rojo: nuevo.rojo ? "1" : "", orden: nuevo.orden === "producto" ? "" : nuevo.orden, dir: nuevo.dir === "asc" ? "" : nuevo.dir });
  };

  const categorias = useMemo(() => [...new Map(todas.map((f) => [f.categoria_id, f.categoria])).entries()], [todas]);
  const canales = useMemo(() => [...new Map(todas.map((f) => [f.canal_id, f.canal])).entries()], [todas]);
  const umbral = todas[0]?.food_cost_max_pct ?? "35";

  const { filas, kpi } = useMemo(() => {
    const base = todas.filter((f) => (!diferido.categoria || f.categoria_id === diferido.categoria) && (!diferido.canal || f.canal_id === diferido.canal));
    const filas = (diferido.rojo ? base.filter((f) => f.sobre_umbral) : base).slice().sort((a, b) => {
      const va = valorOrden(a, diferido.orden);
      const vb = valorOrden(b, diferido.orden);
      const r = typeof va === "string" ? va.localeCompare(String(vb), "es") : (va as number) - (vb as number);
      return diferido.dir === "asc" ? r : -r;
    });
    // Indicadores sobre lo filtrado, sin el filtro "solo en rojo" (para no sesgar el promedio).
    const conPrecio = base.filter((f) => f.food_cost_pct !== null);
    const porMargen = conPrecio.filter((f) => f.margen_pct !== null).sort((a, b) => Number(b.margen_pct) - Number(a.margen_pct));
    return {
      filas,
      kpi: {
        promedio: conPrecio.length ? conPrecio.reduce((s, f) => s + Number(f.food_cost_pct), 0) / conPrecio.length : null,
        enRojo: new Set(base.filter((f) => f.sobre_umbral).map((f) => f.producto_id)).size,
        productos: new Set(base.map((f) => f.producto_id)).size,
        mejor: porMargen[0],
        peor: porMargen[porMargen.length - 1],
        sinPrecio: base.filter((f) => f.precio === null).length,
      },
    };
  }, [todas, diferido]);

  const grupos = useMemo(() => [{ id: "todo", items: filas }], [filas]);
  const enlaceOrden = (o: Orden, dir: string) => {
    const u = new URLSearchParams();
    if (filtro.categoria) u.set("categoria", filtro.categoria);
    if (filtro.canal) u.set("canal", filtro.canal);
    if (filtro.rojo) u.set("rojo", "1");
    u.set("orden", o);
    u.set("dir", dir);
    return `/costeo?${u.toString()}`;
  };

  return (
    <>
      <section aria-label="Resumen" className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Indicador titulo="Food cost promedio" valor={kpi.promedio === null ? "—" : pctCorto(kpi.promedio)} nota={`Tu límite: ${pct(umbral, 0)}`} tono={kpi.promedio !== null && kpi.promedio > Number(umbral) ? "mal" : "normal"} />
        <Indicador
          titulo="Platos sobre el límite"
          valor={`${kpi.enRojo}`}
          nota={`de ${kpi.productos} platos`}
          tono={kpi.enRojo > 0 ? "mal" : "bien"}
          accion={kpi.enRojo > 0 ? () => cambiar({ rojo: true, orden: "food_cost", dir: "desc" }) : undefined}
        />
        <Indicador titulo="Mejor margen" valor={kpi.mejor ? pctCorto(kpi.mejor.margen_pct!) : "—"} nota={kpi.mejor ? `${kpi.mejor.producto} · ${kpi.mejor.canal}` : ""} />
        <Indicador
          titulo="Peor margen"
          valor={kpi.peor ? pctCorto(kpi.peor.margen_pct!) : "—"}
          nota={kpi.peor ? `${kpi.peor.producto} · ${kpi.peor.canal}` : ""}
          tono={kpi.peor && Number(kpi.peor.margen_pct) < 0 ? "mal" : "normal"}
        />
      </section>

      <Tarjeta className="mb-5 !p-4 sm:!p-5">
        <form role="search" onSubmit={(e) => e.preventDefault()} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_auto] lg:items-end">
          <Campo etiqueta="Categoría" htmlFor="f-cat">
            <Selector id="f-cat" name="categoria" value={filtro.categoria} onChange={(e) => cambiar({ categoria: e.target.value })}>
              <option value="">Todas</option>
              {categorias.map(([id, n]) => (
                <option key={id} value={id}>
                  {n}
                </option>
              ))}
            </Selector>
          </Campo>
          <Campo etiqueta="Canal" htmlFor="f-canal">
            <Selector id="f-canal" name="canal" value={filtro.canal} onChange={(e) => cambiar({ canal: e.target.value })}>
              <option value="">Todos</option>
              {canales.map(([id, n]) => (
                <option key={id} value={id}>
                  {n}
                </option>
              ))}
            </Selector>
          </Campo>
          <label className="flex min-h-12 cursor-pointer items-center gap-2 self-end rounded-full bg-white/70 px-4 font-semibold sm:col-span-2 lg:col-span-1">
            <input type="checkbox" name="rojo" checked={filtro.rojo} onChange={(e) => cambiar({ rojo: e.target.checked })} className="size-5 accent-[var(--color-luvio)]" />
            Solo en rojo
          </label>
        </form>
      </Tarjeta>

      {kpi.sinPrecio > 0 && (
        <p className="mb-4 px-1 text-[15px] text-tinta-2">
          {kpi.sinPrecio} {kpi.sinPrecio === 1 ? "combinación no tiene" : "combinaciones no tienen"} precio en ese canal. Aparecen como &quot;Sin precio&quot;.
        </p>
      )}

      {filas.length === 0 ? (
        <Vacio
          titulo="No hay platos con esos filtros"
          texto="Prueba con otra categoría o canal."
          accion={
            <BotonEnlace href="/costeo" variante="secundario" onClick={() => cambiar({ categoria: "", canal: "", rojo: false })}>
              Quitar filtros
            </BotonEnlace>
          }
        />
      ) : (
        <div role="table" aria-label="Costeo por plato y canal" aria-rowcount={filas.length + 1} className="tabla-costeo">
          <div role="rowgroup" className="encabezado-costeo sticky top-[84px] z-10 hidden md:block lg:top-0">
            <div role="row" className={cx("grid items-center gap-x-3 px-5 py-1", COLUMNAS_GRID)}>
              {COLUMNAS.map((c) => {
                const activa = filtro.orden === c.id;
                const siguiente: "asc" | "desc" = activa && filtro.dir === "asc" ? "desc" : activa ? "asc" : c.num ? "desc" : "asc";
                return (
                  <div key={c.id} role="columnheader" aria-sort={activa ? (filtro.dir === "asc" ? "ascending" : "descending") : "none"} className={cx(c.num && "text-right")}>
                    <a
                      href={enlaceOrden(c.id, siguiente)}
                      onClick={(e) => {
                        e.preventDefault();
                        cambiar({ orden: c.id, dir: siguiente });
                      }}
                      className={cx("inline-flex min-h-11 items-center gap-1 text-[15px] font-semibold whitespace-nowrap text-tinta-2 hover:text-luvio", activa && "text-luvio")}
                    >
                      {c.texto}
                      <span aria-hidden className="text-[12px]">
                        {activa ? (filtro.dir === "asc" ? "▲" : "▼") : ""}
                      </span>
                    </a>
                  </div>
                );
              })}
            </div>
          </div>
          <ListaAgrupada grupos={grupos} clave={claveFila} render={verFila} dosColumnas={false} rol="rowgroup" estimado={72} />
        </div>
      )}
    </>
  );
}

const claveFila = (f: FilaCosteoVista) => `${f.producto_id}-${f.canal_id}`;
const verFila = (f: FilaCosteoVista) => <Fila f={f} />;

function Fila({ f }: { f: FilaCosteoVista }) {
  const negativo = f.margen !== null && Number(f.margen) < 0;
  return (
    <div role="row" className={cx("fila grid grid-cols-3 items-start gap-x-3 gap-y-2 rounded-[22px] px-4 py-3 md:items-center md:px-5", COLUMNAS_GRID)}>
      <div role="rowheader" className="col-span-2 row-start-1 min-w-0 md:col-span-1 md:row-start-auto">
        <Link href={`/costeo/${f.producto_id}`} className="font-semibold [overflow-wrap:anywhere] hover:text-luvio">
          {f.producto}
        </Link>
        <span className="mt-0.5 flex flex-wrap items-center gap-2 text-[13px] font-normal text-tinta-2">
          {f.categoria}
          <DatoEjemplo si={f.es_ejemplo} />
        </span>
      </div>
      <div role="cell" className="col-span-3 row-start-2 -mt-1 text-[14px] text-tinta-2 md:col-span-1 md:row-start-auto md:mt-0 md:text-[16px] md:text-tinta">
        {f.canal}
      </div>
      <Celda etiqueta="Precio">{f.precio === null ? <span className="text-tinta-3">Sin precio</span> : sol(f.precio)}</Celda>
      <Celda etiqueta="Costo">{sol(f.costo)}</Celda>
      <Celda etiqueta="Ganas" className={cx("font-semibold", negativo && "text-mal")}>
        {f.margen === null ? "—" : sol(f.margen)}
      </Celda>
      <div role="cell" className="num hidden text-right md:block">
        {f.margen_pct === null ? "—" : pctCorto(f.margen_pct)}
      </div>
      <div role="cell" className="col-start-3 row-start-1 justify-self-end md:col-start-auto md:row-start-auto">
        <Semaforo valor={f.food_cost_pct} umbral={f.food_cost_max_pct} />
      </div>
    </div>
  );
}

function Celda({ etiqueta, className, children }: { etiqueta: string; className?: string; children: React.ReactNode }) {
  return (
    <div role="cell" className={cx("num text-[14px] md:text-right md:text-[16px]", className)}>
      <span className="block text-[13px] font-normal text-tinta-2 md:hidden">{etiqueta}</span>
      {children}
    </div>
  );
}

function Indicador({ titulo, valor, nota, tono = "normal", accion }: { titulo: string; valor: string; nota: string; tono?: "normal" | "bien" | "mal"; accion?: () => void }) {
  const cuerpo = (
    <>
      <p className="text-[15px] font-semibold text-tinta-2">{titulo}</p>
      <p
        className={cx(
          "num mt-1 font-[family-name:var(--font-titulo)] text-[30px] leading-[1.05] font-bold tracking-[-0.03em] whitespace-normal sm:text-[36px] xl:text-[40px]",
          tono === "mal" ? "text-mal" : tono === "bien" ? "text-bien" : "text-tinta",
        )}
      >
        {valor}
      </p>
      <p className="mt-2 text-[14px] leading-snug text-tinta-2 [overflow-wrap:anywhere]">{nota}</p>
    </>
  );
  const clase = "vidrio flex flex-col rounded-[24px] p-4 text-left sm:p-5";
  return accion ? (
    <button type="button" onClick={accion} className={cx(clase, "presionable")}>
      {cuerpo}
      <span className="mt-2 text-[14px] font-semibold text-luvio">Ver cuáles →</span>
    </button>
  ) : (
    <div className={clase}>{cuerpo}</div>
  );
}
