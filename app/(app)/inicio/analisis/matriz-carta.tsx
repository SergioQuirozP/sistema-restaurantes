"use client";

import Link from "next/link";
import { useState } from "react";
import { GRUPOS, type Clasificacion, type GrupoCarta, type PlatoClasificado } from "@/lib/analisis";
import { sol } from "@/lib/formato";
import { claseTono, cx } from "@/components/ui";

const ORDEN: GrupoCarta[] = ["estrella", "caballito", "joya", "revisar"];

/** Gráfico de dispersión: a la derecha lo que más se vende, arriba lo que más deja. Un solo color: el cuadrante dice el grupo. */
export function MatrizCarta({ datos }: { datos: Clasificacion }) {
  const [activo, setActivo] = useState<string | null>(null);
  const W = 960;
  const H = 420;
  const m = { izq: 64, der: 20, arr: 20, aba: 44 };
  const pw = W - m.izq - m.der;
  const ph = H - m.arr - m.aba;

  const xs = datos.platos.map((p) => p.cantidad);
  const ys = datos.platos.map((p) => p.porUnidad);
  const xMax = Math.max(datos.umbralPopularidad * 2, ...xs) * 1.06 || 1;
  const yMin = Math.min(0, ...ys);
  const yMax = Math.max(datos.margenPromedio * 2, ...ys) * 1.08 || 1;
  const x = (v: number) => m.izq + (v / xMax) * pw;
  const y = (v: number) => m.arr + ph - ((v - yMin) / (yMax - yMin)) * ph;
  const ux = x(datos.umbralPopularidad);
  const uy = y(datos.margenPromedio);
  const marcasY = paso(yMin, yMax, 4);
  const marcasX = paso(0, xMax, 5);
  const plato = datos.platos.find((p) => p.producto_id === activo) ?? null;

  return (
    <div className="flex flex-col gap-5">
      {/* En celular el gráfico queda muy chico: las listas de abajo dicen lo mismo. */}
      <div className="relative hidden sm:block">
        <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label="Platos según cuánto se venden y cuánto dejan. La misma información está en las listas de abajo." onMouseLeave={() => setActivo(null)}>
          {/* Cuadrantes: un fondo muy tenue solo para Estrellas, el grupo que se busca. */}
          <rect x={ux} y={m.arr} width={m.izq + pw - ux} height={uy - m.arr} fill="var(--color-luvio)" opacity={0.05} />
          {marcasY.map((v) => (
            <g key={`y${v}`}>
              <line x1={m.izq} x2={m.izq + pw} y1={y(v)} y2={y(v)} stroke="var(--color-cielo-2)" strokeWidth={1} />
              <text x={m.izq - 8} y={y(v)} textAnchor="end" dominantBaseline="middle" className="fill-tinta-2 text-[13px] tabular-nums">
                {sol(v).replace(".00", "")}
              </text>
            </g>
          ))}
          {marcasX.map((v) => (
            <text key={`x${v}`} x={x(v)} y={m.arr + ph + 20} textAnchor="middle" className="fill-tinta-2 text-[13px] tabular-nums">
              {Math.round(v)}
            </text>
          ))}
          <text x={m.izq + pw} y={H - 4} textAnchor="end" className="fill-tinta-2 text-[13px]">
            platos vendidos →
          </text>
          <text x={m.izq - 56} y={m.arr - 6} className="fill-tinta-2 text-[13px]">
            ↑ te deja por plato
          </text>
          <line x1={ux} x2={ux} y1={m.arr} y2={m.arr + ph} stroke="var(--color-tinta-3)" strokeWidth={1.5} strokeDasharray="5 5" />
          <line x1={m.izq} x2={m.izq + pw} y1={uy} y2={uy} stroke="var(--color-tinta-3)" strokeWidth={1.5} strokeDasharray="5 5" />
          <Esquina x={m.izq + pw - 8} y={m.arr + 18} ancla="end" texto="Estrellas" />
          <Esquina x={m.izq + pw - 8} y={m.arr + ph - 10} ancla="end" texto="Caballitos de batalla" />
          <Esquina x={m.izq + 8} y={m.arr + 18} ancla="start" texto="Joyas escondidas" />
          <Esquina x={m.izq + 8} y={m.arr + ph - 10} ancla="start" texto="Para revisar" />
          {datos.platos.map((p) => (
            <g key={p.producto_id} onMouseEnter={() => setActivo(p.producto_id)} onClick={() => setActivo(activo === p.producto_id ? null : p.producto_id)} className="cursor-pointer">
              {/* Zona de toque más grande que el punto. */}
              <circle cx={x(p.cantidad)} cy={y(p.porUnidad)} r={14} fill="transparent" />
              <circle
                cx={x(p.cantidad)}
                cy={y(p.porUnidad)}
                r={activo === p.producto_id ? 8 : 6}
                fill={p.sinVentas ? "white" : "var(--color-luvio)"}
                stroke={p.sinVentas ? "var(--color-luvio)" : "white"}
                strokeWidth={2}
              />
            </g>
          ))}
        </svg>
        {plato && (
          <div
            className="pointer-events-none absolute z-10 w-56 rounded-[14px] border border-cielo-2 bg-white px-3 py-2 text-[15px] shadow-[0_12px_28px_-14px_rgba(15,23,42,.35)]"
            style={{
              left: `clamp(0px, ${(x(plato.cantidad) / W) * 100}% - 7rem, 100% - 14rem)`,
              top: `calc(${(y(plato.porUnidad) / H) * 100}% + 14px)`,
            }}
          >
            <p className="font-bold [overflow-wrap:anywhere]">{plato.nombre}</p>
            <p className="tabular-nums">
              {plato.cantidad} vendidos · <span className="num font-semibold">{sol(plato.porUnidad)}</span> por plato
            </p>
            <p className="text-tinta-2">{GRUPOS[plato.grupo].titulo}</p>
          </div>
        )}
      </div>
      <p className="-mt-2 hidden text-[14px] text-tinta-2 sm:block">
        Las líneas marcan lo normal en tu carta: {Math.round(datos.umbralPopularidad)} platos vendidos y {sol(datos.margenPromedio)} de ganancia por plato. Los puntos
        blancos no se vendieron en estas 4 semanas.
      </p>

      <div className="grid gap-3 md:grid-cols-2">
        {ORDEN.map((g) => (
          <Grupo key={g} grupo={g} platos={datos.platos.filter((p) => p.grupo === g)} resaltar={setActivo} />
        ))}
      </div>
    </div>
  );
}

