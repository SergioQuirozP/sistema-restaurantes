import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { consultar, requerirOperador } from "@/lib/auth/contexto";
import { inicioPara } from "@/lib/navegacion";
import { puedeVerCosteo } from "@/lib/auth/permisos";
import { costeoReal } from "@/lib/datos/cache";
import { hoyLima } from "@/lib/formato";
import { clasificarCarta, estadoResultados, mapaCalor, normalizarResultados, type CeldaCalor, type GastoFijo, type PlatoVendido } from "@/lib/analisis";
import { Seccion, Vacio } from "@/components/ui";
import { PestanasInicio } from "../pestanas";
import { MapaCalorVista } from "./mapa-calor";
import { MatrizCarta } from "./matriz-carta";
import { ResultadosMes } from "./resultados";

export const metadata: Metadata = { title: "Análisis del negocio" };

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
            <ResultadosMes e={e} pedidos={r.pedidos} gastos={gastos} dia={dia} diasMes={diasMes} mes={mes} />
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

