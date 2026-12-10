import type { Metadata } from "next";
import Link from "next/link";
import { AlertTriangle, ArrowRight, Receipt, TrendingDown } from "lucide-react";
import { consultar, requerirOperador } from "@/lib/auth/contexto";
import { menuPara } from "@/lib/navegacion";
import { puedeVerCosteo } from "@/lib/auth/permisos";
import { hoyLima, pctCorto as pct, sol } from "@/lib/formato";
import { BotonEnlace, Tarjeta, cx } from "@/components/ui";

export const metadata: Metadata = { title: "Inicio" };

const PERIODOS = [
  { id: "hoy", texto: "Hoy", anterior: "ayer" },
  { id: "semana", texto: "Esta semana", anterior: "la semana pasada" },
  { id: "mes", texto: "Este mes", anterior: "el mes pasado" },
] as const;
type IdPeriodo = (typeof PERIODOS)[number]["id"];

/** Rango del periodo en fechas de Lima. La semana empieza el lunes. */
function rango(p: IdPeriodo) {
  const hoy = hoyLima();
  const d = new Date(`${hoy}T12:00:00Z`);
  if (p === "semana") d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  if (p === "mes") d.setUTCDate(1);
  return { desde: d.toISOString().slice(0, 10), hasta: hoy };
}

interface CanalPlato {
  canal: string;
  precio: number;
  precio_neto: number;
  costo: number;
  comision: number;
  ganancia: number;
  margen_pct: number | null;
  sobre_umbral: boolean;
}
interface Plato {
  producto_id: string;
  producto: string;
  categoria: string;
  mejor_canal: string;
  ganancia: number;
  canales: CanalPlato[];
}
/** Lo completa el prompt 2 (ventas). */
interface Ventas {
  ingresos: number;
  inversion: number;
  quedo: number;
  platos: number;
  ticket: number;
  previo: { ingresos: number; inversion: number; quedo: number; platos: number; ticket: number };
}
interface Resumen {
  hay_ventas: boolean;
  ventas: Ventas | null;
  platos: Plato[];
  alertas: { productos: number; sobre_umbral: number; sin_precio: number; sin_receta: number; pierden: number; food_cost_max_pct: number | null; food_cost_promedio: number | null };
}

const MOSTRAR = 10;

