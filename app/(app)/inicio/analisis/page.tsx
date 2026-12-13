import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { consultar, requerirOperador } from "@/lib/auth/contexto";
import { inicioPara } from "@/lib/navegacion";
import { puedeVerCosteo } from "@/lib/auth/permisos";
import { costeoReal } from "@/lib/datos/cache";
import { hoyLima, pctCorto as pct, sol } from "@/lib/formato";
import { clasificarCarta, estadoResultados, mapaCalor, normalizarResultados, type CeldaCalor, type GastoFijo, type PlatoVendido } from "@/lib/analisis";
import { Seccion, Vacio, claseTono, cx, type Tono } from "@/components/ui";
import { PestanasInicio } from "../pestanas";
import { MapaCalorVista } from "./mapa-calor";
import { MatrizCarta } from "./matriz-carta";

export const metadata: Metadata = { title: "Análisis del negocio" };

const CATEGORIAS: Record<string, string> = {
  alquiler: "Alquiler",
  planilla: "Planilla",
  servicios: "Servicios",
  marketing: "Marketing",
  contador: "Contador",
  software: "Software",
  otros: "Otros",
};

function sumarDias(fecha: string, dias: number) {
  const d = new Date(`${fecha}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

const fechaCorta = new Intl.DateTimeFormat("es-PE", { day: "numeric", month: "short", timeZone: "UTC" });
const nombreMes = new Intl.DateTimeFormat("es-PE", { month: "long", timeZone: "UTC" });
const corta = (f: string) => fechaCorta.format(new Date(`${f}T12:00:00Z`)).replace(".", "");

export default async function PaginaAnalisis() {
  const { operador, restaurante } = await requerirOperador();
  if (!puedeVerCosteo(operador.rol)) redirect(inicioPara(operador.rol));

  const hoy = hoyLima();
  const mesDesde = `${hoy.slice(0, 8)}01`;
  // Ventana de 4 semanas completas que terminan ayer: cada día de la semana cuenta 4 veces.
  const desde = sumarDias(hoy, -28);
  const hasta = sumarDias(hoy, -1);
  const dia = Number(hoy.slice(8, 10));
  const diasMes = new Date(Date.UTC(Number(hoy.slice(0, 4)), Number(hoy.slice(5, 7)), 0)).getUTCDate();
  const mes = nombreMes.format(new Date(`${hoy}T12:00:00Z`)).toLowerCase();

  const [filas, [{ a }]] = await Promise.all([
    costeoReal(operador.userId, restaurante.id),
    consultar((c, x) =>
      c.q<{ a: { resultados: unknown; gastos_fijos: GastoFijo[]; calor: CeldaCalor[]; platos: PlatoVendido[] } | null }>(
        "select public.analisis_negocio($1, $2::date, $3::date, $4::date, $5::date) as a",
        [x.restaurante.id, mesDesde, hoy, desde, hasta],
      ),
    ),
  ]);

  const r = normalizarResultados(a?.resultados as Record<string, unknown> | null);
  const gastos = (a?.gastos_fijos ?? []).map((g) => ({ ...g, monto: Number(g.monto) }));
  const e = estadoResultados(r, gastos, dia, diasMes);
  const mapa = mapaCalor((a?.calor ?? []).map((c) => ({ ...c, ventas: Number(c.ventas), pedidos: Number(c.pedidos) })), desde, hasta);

  // Para los platos sin ventas, la ganancia por plato sale de la carta (salón, o el primer canal con precio).
  const base = new Map<string, number | null>();
  for (const f of filas) {
    if (f.ganancia == null) continue;
    if (!base.has(f.producto_id) || f.canal_codigo === "salon") base.set(f.producto_id, Number(f.ganancia));
  }
  const carta = clasificarCarta(a?.platos ?? [], base);

  const tonoResultado: Tono = e.resultado > 0 ? "bien" : e.resultado < 0 ? "mal" : "neutro";
  const alcanza = e.equilibrioDia !== null && e.ventaPromedioDia >= e.equilibrioDia;
  const esperadoHoy = e.equilibrioMes === null ? null : (e.equilibrioMes * dia) / diasMes;

  return (
    <>
      <header className="entrada mb-5">
        <h1 className="text-[28px] leading-[1.1] font-bold tracking-[-0.025em] sm:text-[32px]">Análisis del negocio</h1>
        <p className="mt-1 text-[18px] text-tinta-2">Cuánto te queda de verdad, cuándo vendes más y qué platos te convienen.</p>
      </header>
      <PestanasInicio activa="analisis" />

      <div className="flex flex-col gap-5">
        <Seccion
          titulo={`Resultados de ${mes}`}
          descripcion={`Lo que va del mes: ${dia} de ${diasMes} días. Los gastos fijos se cuentan solo por esos días.`}
        >
          {r.pedidos === 0 ? (
            <Vacio
              titulo="Todavía no hay ventas este mes"
              texto="Cuando cobres en el Mostrador, aquí verás cuánto te queda después de pagar insumos, comisiones y gastos fijos. Para ver un ejemplo, usa “Simular día en operación” en la barra amarilla."
            />
          ) : (
            <div className="grid gap-5 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
              <dl className="flex flex-col">
                <Linea texto="Ventas del mes" nota={`${r.pedidos.toLocaleString("en-US")} pedidos, con impuestos`} valor={e.ventas} fuerte />
                <Linea texto="IGV e impuestos" valor={-e.impuestos} />
                <Linea texto="Insumos y sub-recetas" valor={-e.insumos} />
                <Linea texto="Empaques" valor={-e.empaques} />
                <Linea texto="Comisiones de apps, delivery y tarjeta" valor={-e.comisiones} />
                <Linea
                  texto="Lo que dejan los platos"
                  nota={e.margenContribucion === null ? undefined : `${pct(e.margenContribucion * 100)} de lo vendido`}
                  valor={e.contribucion}
                  subtotal
                />
                <Linea texto="Gastos fijos" nota={`${dia} de ${diasMes} días de ${sol(e.gastosMes)} al mes`} valor={-e.gastosAlDia} />
                <div className="mt-2 flex items-end justify-between gap-3 rounded-[20px] bg-cielo px-4 py-3">
                  <dt>
                    <span className="block text-[18px] font-bold">Ganancia real del mes</span>
                    <span className="block text-[15px] text-tinta-2">lo que te queda después de todo</span>
                  </dt>
                  <dd className={cx("num shrink-0 text-[28px] leading-none font-bold tracking-[-0.02em] tabular-nums", claseTono(tonoResultado))}>{sol(e.resultado)}</dd>
                </div>
              </dl>

              <div className="flex flex-col gap-4 rounded-[24px] border border-cielo-2 bg-white p-5">
                <div>
                  <h3 className="text-[19px] font-bold">Punto de equilibrio</h3>
                  {e.equilibrioDia === null ? (
                    <p className="mt-1 text-tinta-2">Con las ventas de este mes los platos no dejan ganancia, así que no se puede cubrir los gastos fijos. Revisa los precios en Carta y Costos.</p>
                  ) : (
                    <>
                      <p className="mt-2 text-[16px] text-tinta-2">Para no perder necesitas vender</p>
                      <p className="num text-[32px] leading-tight font-bold tracking-[-0.025em] tabular-nums">
                        {sol(e.equilibrioDia)} <span className="text-[18px] font-semibold text-tinta-2">al día</span>
                      </p>
                      <p className="text-[16px] text-tinta-2">{sol(e.equilibrioMes)} en el mes, para cubrir {sol(e.gastosMes)} de gastos fijos.</p>
                    </>
                  )}
                </div>
                {e.equilibrioDia !== null && e.equilibrioMes !== null && (
                  <>
                    <div>
                      <p className="text-[16px]">
                        Vas vendiendo <span className="num font-bold tabular-nums">{sol(e.ventaPromedioDia)}</span> al día:{" "}
                        <span className={cx("font-bold", claseTono(alcanza ? "bien" : "mal"))}>
                          {alcanza ? `${sol(e.ventaPromedioDia - e.equilibrioDia)} por encima` : `te faltan ${sol(e.equilibrioDia - e.ventaPromedioDia)} al día`}
                        </span>
                      </p>
                      <BarraEquilibrio vendido={e.ventas} meta={e.equilibrioMes} esperado={esperadoHoy ?? 0} />
                      <p className="mt-1 text-[14px] text-tinta-2">La marca indica cuánto deberías llevar hoy para ir a la par.</p>
                    </div>
                    {e.proyeccionResultado !== null && (
                      <p className="rounded-[18px] bg-cielo px-4 py-3 text-[16px]">
                        Si sigues así, cierras {mes} con{" "}
                        <span className={cx("num font-bold tabular-nums", claseTono(e.proyeccionResultado > 0 ? "bien" : e.proyeccionResultado < 0 ? "mal" : "neutro"))}>
                          {sol(e.proyeccionResultado)}
                        </span>{" "}
                        de {e.proyeccionResultado < 0 ? "pérdida" : "ganancia"} real.
                      </p>
                    )}
                  </>
                )}
                <details className="group">
                  <summary className="presionable inline-flex cursor-pointer items-center gap-1 text-[16px] font-semibold text-luvio">
                    Ver gastos fijos ({gastos.length})
                  </summary>
                  {gastos.length === 0 ? (
                    <p className="mt-2 text-tinta-2">No hay gastos fijos cargados.</p>
                  ) : (
                    <ul className="mt-2 flex flex-col gap-1">
                      {gastos.map((g, i) => (
                        <li key={i} className="flex items-baseline justify-between gap-3 text-[16px]">
                          <span className="min-w-0 [overflow-wrap:anywhere]">
                            {CATEGORIAS[g.categoria] ?? g.categoria}
                            {g.descripcion && <span className="text-tinta-2"> · {g.descripcion}</span>}
                          </span>
                          <span className="num shrink-0 tabular-nums">{sol(g.monto)}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                  <Link href="/configuracion?seccion=gastos" className="mt-2 inline-flex items-center gap-1 text-[15px] font-semibold text-luvio">
                    Editar gastos fijos <ArrowRight aria-hidden className="size-4" />
                  </Link>
                </details>
              </div>
            </div>
          )}
        </Seccion>

        <Seccion
          titulo="¿Cuándo vendes más?"
          descripcion={`Venta promedio en cada hora, por día de la semana. Últimas 4 semanas: del ${corta(desde)} al ${corta(hasta)}.`}
        >
          {mapa.filas.length === 0 ? (
            <Vacio titulo="Todavía no hay ventas de semanas anteriores" texto="Con unas semanas de ventas, aquí verás tus horas fuertes y tus días flojos para armar turnos y promociones." />
          ) : (
            <MapaCalorVista mapa={mapa} />
          )}
        </Seccion>

        <Seccion
          titulo="¿Qué platos te convienen más?"
          descripcion={`Cada plato según cuánto se vende y cuánto te deja (ganancia real por plato). Últimas 4 semanas: ${carta.totalVendidos.toLocaleString("en-US")} platos vendidos.`}
        >
          {carta.totalVendidos === 0 ? (
            <Vacio titulo="Todavía no hay platos vendidos" texto="Con unas semanas de ventas, aquí verás qué platos cuidar, cuáles subir de precio y cuáles sacar." />
          ) : (
            <MatrizCarta datos={carta} />
          )}
        </Seccion>
      </div>
    </>
  );
}

function Linea({ texto, nota, valor, fuerte, subtotal }: { texto: string; nota?: string; valor: number; fuerte?: boolean; subtotal?: boolean }) {
  const resta = valor < 0 && !subtotal;
  return (
    <div className={cx("flex items-baseline justify-between gap-3 px-1 py-2.5", subtotal && "mt-1 border-t-2 border-cielo-2 pt-3")}>
      <dt className="min-w-0">
        <span className={cx("block", fuerte || subtotal ? "text-[17px] font-bold" : "text-[16px] text-tinta-2")}>
          {resta && <span aria-hidden>− </span>}
          {texto}
        </span>
        {nota && <span className="block text-[14px] text-tinta-2">{nota}</span>}
      </dt>
      <dd className={cx("num shrink-0 tabular-nums", fuerte || subtotal ? "text-[19px] font-bold" : "text-[16px]")}>
        {resta ? sol(Math.abs(valor)) : sol(valor)}
      </dd>
    </div>
  );
}

function BarraEquilibrio({ vendido, meta, esperado }: { vendido: number; meta: number; esperado: number }) {
  const tope = Math.max(meta, vendido) || 1;
  const ancho = Math.min(100, (vendido / tope) * 100);
  const marca = Math.min(100, (esperado / tope) * 100);
  const vaBien = vendido >= esperado;
  return (
    <div className="mt-3">
      <div
        className="relative h-3 rounded-full bg-cielo-2"
        role="img"
        aria-label={`Vendido ${sol(vendido)} de ${sol(meta)} que se necesitan en el mes. Hoy deberías llevar ${sol(esperado)}.`}
      >
        <div className={cx("h-full rounded-full", vaBien ? "bg-bien" : "bg-mal")} style={{ width: `${ancho}%` }} />
        <div className="absolute -top-1 h-5 w-[3px] -translate-x-1/2 rounded-full bg-tinta" style={{ left: `${marca}%` }} />
      </div>
      <div className="mt-1.5 flex justify-between text-[14px] text-tinta-2">
        <span className="num tabular-nums">{sol(vendido)} vendido</span>
        <span className="num tabular-nums">{sol(meta)} en el mes</span>
      </div>
    </div>
  );
}
