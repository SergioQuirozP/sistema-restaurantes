"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Plus, Trash2 } from "lucide-react";
import type { FilaReal } from "@/lib/datos/cache";
import { cantidadLegible, costoPorUnidadGrande, exacto, pct, pctCorto, sol } from "@/lib/formato";
import { guardarEmpaques, guardarPrecios } from "@/app/acciones/carta";
import { ponerEnDireccion } from "@/components/lista-virtual";
import { ConExacto } from "@/components/numero";
import { SemaforoReal } from "@/components/semaforo-real";
import { Aviso, Boton, Entrada, Selector, Tarjeta, claseTono, cx, tonoGanancia } from "@/components/ui";

export interface DatosFicha {
  ingredientes: {
    id: string;
    es_subreceta: boolean;
    nombre: string;
    cantidad: string;
    unidad: string;
    rendimiento_pct: string | null;
    unidad_base: string;
    costo_base: string;
    subtotal: string;
  }[];
  combo: { id: string; nombre: string; cantidad: string; subtotal: string }[];
  empaques: { canal_id: string; insumo_id: string; nombre: string; cantidad: string; unidad: string; subtotal: string }[];
  opcionesEmpaque: { id: string; nombre: string; unidad: string; costo: string }[];
  canales: { id: string; codigo: string; comision_pct: string; comision_fija: string; medio_pct: string; medio: string }[];
  umbral: { min: number; ok: number };
}

export interface GrupoFicha {
  clave: string;
  nombre: string;
  canalIds: string[];
  codigos: string[];
  fila: FilaReal;
}

const n = (v: string | number | null | undefined) => Number(v ?? 0) || 0;