export default async function PaginaInicio({ searchParams }: PageProps<"/inicio">) {
  const { operador, restaurante } = await requerirOperador();
  const primerNombre = operador.nombre.split(" ")[0];
  const sp = await searchParams;
  const periodo = PERIODOS.find((p) => p.id === sp.periodo) ?? PERIODOS[0];

  if (!puedeVerCosteo(operador.rol)) {
    const primero = menuPara(operador.rol).find((i) => i.href !== "/inicio");
    return (
      <>
        <Saludo nombre={primerNombre} texto={`Estás en ${restaurante.nombre}. Lo que puedes hacer está en el menú.`} />
        {primero && (
          <Tarjeta className="entrada-2 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-[18px]">
              Empieza por <strong>{primero.texto}</strong>.
            </p>
            <BotonEnlace href={primero.href}>
              Ir a {primero.texto} <ArrowRight aria-hidden size={18} />
            </BotonEnlace>
          </Tarjeta>
        )}
      </>
    );
  }

  const { desde, hasta } = rango(periodo.id);
  const [{ r }] = await consultar((c, x) => c.q<{ r: Resumen }>("select public.resumen_inicio($1, $2::date, $3::date) as r", [x.restaurante.id, desde, hasta]));
  const a = r.alertas;

  return (
    <>
      <Saludo nombre={primerNombre} texto={r.hay_ventas ? "Así va la plata de tu local." : "Así te quedará la plata cuando empieces a vender."} />

      {r.ventas && (
        <>
          <nav aria-label="Periodo" className="mb-5 flex gap-2 overflow-x-auto pb-1">
            {PERIODOS.map((p) => (
              <Link
                key={p.id}
                href={p.id === "hoy" ? "/inicio" : `/inicio?periodo=${p.id}`}
                aria-current={p.id === periodo.id ? "page" : undefined}
                className={cx(
                  "presionable inline-flex min-h-12 shrink-0 items-center rounded-full px-5 font-semibold whitespace-nowrap",
                  p.id === periodo.id ? "bg-tinta text-white" : "bg-white/75 text-tinta-2 hover:text-tinta",
                )}
              >
                {p.texto}
              </Link>
            ))}
          </nav>
          <section aria-label="Resumen del periodo" className="entrada-2 mb-8 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Numero titulo="Ingresos" detalle="sin impuestos" valor={sol(r.ventas.ingresos)} actual={r.ventas.ingresos} previo={r.ventas.previo.ingresos} anterior={periodo.anterior} />
            <Numero titulo="Inversión en insumos" detalle="lo que costó lo vendido" valor={sol(r.ventas.inversion)} actual={r.ventas.inversion} previo={r.ventas.previo.inversion} anterior={periodo.anterior} subirEsMalo />
            <Numero
              titulo="Te quedó"
              detalle={r.ventas.ingresos > 0 ? `${pct((r.ventas.quedo / r.ventas.ingresos) * 100)} de lo que vendiste` : ""}
              valor={sol(r.ventas.quedo)}
              actual={r.ventas.quedo}
              previo={r.ventas.previo.quedo}
              anterior={periodo.anterior}
              destacado
            />
            <Numero
              titulo="Platos vendidos"
              detalle={`ticket promedio ${sol(r.ventas.ticket)}`}
              valor={r.ventas.platos.toLocaleString("en-US")}
              actual={r.ventas.platos}
              previo={r.ventas.previo.platos}
              anterior={periodo.anterior}
            />
          </section>
        </>
      )}

      {!r.hay_ventas && (
        <section aria-label="Antes de vender" className="entrada-2 mb-8 grid grid-cols-2 gap-3 sm:grid-cols-3">
          <Dato titulo="Platos en tu carta" valor={String(a.productos)} />
          <Dato titulo="Food cost promedio" valor={a.food_cost_promedio === null ? "—" : pct(a.food_cost_promedio)} nota={a.food_cost_max_pct === null ? undefined : `Tu límite: ${pct(a.food_cost_max_pct)}`} />
          <Dato ancho titulo="Ventas" valor="Aún no hay" nota="Cuando vendas, aquí verás ingresos, lo que te quedó y platos vendidos." />
        </section>
      )}

      {(a.sobre_umbral > 0 || a.sin_precio > 0 || a.sin_receta > 0 || a.pierden > 0) && (
        <section aria-label="Alertas" className="entrada-2 mb-8 flex flex-wrap gap-2">
          {a.pierden > 0 && <Alerta href="/costeo?orden=margen&dir=asc" icono="baja" texto={`${a.pierden} ${a.pierden === 1 ? "plato te hace perder" : "platos te hacen perder"} plata en algún canal`} grave />}
          {a.sobre_umbral > 0 && <Alerta href="/costeo?rojo=1&orden=food_cost&dir=desc" icono="alerta" texto={`${a.sobre_umbral} ${a.sobre_umbral === 1 ? "plato pasa" : "platos pasan"} tu límite de food cost`} grave />}
          {a.sin_precio > 0 && <Alerta href="/carta" icono="ticket" texto={`${a.sin_precio} sin precio`} />}
          {a.sin_receta > 0 && <Alerta href="/carta" icono="ticket" texto={`${a.sin_receta} sin receta`} />}
        </section>
      )}

      <LoQueDeja platos={r.platos} antesDeVender={!r.hay_ventas} />
    </>
  );
}

function Saludo({ nombre, texto }: { nombre: string; texto: string }) {
  return (
    <header className="entrada mb-6 sm:mb-8">
      <h1 className="font-[family-name:var(--font-titulo)] text-[40px] leading-[1.02] font-bold tracking-[-0.035em] sm:text-[52px]">Hola, {nombre}</h1>
      <p className="mt-2 text-[18px] text-tinta-2">{texto}</p>
    </header>
  );
}

