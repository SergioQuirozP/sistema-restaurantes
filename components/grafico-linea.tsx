"use client";

const formatos = new Map<number, Intl.NumberFormat>();
function soles(v: number, d: number) {
  if (!formatos.has(d)) formatos.set(d, new Intl.NumberFormat("en-US", { minimumFractionDigits: Math.min(d, 2), maximumFractionDigits: d }));
  return `S/ ${formatos.get(d)!.format(v)}`;
}

import { useId, useMemo, useRef, useState } from "react";

export interface PuntoLinea {
  fecha: string; // ISO
  valor: number;
  etiqueta?: string; // texto del tooltip
}

/**
 * Línea de una sola serie (sin leyenda): trazo de 2 px, grilla tenue, cruz + tooltip al pasar,
 * y una tabla equivalente para lectores de pantalla.
 */
export function GraficoLinea({
  titulo,
  puntos,
  decimales = 2,
  alto = 240,
}: {
  titulo: string;
  puntos: PuntoLinea[];
  /** Cuántos decimales mostrar en soles (los costos por gramo necesitan más). */
  decimales?: number;
  alto?: number;
}) {
  const id = useId();
  const caja = useRef<SVGSVGElement>(null);
  const [activo, setActivo] = useState<number | null>(null);
  const ancho = 640;
  const m = { izq: 64, der: 16, arr: 16, aba: 32 };

  const datos = useMemo(() => [...puntos].sort((a, b) => a.fecha.localeCompare(b.fecha)), [puntos]);
  if (datos.length === 0) return <p className="text-tinta-2">Todavía no hay cambios de costo.</p>;

  const ts = datos.map((p) => new Date(p.fecha).getTime());
  const t0 = Math.min(...ts);
  const t1 = Math.max(...ts);
  const vals = datos.map((p) => p.valor);
  let v0 = Math.min(...vals);
  let v1 = Math.max(...vals);
  if (v0 === v1) {
    v0 = v0 * 0.9;
    v1 = v1 * 1.1 || 1;
  }
  const pad = (v1 - v0) * 0.15;
  v0 = Math.max(0, v0 - pad);
  v1 = v1 + pad;
  const x = (t: number) => (t1 === t0 ? (m.izq + ancho - m.der) / 2 : m.izq + ((t - t0) / (t1 - t0)) * (ancho - m.izq - m.der));
  const y = (v: number) => m.arr + (1 - (v - v0) / (v1 - v0)) * (alto - m.arr - m.aba);
  const marcas = [0, 1, 2, 3].map((i) => v0 + ((v1 - v0) * i) / 3);
  const ruta = datos.map((p, i) => `${i ? "L" : "M"}${x(ts[i]).toFixed(1)},${y(p.valor).toFixed(1)}`).join(" ");
  const fechaCorta = (s: string) => new Date(s).toLocaleDateString("es-PE", { day: "numeric", month: "short", timeZone: "America/Lima" });

  function mover(clientX: number) {
    const r = caja.current!.getBoundingClientRect();
    const px = ((clientX - r.left) / r.width) * ancho;
    let mejor = 0;
    for (let i = 1; i < datos.length; i++) if (Math.abs(x(ts[i]) - px) < Math.abs(x(ts[mejor]) - px)) mejor = i;
    setActivo(mejor);
  }

  const a = activo !== null ? datos[activo] : null;

  return (
    <figure className="relative m-0">
      <figcaption id={id} className="mb-3 font-semibold">
        {titulo}
      </figcaption>
      <svg
        ref={caja}
        viewBox={`0 0 ${ancho} ${alto}`}
        className="h-auto w-full touch-none overflow-visible"
        role="img"
        aria-labelledby={id}
        onPointerMove={(e) => mover(e.clientX)}
        onPointerDown={(e) => mover(e.clientX)}
        onPointerLeave={() => setActivo(null)}
      >
        {marcas.map((v, i) => (
          <g key={i}>
            <line x1={m.izq} x2={ancho - m.der} y1={y(v)} y2={y(v)} stroke="var(--color-cielo-2)" strokeWidth={1} />
            <text x={m.izq - 8} y={y(v) + 4} textAnchor="end" className="num fill-[var(--color-tinta-3)] text-[12px]">
              {soles(v, decimales)}
            </text>
          </g>
        ))}
        <text x={m.izq} y={alto - 8} className="fill-[var(--color-tinta-3)] text-[12px]">
          {fechaCorta(datos[0].fecha)}
        </text>
        {datos.length > 1 && (
          <text x={ancho - m.der} y={alto - 8} textAnchor="end" className="fill-[var(--color-tinta-3)] text-[12px]">
            {fechaCorta(datos[datos.length - 1].fecha)}
          </text>
        )}
        <path d={ruta} fill="none" stroke="var(--color-luvio)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
        {datos.map((p, i) => (
          <circle key={i} cx={x(ts[i])} cy={y(p.valor)} r={activo === i ? 6 : 4} fill="var(--color-luvio)" stroke="white" strokeWidth={2} />
        ))}
        {a && activo !== null && (
          <line x1={x(ts[activo])} x2={x(ts[activo])} y1={m.arr} y2={alto - m.aba} stroke="var(--color-tinta-3)" strokeDasharray="3 3" strokeWidth={1} />
        )}
      </svg>
      {a && activo !== null && (
        <div
          className="pointer-events-none absolute z-10 rounded-[14px] bg-tinta px-3 py-2 text-[14px] text-white shadow-lg"
          style={{ left: `${(x(ts[activo]) / ancho) * 100}%`, top: 32, transform: `translateX(${x(ts[activo]) > ancho * 0.7 ? "-100%" : "8px"})` }}
        >
          <p className="num font-semibold">{soles(a.valor, decimales)}</p>
          <p className="opacity-80">{a.etiqueta ?? fechaCorta(a.fecha)}</p>
        </div>
      )}
      <table className="sr-only">
        <caption>{titulo}</caption>
        <thead>
          <tr>
            <th>Fecha</th>
            <th>Valor</th>
          </tr>
        </thead>
        <tbody>
          {datos.map((p, i) => (
            <tr key={i}>
              <td>{fechaCorta(p.fecha)}</td>
              <td>{soles(p.valor, decimales)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