export function FichaCostos({ productoId, editar, inicial, grupos, datos }: { productoId: string; editar: boolean; inicial: string; grupos: GrupoFicha[]; datos: DatosFicha }) {
  const [clave, setClave] = useState(inicial);
  const g = grupos.find((x) => x.clave === clave) ?? grupos[0];
  if (!g) return <Aviso tono="atento">Este plato no se vende en ningún canal activo. Revisa sus canales en Editar.</Aviso>;
  const f = g.fila;
  const directos = datos.ingredientes.filter((i) => !i.es_subreceta);
  const subs = datos.ingredientes.filter((i) => i.es_subreceta);
  const canal = datos.canales.find((c) => c.id === g.canalIds[0]);
  const soloSalon = g.codigos.every((c) => c === "salon");

  return (
    <>
      <div role="tablist" aria-label="Canal de venta" className="mb-6 -mx-1 overflow-x-auto px-1 pb-1">
        <div className="inline-flex min-w-max gap-1 rounded-full bg-white/65 p-1 shadow-[inset_0_0_0_1px_rgba(11,31,58,.06)]">
          {grupos.map((x) => (
            <button
              key={x.clave}
              type="button"
              role="tab"
              aria-selected={x.clave === g.clave}
              onClick={() => {
                setClave(x.clave);
                ponerEnDireccion({ canal: x.codigos[0] });
              }}
              className={cx(
                "presionable inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-[16px] font-semibold whitespace-nowrap",
                x.clave === g.clave ? "bg-luvio text-white" : "text-tinta-2 hover:bg-white hover:text-tinta",
              )}
            >
              {x.nombre}
              <span aria-hidden className={cx("size-2 rounded-full", { verde: "bg-bien", ambar: "bg-atento", rojo: "bg-mal", sin_precio: "bg-tinta-3" }[x.fila.semaforo])} />
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1.5fr)_minmax(340px,1fr)] xl:items-start">
        <div className="flex min-w-0 flex-col gap-6">
          <Bloque numero={1} titulo="Ingredientes directos" total={directos.reduce((s, i) => s + n(i.subtotal), 0) + datos.combo.reduce((s, i) => s + n(i.subtotal), 0)}>
            {directos.length === 0 && datos.combo.length === 0 ? (
              <p className="text-tinta-2">Este plato todavía no tiene ingredientes.{editar ? " Agrégalos en Editar receta y precios." : ""}</p>
            ) : (
              <Tabla
                cabecera={["Insumo", "Cantidad", "Merma", "Costo limpio", "Subtotal"]}
                filas={[
                  ...directos.map((i) => [
                    <span key="n" className="font-semibold">{i.nombre}</span>,
                    cantidadLegible(i.cantidad, i.unidad),
                    i.rendimiento_pct === null ? "—" : n(i.rendimiento_pct) >= 100 ? "Sin merma" : `Rinde ${pct(i.rendimiento_pct)}`,
                    <ConExacto key="c" exacto={exacto(i.costo_base, i.unidad_base)}>{costoPorUnidadGrande(i.costo_base, i.unidad_base)}</ConExacto>,
                    <ConExacto key="s" exacto={exacto(i.subtotal)}>{sol(i.subtotal)}</ConExacto>,
                  ]),
                  ...datos.combo.map((c) => [<span key="n" className="font-semibold">{c.nombre}</span>, `${n(c.cantidad)} und`, "—", "Plato del combo", sol(c.subtotal)]),
                ]}
              />
            )}
          </Bloque>

          <Bloque numero={2} titulo="Sub-recetas usadas" total={subs.reduce((s, i) => s + n(i.subtotal), 0)}>
            {subs.length === 0 ? (
              <p className="text-tinta-2">No usa preparaciones base.</p>
            ) : (
              <Tabla
                cabecera={["Preparación base", "Cantidad usada", "Costo", "Subtotal"]}
                filas={subs.map((i) => [
                  <span key="n" className="font-semibold">{i.nombre}</span>,
                  cantidadLegible(i.cantidad, i.unidad),
                  <ConExacto key="c" exacto={exacto(i.costo_base, i.unidad_base)}>{costoPorUnidadGrande(i.costo_base, i.unidad_base)}</ConExacto>,
                  <ConExacto key="s" exacto={exacto(i.subtotal)}>{sol(i.subtotal)}</ConExacto>,
                ])}
              />
            )}
          </Bloque>

          <Bloque numero={3} titulo={`Empaques en ${g.nombre}`} total={n(f.costo_empaque)}>
            {soloSalon ? (
              <p className="text-tinta-2">En salón el plato se sirve en vajilla: no lleva empaques (S/ 0.00).</p>
            ) : (
              <EditorEmpaques
                key={g.clave}
                productoId={productoId}
                canalIds={g.canalIds.filter((_, k) => g.codigos[k] !== "salon")}
                actuales={datos.empaques.filter((e) => e.canal_id === g.canalIds.find((_, k) => g.codigos[k] !== "salon"))}
                opciones={datos.opcionesEmpaque}
                editar={editar}
              />
            )}
          </Bloque>

          <Bloque numero={4} titulo="Impuestos y gastos del canal" total={n(f.impuesto) + n(f.comision_canal) + n(f.comision_medio)}>
            {f.precio === null ? (
              <p className="text-tinta-2">Sin precio en este canal.</p>
            ) : (
              <dl className="num grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-2 text-[17px] [&_dt]:whitespace-normal">
                <dt className="text-tinta-2">IGV e IPM incluidos en el precio ({pct(f.tasa_total_pct)})</dt>
                <dd className="text-right">{sol(f.impuesto)}</dd>
                <dt className="text-tinta-2">
                  Comisión del canal{canal && n(canal.comision_pct) > 0 ? ` (${pct(canal.comision_pct)} del precio)` : ""}
                  {canal && n(canal.comision_fija) > 0 ? ` + ${sol(canal.comision_fija)} fijo por pedido` : ""}
                </dt>
                <dd className="text-right">{sol(f.comision_canal)}</dd>
                <dt className="text-tinta-2">Comisión del medio de pago{canal?.medio ? ` (${canal.medio}, ${pct(canal.medio_pct)})` : ""}</dt>
                <dd className="text-right">{sol(f.comision_medio)}</dd>
              </dl>
            )}
          </Bloque>
        </div>

        <aside className="flex flex-col gap-6 xl:sticky xl:top-6">
          <Cascada f={f} canal={g.nombre} />
          {f.precio !== null && canal && <Simulador key={g.clave} productoId={productoId} grupo={g} canal={canal} umbral={datos.umbral} editar={editar} />}
        </aside>
      </div>
    </>
  );
}

function Bloque({ numero, titulo, total, children }: { numero: number; titulo: string; total: number; children: React.ReactNode }) {
  return (
    <Tarjeta>
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-3">
        <h2 className="text-[20px] leading-tight font-bold tracking-[-0.02em]">
          <span className="num mr-2 text-tinta-3">{numero}</span>
          {titulo}
        </h2>
        <p className="num text-[18px] font-bold">{sol(total)}</p>
      </div>
      {children}
    </Tarjeta>
  );
}

function Tabla({ cabecera, filas }: { cabecera: string[]; filas: React.ReactNode[][] }) {
  return (
    <div className="-mx-2 overflow-x-auto px-2">
      <table className="w-full min-w-[520px] text-[16px]">
        <thead>
          <tr className="text-left text-[14px] font-semibold tracking-wide text-tinta-3 uppercase">
            {cabecera.map((c, i) => (
              <th key={c} scope="col" className={cx("pb-2 font-semibold", i > 0 && "text-right")}>
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {filas.map((fila, k) => (
            <tr key={k} className="border-t border-cielo-2/70">
              {fila.map((celda, i) => (
                <td key={i} className={cx("py-2.5", i > 0 ? "num pl-3 text-right whitespace-nowrap text-tinta-2" : "pr-3 [overflow-wrap:anywhere]", i === fila.length - 1 && "font-semibold text-tinta")}>
                  {celda}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Cascada({ f, canal }: { f: FilaReal; canal: string }) {
  if (f.precio === null) {
    return (
      <Tarjeta>
        <h2 className="text-[20px] font-bold">Resumen en {canal}</h2>
        <p className="mt-2 text-tinta-2">Este plato no tiene precio en este canal.</p>
      </Tarjeta>
    );
  }
  const filas: [string, string | null, boolean][] = [
    ["Precio al público", f.precio, false],
    ["IGV e IPM", f.impuesto, true],
    ["Ingredientes y sub-recetas", f.costo_receta, true],
    ["Empaques del canal", f.costo_empaque, true],
    ["Comisión y gastos del canal", String(n(f.comision_canal) + n(f.comision_medio)), true],
  ];
  const pierde = n(f.ganancia) < 0;
  return (
    <Tarjeta aria-label={`Resumen en ${canal}`}>
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="text-[20px] leading-tight font-bold tracking-[-0.02em]">Resumen en {canal}</h2>
        <SemaforoReal semaforo={f.semaforo} />
      </div>
      <dl className="num flex flex-col text-[17px]">
        {filas.map(([etq, v, resta], i) => (
          <div key={etq} className={cx("flex items-baseline justify-between gap-4 py-2", i > 0 && "border-t border-cielo-2/70")}>
            <dt className={resta ? "text-tinta-2" : "font-semibold"}>
              {resta && <span aria-hidden className="mr-1.5 text-tinta-3">−</span>}
              {etq}
            </dt>
            <dd className={resta ? "text-tinta-2" : "font-semibold"}>
              <ConExacto exacto={exacto(v ?? 0)}>{sol(v)}</ConExacto>
            </dd>
          </div>
        ))}
        <div className="mt-2 flex items-baseline justify-between gap-4 rounded-[18px] bg-white/80 px-4 py-3">
          <dt className="font-bold">= Ganancia neta real</dt>
          <dd className="text-right">
            <span className={cx("block text-[26px] leading-none font-bold tracking-[-0.02em]", claseTono(pierde ? "mal" : tonoGanancia(f.semaforo, f.ganancia)))}>{sol(f.ganancia)}</span>
            <span className="mt-1 block text-[15px] text-tinta-2">{pctCorto(f.margen_pct)} de margen neto</span>
          </dd>
        </div>
      </dl>
    </Tarjeta>
  );
}

function Simulador({
  productoId,
  grupo,
  canal,
  umbral,
  editar,
}: {
  productoId: string;
  grupo: GrupoFicha;
  canal: DatosFicha["canales"][number];
  umbral: DatosFicha["umbral"];
  editar: boolean;
}) {
  const f = grupo.fila;
  const [precio, setPrecio] = useState(n(f.precio).toFixed(2));
  const [motivo, setMotivo] = useState("");
  const [mensaje, setMensaje] = useState<{ tono: "bien" | "mal"; texto: string } | null>(null);
  const [pendiente, iniciar] = useTransition();
  const router = useRouter();

  const sim = useMemo(() => {
    const p = Number(precio.replace(",", "."));
    if (!Number.isFinite(p) || p < 0) return null;
    const neto = p / (1 + n(f.tasa_total_pct) / 100);
    const comision = (p * n(canal.comision_pct)) / 100 + n(canal.comision_fija) + (p * n(canal.medio_pct)) / 100;
    const ganancia = neto - n(f.costo_receta) - n(f.costo_empaque) - comision;
    const margen = neto > 0 ? (ganancia / neto) * 100 : null;
    const semaforo = ganancia <= 0 || margen === null || margen < umbral.min ? "rojo" : margen < umbral.ok ? "ambar" : "verde";
    return { p, ganancia, margen, semaforo: semaforo as "verde" | "ambar" | "rojo" };
  }, [precio, f, canal, umbral]);
  const diferencia = sim ? sim.ganancia - n(f.ganancia) : 0;
  const cambiado = sim !== null && Math.abs(sim.p - n(f.precio)) >= 0.005;

  function aplicar(e: React.FormEvent) {
    e.preventDefault();
    if (!sim) return;
    setMensaje(null);
    iniciar(async () => {
      const r = await guardarPrecios(
        productoId,
        grupo.canalIds.map((id) => ({ canal_id: id, precio: sim.p.toFixed(2) })),
        motivo,
      );
      if (!r.ok) return setMensaje({ tono: "mal", texto: r.error });
      setMensaje({ tono: "bien", texto: r.mensaje ?? "Precio aplicado." });
      setMotivo("");
      router.refresh();
    });
  }

  return (
    <Tarjeta>
      <h2 className="text-[20px] leading-tight font-bold tracking-[-0.02em]">¿Cuánto gano si cambio el precio?</h2>
      <p className="mt-1 text-[16px] text-tinta-2">Prueba un precio para {grupo.nombre}. No cambia el precio real hasta que lo apliques.</p>
      <form onSubmit={aplicar} className="mt-4 flex flex-col gap-4">
        <label className="flex flex-col gap-1.5">
          <span className="px-1 font-semibold">Precio de prueba (S/)</span>
          <Entrada inputMode="decimal" value={precio} onChange={(e) => setPrecio(e.target.value)} aria-describedby="sim-res" className="num text-[20px] font-semibold" />
        </label>
        <div id="sim-res" aria-live="polite" className="rounded-[18px] bg-white/80 px-4 py-3">
          {sim === null ? (
            <p className="font-semibold text-mal">Escribe un precio válido. Ej.: 16.90</p>
          ) : (
            <>
              <div className="flex items-baseline justify-between gap-3">
                <span className="font-semibold">Ganarías</span>
                <span className={cx("num text-[24px] leading-none font-bold", claseTono(tonoGanancia(sim.semaforo, sim.ganancia)))}>{sol(sim.ganancia)}</span>
              </div>
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[16px] text-tinta-2">
                <SemaforoReal semaforo={sim.semaforo} margen={sim.margen} />
                {cambiado && (
                  <span className={cx("num font-semibold", diferencia >= 0 ? "text-bien" : "text-mal")}>
                    {diferencia >= 0 ? "+" : "−"}
                    {sol(Math.abs(diferencia))} por plato
                  </span>
                )}
              </div>
            </>
          )}
        </div>
        {editar && cambiado && sim && (
          <div className="flex flex-col gap-3 border-t border-cielo-2/70 pt-4">
            <label className="flex flex-col gap-1.5">
              <span className="px-1 font-semibold">Motivo del cambio</span>
              <Entrada value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Ej.: subió el pollo" maxLength={200} />
            </label>
            <Boton type="submit" disabled={pendiente}>
              {pendiente ? "Aplicando…" : `Aplicar ${sol(sim.p)} en ${grupo.nombre}`}
            </Boton>
          </div>
        )}
        {mensaje && <Aviso tono={mensaje.tono}>{mensaje.texto}</Aviso>}
      </form>
    </Tarjeta>
  );
}

function EditorEmpaques({
  productoId,
  canalIds,
  actuales,
  opciones,
  editar,
}: {
  productoId: string;
  canalIds: string[];
  actuales: DatosFicha["empaques"];
  opciones: DatosFicha["opcionesEmpaque"];
  editar: boolean;
}) {
  const [items, setItems] = useState(actuales.map((a) => ({ insumo_id: a.insumo_id, cantidad: String(n(a.cantidad)) })));
  const [mensaje, setMensaje] = useState<{ tono: "bien" | "mal"; texto: string } | null>(null);
  const [pendiente, iniciar] = useTransition();
  const router = useRouter();
  const costo = (it: { insumo_id: string; cantidad: string }) => {
    const o = opciones.find((x) => x.id === it.insumo_id);
    return o ? n(o.costo) * (Number(it.cantidad.replace(",", ".")) || 0) : 0;
  };
  const cambiado = JSON.stringify(items) !== JSON.stringify(actuales.map((a) => ({ insumo_id: a.insumo_id, cantidad: String(n(a.cantidad)) })));

  if (!editar) {
    return actuales.length === 0 ? (
      <p className="text-tinta-2">No lleva empaques en este canal.</p>
    ) : (
      <Tabla cabecera={["Empaque", "Cantidad", "Subtotal"]} filas={actuales.map((a) => [a.nombre, cantidadLegible(a.cantidad, a.unidad), sol(a.subtotal)])} />
    );
  }
  if (opciones.length === 0) {
    return <p className="text-tinta-2">Todavía no tienes insumos en la categoría &quot;Empaques&quot;. Créalos en Despensa (ej.: táper, bolsa, cubiertos) y aquí podrás asignarlos.</p>;
  }

  return (
    <div className="flex flex-col gap-3">
      {items.length === 0 && <p className="text-tinta-2">No lleva empaques en este canal. Agrega el táper, la bolsa o los cubiertos que usas.</p>}
      <ul className="flex flex-col gap-2">
        {items.map((it, k) => (
          <li key={k} className="grid grid-cols-[minmax(0,1fr)_96px_auto] items-center gap-2 sm:grid-cols-[minmax(0,1fr)_110px_100px_auto]">
            <Selector
              aria-label="Empaque"
              value={it.insumo_id}
              onChange={(e) => setItems(items.map((x, j) => (j === k ? { ...x, insumo_id: e.target.value } : x)))}
            >
              <option value="">Elige…</option>
              {opciones.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.nombre}
                </option>
              ))}
            </Selector>
            <Entrada aria-label="Cantidad" inputMode="decimal" value={it.cantidad} onChange={(e) => setItems(items.map((x, j) => (j === k ? { ...x, cantidad: e.target.value } : x)))} className="num" />
            <span className="num hidden text-right text-tinta-2 sm:block">{sol(costo(it))}</span>
            <button
              type="button"
              aria-label="Quitar empaque"
              onClick={() => setItems(items.filter((_, j) => j !== k))}
              className="presionable inline-flex size-11 items-center justify-center rounded-full text-tinta-2 hover:bg-mal-suave hover:text-mal"
            >
              <Trash2 aria-hidden size={18} strokeWidth={1.75} />
            </button>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => setItems([...items, { insumo_id: "", cantidad: "1" }])}
          className="presionable inline-flex min-h-11 items-center gap-2 rounded-full bg-white/80 px-4 font-semibold hover:bg-white"
        >
          <Plus aria-hidden size={17} strokeWidth={2} /> Agregar empaque
        </button>
        {cambiado && (
          <Boton
            type="button"
            disabled={pendiente}
            onClick={() =>
              iniciar(async () => {
                setMensaje(null);
                const r = await guardarEmpaques(productoId, canalIds, items);
                if (!r.ok) return setMensaje({ tono: "mal", texto: r.error });
                setMensaje({ tono: "bien", texto: r.mensaje ?? "Guardado." });
                router.refresh();
              })
            }
          >
            {pendiente ? "Guardando…" : "Guardar empaques"}
          </Boton>
        )}
      </div>
      {mensaje && <Aviso tono={mensaje.tono}>{mensaje.texto}</Aviso>}
    </div>
  );
}