/** Número grande comparado con el periodo anterior. Texto en tinta; la flecha y el signo dicen si subió o bajó. */
function Numero({
  titulo,
  detalle,
  valor,
  actual,
  previo,
  anterior,
  subirEsMalo,
  destacado,
}: {
  titulo: string;
  detalle: string;
  valor: string;
  actual: number;
  previo: number;
  anterior: string;
  subirEsMalo?: boolean;
  destacado?: boolean;
}) {
  const cambio = previo > 0 ? ((actual - previo) / previo) * 100 : null;
  const bueno = cambio === null || cambio === 0 ? null : cambio > 0 !== Boolean(subirEsMalo);
  return (
    <div className={cx("vidrio flex min-w-0 flex-col rounded-[24px] p-4 sm:p-5", destacado && "ring-2 ring-luvio/30")}>
      <p className="text-[15px] font-semibold text-tinta-2">{titulo}</p>
      <p className="num mt-1 font-[family-name:var(--font-titulo)] text-[30px] leading-[1.05] font-bold tracking-[-0.03em] whitespace-normal [overflow-wrap:anywhere] sm:text-[36px]">{valor}</p>
      {detalle && <p className="mt-1 text-[14px] text-tinta-2">{detalle}</p>}
      <p className={cx("num mt-2 text-[14px] font-semibold", bueno === null ? "text-tinta-2" : bueno ? "text-bien" : "text-mal")}>
        {cambio === null ? `Sin datos de ${anterior}` : `${cambio > 0 ? "▲ +" : cambio < 0 ? "▼ −" : ""}${pct(Math.abs(cambio))} vs. ${anterior}`}
      </p>
    </div>
  );
}

function Dato({ titulo, valor, nota, ancho }: { titulo: string; valor: string; nota?: string; ancho?: boolean }) {
  return (
    <div className={cx("vidrio flex min-w-0 flex-col rounded-[24px] p-4 sm:p-5", ancho && "col-span-2 sm:col-span-1")}>
      <p className="text-[15px] font-semibold text-tinta-2">{titulo}</p>
      <p className="num mt-1 font-[family-name:var(--font-titulo)] text-[28px] leading-[1.05] font-bold tracking-[-0.03em] whitespace-normal [overflow-wrap:anywhere] sm:text-[32px]">{valor}</p>
      {nota && <p className="mt-1.5 text-[14px] leading-snug text-tinta-2">{nota}</p>}
    </div>
  );
}

function Alerta({ href, texto, icono, grave }: { href: string; texto: string; icono: "alerta" | "baja" | "ticket"; grave?: boolean }) {
  const Icono = icono === "alerta" ? AlertTriangle : icono === "baja" ? TrendingDown : Receipt;
  return (
    <Link
      href={href}
      className={cx(
        "presionable inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-[15px] font-semibold",
        grave ? "bg-mal-suave text-mal" : "bg-atento-suave text-atento",
      )}
    >
      <Icono aria-hidden size={17} strokeWidth={2.2} />
      {texto}
      <ArrowRight aria-hidden size={15} />
    </Link>
  );
}

/**
 * "Lo que te deja cada plato": una barra por plato (una sola serie, un solo color, empieza en cero),
 * con el valor escrito al lado. Al tocar un plato se abre el detalle por canal y se marca el mejor.
 */
