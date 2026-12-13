"use client";

import { useRef, useState, type MouseEvent } from "react";
import { textoHora, type MapaCalor } from "@/lib/analisis";
import { sol } from "@/lib/formato";
import { cx } from "@/components/ui";

const CORTO = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];

/** Un solo tono (azul de la marca), de claro a oscuro según la venta. Sin venta: gris. */
function color(v: number, max: number) {
  if (v <= 0 || max <= 0) return "var(--color-cielo)";
  const p = Math.round(12 + (v / max) * 88);
  return `color-mix(in oklab, var(--color-luvio) ${p}%, #eef0ff)`;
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

  return (
    <div className="flex flex-col gap-4">
      <ul className="grid gap-2 sm:grid-cols-3">
        {mapa.mejor && (
          <Dato titulo="Tu mejor hora" valor={`${mapa.mejor.dia}, ${textoHora(mapa.mejor.hora)}`} nota={`${sol(mapa.mejor.promedio)} en esa hora, en promedio`} />
        )}
        {mapa.mejorDia && <Dato titulo="Tu día más fuerte" valor={mapa.mejorDia.dia} nota={`${sol(mapa.mejorDia.promedio)} al día, en promedio`} />}
        {mapa.peorDia && (
          <Dato titulo="Tu día más flojo" valor={mapa.peorDia.dia} nota={`${sol(mapa.peorDia.promedio)} al día. Una promoción ese día puede ayudar.`} />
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
                return (
                  <span
                    key={c.hora}
                    onMouseEnter={(e) => elegir(e, f.dow, c.hora)}
                    onClick={(e) => elegir(e, f.dow, c.hora, true)}
                    className={cx("h-9 rounded-[4px] sm:h-10", on && "outline-2 outline-offset-1 outline-tinta")}
                    style={{ background: color(c.promedio, mapa.max) }}
                  />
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
            <p className="text-tinta-2 tabular-nums">
              {celda.pedidos} {celda.pedidos === 1 ? "pedido" : "pedidos"} en {fila.veces} {fila.dia.toLowerCase()}s
            </p>
          </div>
        )}
      </div>

      <div className="flex items-center gap-3 text-[14px] text-tinta-2" aria-hidden>
        <span>Menos</span>
        <span className="h-2.5 w-40 rounded-full" style={{ background: `linear-gradient(90deg, ${color(0.01, 1)}, ${color(1, 1)})` }} />
        <span>Más ({sol(mapa.max)} por hora)</span>
      </div>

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

function Dato({ titulo, valor, nota }: { titulo: string; valor: string; nota: string }) {
  return (
    <li className="rounded-[20px] bg-cielo px-4 py-3">
      <p className="text-[15px] font-semibold text-tinta-2">{titulo}</p>
      <p className="text-[19px] font-bold">{valor}</p>
      <p className="text-[14px] text-tinta-2">{nota}</p>
    </li>
  );
}
