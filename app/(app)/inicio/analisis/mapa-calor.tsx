"use client";

import { useRef, useState, type MouseEvent } from "react";
import { textoHora, type MapaCalor } from "@/lib/analisis";
import { sol } from "@/lib/formato";
import { cx } from "@/components/ui";

const CORTO = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];

type Nivel = "vacio" | "flojo" | "normal" | "fuerte";

/** Tres niveles frente al promedio de las horas con venta: flojo (naranja), normal (azul) y fuerte (verde). */
const NIVELES: Record<Nivel, { fondo: string; texto: string; titulo: string; detalle: string }> = {
  flojo: { fondo: "#f9b26b", texto: "#4a2600", titulo: "Hora floja", detalle: "menos de 3/4 del promedio" },
  normal: { fondo: "#7f9cf5", texto: "#0b1a5c", titulo: "Hora normal", detalle: "cerca del promedio" },
  fuerte: { fondo: "#1f9d6b", texto: "#ffffff", titulo: "Hora fuerte", detalle: "más de 1 1/4 del promedio" },
  vacio: { fondo: "var(--color-cielo)", texto: "var(--color-tinta-3)", titulo: "Sin ventas", detalle: "local cerrado o sin pedidos" },
};

function nivel(v: number, promedio: number): Nivel {
  if (v <= 0) return "vacio";
  if (v < promedio * 0.75) return "flojo";
  if (v > promedio * 1.25) return "fuerte";
  return "normal";
}

