import Link from "next/link";
import { Star, TrendingUp, Megaphone, RefreshCw, type LucideIcon } from "lucide-react";
import { type Clasificacion, type GrupoCarta, type PlatoClasificado } from "@/lib/analisis";
import { sol } from "@/lib/formato";
import { cx } from "@/components/ui";

const GRUPOS: { id: GrupoCarta; icono: LucideIcon; titulo: string; pregunta: string; hacer: string; tinte: string }[] = [
  {
    id: "estrella",
    icono: Star,
    titulo: "Tus estrellas",
    pregunta: "Se venden mucho y dejan buena ganancia.",
    hacer: "Cuídalos: misma receta y porción, buen lugar en la carta y que nunca se agoten.",
    tinte: "bg-bien-suave text-bien",
  },
  {
    id: "caballito",
    icono: TrendingUp,
    titulo: "Se venden mucho, pero dejan poco",
    pregunta: "La gente los pide, pero cada uno te deja menos que lo normal.",
    hacer: "Súbeles un poco el precio, o baja el costo de la receta o del empaque.",
    tinte: "bg-luvio-suave text-luvio-hondo",
  },
  {
    id: "joya",
    icono: Megaphone,
    titulo: "Dejan buena ganancia, pero se venden poco",
    pregunta: "Cada uno te deja bien, pero casi nadie los pide.",
    hacer: "Recomiéndalos al tomar el pedido, ponlos primero en la carta o arma un combo.",
    tinte: "bg-atento-suave text-atento",
  },
  {
    id: "revisar",
    icono: RefreshCw,
    titulo: "Se venden poco y dejan poco",
    pregunta: "Ni se piden mucho ni te dejan mucho.",
    hacer: "Cámbiales la receta o el precio, o piensa en sacarlos de la carta.",
    tinte: "bg-mal-suave text-mal",
  },
];

/** Ingeniería de menú explicada en simple: cuatro grupos, cada uno con qué hacer y cada plato con su dato. */
export function MatrizCarta({ datos }: { datos: Clasificacion }) {
  const maxVendidos = Math.max(1, ...datos.platos.map((p) => p.cantidad));
  return (
    <div className="flex flex-col gap-4">
      <div className="rounded-[20px] bg-cielo px-4 py-3 text-[16px]">
        <p className="font-semibold">Cómo se lee</p>
        <p className="text-tinta-2">
          Comparamos cada plato con el resto de tu carta. En estas 4 semanas, lo normal fue vender{" "}
          <span className="font-semibold text-tinta tabular-nums">{Math.round(datos.umbralPopularidad)} o más</span> de un plato y que cada uno deje{" "}
          <span className="num font-semibold text-tinta tabular-nums">{sol(datos.margenPromedio)}</span> de ganancia real. Según eso, cada plato cae en uno de estos 4 grupos.
        </p>
      </div>
      <div className="grid gap-3 lg:grid-cols-2">
        {GRUPOS.map((g) => (
          <Grupo key={g.id} g={g} platos={datos.platos.filter((p) => p.grupo === g.id)} max={maxVendidos} promedio={datos.margenPromedio} />
        ))}
      </div>
    </div>
  );
}

function Grupo({ g, platos, max, promedio }: { g: (typeof GRUPOS)[number]; platos: PlatoClasificado[]; max: number; promedio: number }) {
  const Icono = g.icono;
  const orden = [...platos].sort((a, b) => b.cantidad - a.cantidad || b.porUnidad - a.porUnidad);
  return (
    <section aria-labelledby={`g-${g.id}`} className="flex flex-col rounded-[22px] border border-cielo-2 bg-white p-4 sm:p-5">
      <div className="flex items-start gap-3">
        <span className={cx("grid size-11 shrink-0 place-items-center rounded-full", g.tinte)} aria-hidden>
          <Icono className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-2">
            <h3 id={`g-${g.id}`} className="text-[18px] leading-tight font-bold">
              {g.titulo}
            </h3>
            <span className="shrink-0 text-[15px] text-tinta-2 tabular-nums">
              {platos.length} {platos.length === 1 ? "plato" : "platos"}
            </span>
          </div>
          <p className="text-[15px] text-tinta-2">{g.pregunta}</p>
        </div>
      </div>
      <p className="mt-3 rounded-[14px] bg-cielo px-3 py-2 text-[15px]">
        <span className="font-semibold">Qué hacer:</span> {g.hacer}
      </p>
      {platos.length === 0 ? (
        <p className="mt-3 text-[15px] text-tinta-3">Ningún plato por ahora.</p>
      ) : (
        <ul className="mt-3 flex flex-col gap-1">
          {orden.map((p) => (
            <li key={p.producto_id}>
              <Link href={`/carta/${p.producto_id}`} className="presionable block rounded-[14px] px-2 py-2 hover:bg-cielo">
                <span className="flex items-baseline justify-between gap-3">
                  <span className="min-w-0 font-semibold [overflow-wrap:anywhere]">{p.nombre}</span>
                  <span className="num shrink-0 text-[15px] font-semibold tabular-nums">
                    {sol(p.porUnidad)} <span className="font-normal text-tinta-2">c/u</span>
                  </span>
                </span>
                <span className="mt-1 flex items-center gap-2">
                  <span className="h-1.5 flex-1 rounded-full bg-cielo-2" aria-hidden>
                    <span className="block h-full rounded-full bg-tinta-3" style={{ width: `${(p.cantidad / max) * 100}%` }} />
                  </span>
                  <span className="shrink-0 text-right text-[14px] whitespace-nowrap text-tinta-2 tabular-nums">{p.sinVentas ? "sin ventas" : `${p.cantidad} vendidos`}</span>
                </span>
                {g.id === "caballito" && p.porUnidad < promedio && (
                  <span className="mt-1 block text-[14px] text-luvio-hondo">
                    Le faltan <span className="num font-semibold tabular-nums">{sol(promedio - p.porUnidad)}</span> por plato para dejar lo normal.
                  </span>
                )}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