function LoQueDeja({ platos, antesDeVender }: { platos: Plato[]; antesDeVender: boolean }) {
  if (platos.length === 0) {
    return (
      <Tarjeta>
        <h2 className="text-[22px] font-bold tracking-[-0.01em]">Lo que te deja cada plato</h2>
        <p className="mt-2 text-tinta-2">Cuando tus platos tengan receta y precio, aquí verás cuánto te queda por cada uno.</p>
        <BotonEnlace href="/carta" variante="secundario" className="mt-4">
          Ir a la carta
        </BotonEnlace>
      </Tarjeta>
    );
  }
  const maximo = Math.max(...platos.map((p) => p.ganancia), 0.01);
  const visibles = platos.slice(0, MOSTRAR);
  return (
    <section aria-labelledby="titulo-platos" className="entrada-3">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3 px-1">
        <div>
          <h2 id="titulo-platos" className="text-[24px] leading-tight font-bold tracking-[-0.02em]">
            {antesDeVender ? "Así te quedará la plata por cada plato que vendas" : "Lo que te deja cada plato"}
          </h2>
          <p className="mt-1 text-[15px] text-tinta-2">Precio sin impuestos − insumos − comisiones, en el canal que más te deja. Toca un plato para ver cada canal.</p>
        </div>
        {platos.length > MOSTRAR && (
          <Link href="/costeo?orden=margen&dir=desc" className="text-[15px] font-semibold text-luvio hover:text-luvio-hondo">
            Ver los {platos.length} platos →
          </Link>
        )}
      </div>
      <ul className="flex flex-col gap-2">
        {visibles.map((p) => (
          <li key={p.producto_id}>
            <FilaPlato p={p} maximo={maximo} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function FilaPlato({ p, maximo }: { p: Plato; maximo: number }) {
  const pierde = p.ganancia < 0;
  const ancho = pierde ? 0 : Math.max(1.5, (p.ganancia / maximo) * 100);
  return (
    <details className="fila group rounded-[22px] [&_summary::-webkit-details-marker]:hidden">
      <summary className="flex cursor-pointer list-none flex-col gap-2 px-4 py-3.5 sm:px-5">
        <div className="flex items-baseline justify-between gap-3">
          <p className="min-w-0 font-semibold [overflow-wrap:anywhere]">
            {p.producto} <span className="font-normal text-tinta-2">· {p.categoria}</span>
          </p>
          <p className={cx("num shrink-0 text-right font-bold", pierde && "text-mal")}>
            {pierde ? `Pierdes ${sol(Math.abs(p.ganancia))}` : sol(p.ganancia)}
            <span className="font-normal text-tinta-2"> por plato</span>
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div className="h-2.5 flex-1 rounded-full bg-cielo" aria-hidden>
            <div className="h-full rounded-l-full rounded-r-[4px] bg-luvio" style={{ width: `${ancho}%` }} />
          </div>
          <span className="shrink-0 text-[14px] text-tinta-2">
            Mejor en <strong className="text-tinta">{p.mejor_canal}</strong>
          </span>
          <span aria-hidden className="text-tinta-3 transition-transform duration-150 group-open:rotate-90">
            ›
          </span>
        </div>
      </summary>
      <div className="overflow-x-auto px-4 pb-4 sm:px-5">
        <table className="tabla num w-full min-w-[520px] text-[15px]">
          <caption className="sr-only">Lo que te deja {p.producto} en cada canal</caption>
          <thead>
            <tr>
              <th scope="col">Canal</th>
              <th scope="col" className="!text-right">
                Precio sin impuestos
              </th>
              <th scope="col" className="!text-right">
                − Insumos
              </th>
              <th scope="col" className="!text-right">
                − Comisión
              </th>
              <th scope="col" className="!text-right">
                Te queda
              </th>
            </tr>
          </thead>
          <tbody>
            {p.canales.map((c, i) => (
              <tr key={c.canal}>
                <th scope="row" className="font-semibold">
                  {c.canal}
                  {i === 0 && c.ganancia > 0 && <span className="resaltado ml-2 text-[13px]">el mejor</span>}
                </th>
                <td className="text-right">{sol(c.precio_neto)}</td>
                <td className="text-right">{sol(c.costo)}</td>
                <td className="text-right">{c.comision > 0 ? sol(c.comision) : "—"}</td>
                <td className={cx("text-right font-bold", c.ganancia < 0 && "text-mal")}>{sol(c.ganancia)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}