export function MapaCalorVista({ mapa }: { mapa: MapaCalor }) {
  const [activa, setActiva] = useState<{ dow: number; hora: number; x: number; y: number } | null>(null);
  const caja = useRef<HTMLDivElement>(null);
  function elegir(e: MouseEvent<HTMLElement>, dow: number, hora: number, alternar = false) {
    if (alternar && activa?.dow === dow && activa.hora === hora) return setActiva(null);
    const c = caja.current?.getBoundingClientRect();
    const r = e.currentTarget.getBoundingClientRect();
    if (!c) return;
    setActiva({ dow, hora, x: r.left - c.left + r.width / 2, y: r.bottom - c.top + 6 });
  }
  const fila = activa ? mapa.filas.find((f) => f.dow === activa.dow) : null;
  const celda = fila?.celdas.find((c) => c.hora === activa?.hora);
  const cols = `3.25rem repeat(${mapa.horas.length}, minmax(0, 1fr))`;
  const conVenta = mapa.filas.flatMap((f) => f.celdas.map((c) => c.promedio)).filter((v) => v > 0);
  const promedio = conVenta.length ? conVenta.reduce((s, v) => s + v, 0) / conVenta.length : 0;

  return (
    <div className="flex flex-col gap-4">
      <ul className="grid gap-2 sm:grid-cols-3">
        {mapa.mejor && (
          <Dato titulo="Tu mejor hora" valor={`${mapa.mejor.dia}, ${textoHora(mapa.mejor.hora)}`} nota={`${sol(mapa.mejor.promedio)} en esa hora, en promedio`} nivel="fuerte" />
        )}
        {mapa.mejorDia && <Dato titulo="Tu día más fuerte" valor={mapa.mejorDia.dia} nota={`${sol(mapa.mejorDia.promedio)} al día, en promedio`} nivel="fuerte" />}
        {mapa.peorDia && (
          <Dato titulo="Tu día más flojo" valor={mapa.peorDia.dia} nota={`${sol(mapa.peorDia.promedio)} al día. Una promoción ese día puede ayudar.`} nivel="flojo" />
        )}
      </ul>

      <div ref={caja} className="relative" onMouseLeave={() => setActiva(null)}>
        <div role="img" aria-label="Mapa de ventas por día y hora. La misma información está en la tabla que sigue." className="flex flex-col gap-[2px]">
          <div className="grid gap-[2px]" style={{ gridTemplateColumns: cols }} aria-hidden>
            <span />
            {mapa.horas.map((h) => (
              <span key={h} className="truncate text-center text-[12px] text-tinta-2 tabular-nums sm:text-[13px]">
                {h % 12 === 0 ? 12 : h % 12}
                <span className="hidden sm:inline">{h < 12 ? "a" : "p"}</span>
              </span>
            ))}
          </div>
          {mapa.filas.map((f) => (
            <div key={f.dow} className="grid gap-[2px]" style={{ gridTemplateColumns: cols }} aria-hidden>
              <span className="self-center pr-2 text-[14px] font-semibold text-tinta-2">{CORTO[f.dow - 1]}</span>
              {f.celdas.map((c) => {
                const on = activa?.dow === f.dow && activa.hora === c.hora;
                const n = NIVELES[nivel(c.promedio, promedio)];
                return (
                  <span
                    key={c.hora}
                    onMouseEnter={(e) => elegir(e, f.dow, c.hora)}
                    onClick={(e) => elegir(e, f.dow, c.hora, true)}
                    className={cx("grid h-9 place-items-center rounded-[6px] sm:h-11", on && "outline-2 outline-offset-1 outline-tinta")}
                    style={{ background: n.fondo, color: n.texto }}
                  >
                    {c.promedio > 0 && <span className="hidden text-[12px] font-semibold tabular-nums xl:inline">{Math.round(c.promedio)}</span>}
                  </span>
                );
              })}
            </div>
          ))}
        </div>
        {activa && fila && celda && (
          <div
            className="pointer-events-none absolute z-10 rounded-[14px] border border-cielo-2 bg-white px-3 py-2 text-[15px] shadow-[0_12px_28px_-14px_rgba(15,23,42,.35)]"
            style={{
              top: activa.y,
              left: `clamp(0px, ${activa.x}px - 7rem, 100% - 14rem)`,
              width: "14rem",
            }}
          >
            <p className="font-bold">
              {fila.dia}, {textoHora(celda.hora)}
            </p>
            <p className="num tabular-nums">{sol(celda.promedio)} en promedio</p>
            <p className="font-semibold">{NIVELES[nivel(celda.promedio, promedio)].titulo}</p>
            <p className="text-tinta-2 tabular-nums">
              {celda.pedidos} {celda.pedidos === 1 ? "pedido" : "pedidos"} en {fila.veces} {fila.dia.toLowerCase()}s
            </p>
          </div>
        )}
      </div>

      <ul className="flex flex-wrap gap-x-5 gap-y-2 text-[15px]" aria-label="Qué significa cada color">
        {(["fuerte", "normal", "flojo", "vacio"] as Nivel[]).map((k) => (
          <li key={k} className="flex items-center gap-2">
            <span className="size-4 shrink-0 rounded-[4px] border border-tinta/10" style={{ background: NIVELES[k].fondo }} aria-hidden />
            <span>
              <span className="font-semibold">{NIVELES[k].titulo}</span> <span className="text-tinta-2">· {NIVELES[k].detalle}</span>
            </span>
          </li>
        ))}
      </ul>
      <p className="-mt-2 text-[14px] text-tinta-2">
        Promedio de una hora con ventas: <span className="num font-semibold tabular-nums">{sol(promedio)}</span>. Los números dentro de cada cuadro son soles por hora.
      </p>

      <div className="sr-only">
      <table>
        <caption>Venta promedio por día y hora</caption>
        <thead>
          <tr>
            <th scope="col">Día</th>
            {mapa.horas.map((h) => (
              <th key={h} scope="col">
                {textoHora(h)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {mapa.filas.map((f) => (
            <tr key={f.dow}>
              <th scope="row">{f.dia}</th>
              {f.celdas.map((c) => (
                <td key={c.hora}>{sol(c.promedio)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      </div>
    </div>
  );
}

function Dato({ titulo, valor, nota, nivel: nv }: { titulo: string; valor: string; nota: string; nivel: Nivel }) {
  return (
    <li className="rounded-[20px] border-l-[6px] bg-cielo px-4 py-3" style={{ borderLeftColor: NIVELES[nv].fondo }}>
      <p className="text-[15px] font-semibold text-tinta-2">{titulo}</p>
      <p className="text-[19px] font-bold">{valor}</p>
      <p className="text-[14px] text-tinta-2">{nota}</p>
    </li>
  );
}
