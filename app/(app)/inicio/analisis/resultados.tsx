import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { Estado, GastoFijo } from "@/lib/analisis";
import { pctCorto as pct, sol } from "@/lib/formato";
import { claseTono, cx, type Tono } from "@/components/ui";

const CATEGORIAS: Record<string, string> = {
  alquiler: "Alquiler",
  planilla: "Planilla",
  servicios: "Servicios",
  marketing: "Marketing",
  contador: "Contador",
  software: "Software",
  otros: "Otros",
};

const tono = (v: number): Tono => (v > 0 ? "bien" : v < 0 ? "mal" : "neutro");

/** Estado de resultados del mes como un cuadro: resumen arriba, detalle con % de las ventas, y punto de equilibrio al lado. */
export function ResultadosMes({ e, pedidos, gastos, dia, diasMes, mes }: { e: Estado; pedidos: number; gastos: GastoFijo[]; dia: number; diasMes: number; mes: string }) {
  const parte = dia / diasMes;
  const alcanza = e.equilibrioDia !== null && e.ventaPromedioDia >= e.equilibrioDia;
  const esperadoHoy = e.equilibrioMes === null ? null : e.equilibrioMes * parte;
  const ticket = pedidos > 0 ? e.ventas / pedidos : 0;

  return (
    <div className="flex flex-col gap-5">
      <ul className="grid gap-3 sm:grid-cols-3">
        <Resumen titulo="Vendiste" valor={sol(e.ventas)} nota={`${pedidos.toLocaleString("en-US")} pedidos · ticket promedio ${sol(ticket)}`} />
        <Resumen
          titulo="Te dejaron los platos"
          valor={sol(e.contribucion)}
          nota={e.margenContribucion === null ? "antes de gastos fijos" : `${pct(e.margenContribucion * 100)} de lo vendido, antes de gastos fijos`}
        />
        <Resumen titulo="Ganancia real" valor={sol(e.resultado)} nota="después de pagar todo, en lo que va del mes" tono={tono(e.resultado)} destacado />
      </ul>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] lg:items-start">
        <div className="overflow-hidden rounded-[22px] border border-cielo-2 bg-white">
          <table className="w-full text-[16px]">
            <caption className="bg-cielo px-4 py-3 text-left text-[17px] font-bold">Estado de resultados de {mes}</caption>
            <thead>
              <tr className="border-b border-cielo-2 text-[14px] text-tinta-2">
                <th scope="col" className="px-4 py-2 text-left font-semibold">Concepto</th>
                <th scope="col" className="px-3 py-2 text-right font-semibold">Monto</th>
                <th scope="col" className="hidden px-4 py-2 text-right font-semibold sm:table-cell">De cada S/ 100</th>
              </tr>
            </thead>
            <tbody>
              <Fila texto="Ventas cobradas (con impuestos)" valor={e.ventas} ventas={e.ventas} fuerte />
              <Fila texto="IGV e impuestos" valor={-e.impuestos} ventas={e.ventas} />
              <Fila texto="Insumos y sub-recetas" valor={-e.insumos} ventas={e.ventas} />
              <Fila texto="Empaques" valor={-e.empaques} ventas={e.ventas} />
              <Fila texto="Comisiones de apps, delivery y tarjeta" valor={-e.comisiones} ventas={e.ventas} />
              <Fila texto="Lo que dejan los platos" valor={e.contribucion} ventas={e.ventas} subtotal />
              {gastos.length === 0 ? (
                <Fila texto="Gastos fijos (no hay cargados)" valor={0} ventas={e.ventas} />
              ) : (
                gastos.map((g, i) => (
                  <Fila
                    key={i}
                    texto={g.descripcion || (CATEGORIAS[g.categoria] ?? g.categoria)}
                    valor={-g.monto * parte}
                    ventas={e.ventas}
                    nota={`${sol(g.monto)} al mes`}
                  />
                ))
              )}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-cielo-2 bg-cielo">
                <th scope="row" className="px-4 py-3 text-left">
                  <span className="block text-[17px] font-bold">Ganancia real</span>
                  <span className="block text-[13px] font-normal text-tinta-2">
                    gastos fijos contados por {dia} de {diasMes} días
                  </span>
                </th>
                <td className={cx("num px-3 py-3 text-right text-[20px] font-bold tabular-nums", claseTono(tono(e.resultado)))}>{sol(e.resultado)}</td>
                <td className={cx("hidden px-4 py-3 text-right font-semibold tabular-nums sm:table-cell", claseTono(tono(e.resultado)))}>{e.ventas > 0 ? `S/ ${((e.resultado / e.ventas) * 100).toFixed(1)}` : "—"}</td>
              </tr>
            </tfoot>
          </table>
          <div className="flex justify-end px-4 py-2">
            <Link href="/configuracion?seccion=gastos" className="inline-flex items-center gap-1 text-[15px] font-semibold text-luvio">
              Editar gastos fijos <ArrowRight aria-hidden className="size-4" />
            </Link>
          </div>
        </div>

        <div className="flex flex-col gap-4 rounded-[22px] border border-cielo-2 bg-white p-5">
          <h3 className="text-[19px] font-bold">Punto de equilibrio</h3>
          {e.equilibrioDia === null || e.equilibrioMes === null ? (
            <p className="text-tinta-2">Con las ventas de este mes los platos no dejan ganancia, así que no alcanzan para los gastos fijos. Revisa los precios en Carta y Costos.</p>
          ) : (
            <>
              <div className="text-center">
                <p className="text-[16px] text-tinta-2">Para no perder necesitas vender</p>
                <p className="num text-[34px] leading-tight font-bold tracking-[-0.025em] tabular-nums">{sol(e.equilibrioDia)}</p>
                <p className="text-[16px] text-tinta-2">al día ({sol(e.equilibrioMes)} en el mes)</p>
              </div>
              <div className="grid grid-cols-2 gap-2 text-center">
                <div className="rounded-[16px] bg-cielo px-3 py-2">
                  <p className="text-[14px] text-tinta-2">Vendes al día</p>
                  <p className={cx("num text-[20px] font-bold tabular-nums", claseTono(alcanza ? "bien" : "mal"))}>{sol(e.ventaPromedioDia)}</p>
                </div>
                <div className="rounded-[16px] bg-cielo px-3 py-2">
                  <p className="text-[14px] text-tinta-2">{alcanza ? "Por encima" : "Te faltan"}</p>
                  <p className={cx("num text-[20px] font-bold tabular-nums", claseTono(alcanza ? "bien" : "mal"))}>{sol(Math.abs(e.ventaPromedioDia - e.equilibrioDia))}</p>
                </div>
              </div>
              <Barra vendido={e.ventas} meta={e.equilibrioMes} esperado={esperadoHoy ?? 0} />
              {e.proyeccionResultado !== null && (
                <p className="rounded-[16px] bg-cielo px-4 py-3 text-center text-[16px]">
                  Si sigues así, cierras {mes} con{" "}
                  <span className={cx("num font-bold tabular-nums", claseTono(tono(e.proyeccionResultado)))}>{sol(e.proyeccionResultado)}</span> de{" "}
                  {e.proyeccionResultado < 0 ? "pérdida" : "ganancia"} real.
                </p>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function Resumen({ titulo, valor, nota, tono: t, destacado }: { titulo: string; valor: string; nota: string; tono?: Tono; destacado?: boolean }) {
  return (
    <li className={cx("flex flex-col items-center rounded-[22px] px-4 py-4 text-center", destacado ? "border-2 border-cielo-2 bg-white" : "bg-cielo")}>
      <p className="text-[15px] font-semibold text-tinta-2">{titulo}</p>
      <p className={cx("num mt-1 text-[28px] leading-none font-bold tracking-[-0.02em] tabular-nums sm:text-[30px]", claseTono(t))}>{valor}</p>
      <p className="mt-1.5 text-[14px] text-tinta-2">{nota}</p>
    </li>
  );
}

function Fila({ texto, valor, ventas, nota, fuerte, subtotal }: { texto: string; valor: number; ventas: number; nota?: string; fuerte?: boolean; subtotal?: boolean }) {
  const resta = valor < 0;
  const porCien = ventas > 0 ? (Math.abs(valor) / ventas) * 100 : 0;
  return (
    <tr className={cx("border-b border-cielo-2/70", subtotal && "border-t-2 border-t-cielo-2 bg-luvio-suave/40")}>
      <th scope="row" className={cx("px-4 py-2 text-left", fuerte || subtotal ? "font-bold" : "font-normal text-tinta-2")}>
        <span className="[overflow-wrap:anywhere]">
          {resta && <span aria-hidden>− </span>}
          {texto}
        </span>
        {nota && <span className="block text-[13px] font-normal text-tinta-3">{nota}</span>}
      </th>
      <td className={cx("num px-3 py-2 text-right tabular-nums", (fuerte || subtotal) && "font-bold")}>{sol(Math.abs(valor))}</td>
      <td className="hidden px-4 py-2 text-right text-tinta-2 tabular-nums sm:table-cell">{ventas > 0 ? `S/ ${porCien.toFixed(1)}` : "—"}</td>
    </tr>
  );
}

function Barra({ vendido, meta, esperado }: { vendido: number; meta: number; esperado: number }) {
  const tope = Math.max(meta, vendido) || 1;
  const vaBien = vendido >= esperado;
  return (
    <div>
      <div
        className="relative h-3 rounded-full bg-cielo-2"
        role="img"
        aria-label={`Vendido ${sol(vendido)} de ${sol(meta)} que se necesitan en el mes. Hoy deberías llevar ${sol(esperado)}.`}
      >
        <div className={cx("h-full rounded-full", vaBien ? "bg-bien" : "bg-mal")} style={{ width: `${Math.min(100, (vendido / tope) * 100)}%` }} />
        <div className="absolute -top-1 h-5 w-[3px] -translate-x-1/2 rounded-full bg-tinta" style={{ left: `${Math.min(100, (esperado / tope) * 100)}%` }} />
      </div>
      <div className="mt-1.5 flex justify-between text-[14px] text-tinta-2">
        <span className="num tabular-nums">{sol(vendido)} vendido</span>
        <span className="num tabular-nums">{sol(meta)} en el mes</span>
      </div>
      <p className="mt-1 text-[13px] text-tinta-2">La raya negra marca cuánto deberías llevar hoy para ir a la par.</p>
    </div>
  );
}