function Grupo({ grupo, platos, resaltar }: { grupo: GrupoCarta; platos: PlatoClasificado[]; resaltar: (id: string | null) => void }) {
  const info = GRUPOS[grupo];
  const orden = [...platos].sort((a, b) => (grupo === "joya" || grupo === "estrella" ? b.porUnidad - a.porUnidad : b.cantidad - a.cantidad));
  return (
    <section aria-label={info.titulo} className="flex flex-col rounded-[22px] border border-cielo-2 bg-white p-4">
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="text-[18px] font-bold">{info.titulo}</h3>
        <span className="text-[15px] text-tinta-2 tabular-nums">
          {platos.length} {platos.length === 1 ? "plato" : "platos"}
        </span>
      </div>
      <p className="text-[15px] text-tinta-2">{info.resumen}</p>
      <p className="mt-1 text-[15px] font-semibold">{info.accion}</p>
      {platos.length === 0 ? (
        <p className="mt-3 text-[15px] text-tinta-3">Ninguno por ahora.</p>
      ) : (
        <ul className="mt-3 flex flex-col">
          {orden.map((p) => (
            <li key={p.producto_id} onMouseEnter={() => resaltar(p.producto_id)} onMouseLeave={() => resaltar(null)}>
              <Link href={`/carta/${p.producto_id}`} className="presionable flex items-baseline gap-3 rounded-[14px] px-2 py-1.5 hover:bg-cielo">
                <span className="min-w-0 flex-1 text-[16px] [overflow-wrap:anywhere]">{p.nombre}</span>
                <span className="shrink-0 text-[14px] text-tinta-2 tabular-nums">{p.sinVentas ? "sin ventas" : `${p.cantidad} vend.`}</span>
                <span className={cx("num w-20 shrink-0 text-right text-[15px] font-semibold tabular-nums", claseTono(p.porUnidad < 0 ? "mal" : "neutro"))}>
                  {sol(p.porUnidad)}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Esquina({ x, y, ancla, texto }: { x: number; y: number; ancla: "start" | "end"; texto: string }) {
  return (
    <text x={x} y={y} textAnchor={ancla} className="fill-tinta-2 text-[14px] font-semibold">
      {texto}
    </text>
  );
}

/** Marcas redondas para un eje. */
function paso(min: number, max: number, cuantas: number): number[] {
  const bruto = (max - min) / cuantas;
  const mag = 10 ** Math.floor(Math.log10(bruto || 1));
  const p = [1, 2, 2.5, 5, 10].map((k) => k * mag).find((k) => k >= bruto) ?? bruto;
  const out: number[] = [];
  for (let v = Math.ceil(min / p) * p; v <= max + 1e-9; v += p) out.push(Math.round(v * 100) / 100);
  return out;
}
