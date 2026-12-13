import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, CalendarClock, ListChecks, TrendingDown } from "lucide-react";
import { consultar, requerirOperador } from "@/lib/auth/contexto";
import { redirect } from "next/navigation";
import { inicioPara } from "@/lib/navegacion";
import { puedeVerCosteo } from "@/lib/auth/permisos";
import { costeoReal, type FilaReal } from "@/lib/datos/cache";
import { hoyLima, pctCorto as pct, sol } from "@/lib/formato";
import { claseTono, cx, type Tono } from "@/components/ui";
import { MetasDelMes, type DatoMeta } from "./metas";
import { PestanasInicio } from "./pestanas";

export const metadata: Metadata = { title: "Inicio" };

const PERIODOS = [
  { id: "hoy", texto: "Hoy" },
  { id: "semana", texto: "Esta semana" },
  { id: "mes", texto: "Este mes" },
] as const;
type IdPeriodo = (typeof PERIODOS)[number]["id"];

/** Rango del periodo en fechas de Lima. La semana empieza el lunes. */
function rango(p: IdPeriodo) {
  const hoy = hoyLima();
  const d = new Date(`${hoy}T12:00:00Z`);
  if (p === "semana") d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  if (p === "mes") d.setUTCDate(1);
  // Un día antes de "hoy": con hora de cierre 04:00, la madrugada cuenta para el día anterior.
  const desde = new Date(d);
  if (p === "hoy") desde.setUTCDate(desde.getUTCDate() - 1);
  return { desde: desde.toISOString().slice(0, 10), hasta: hoy };
}

interface Ventas {
  ingresos: number;
  ganancia: number;
  impuestos: number;
  costo: number;
  comisiones: number;
  pedidos: number;
  platos: number;
  caja: { abierta: boolean; efectivo: number } | null;
  top: { producto_id: string; nombre: string; cantidad: number; ingresos: number; ganancia: number }[];
}

interface PlatoResumen {
  id: string;
  nombre: string;
  categoria: string;
  /** Canal que más deja (ganancia real ya sin IGV, insumos, empaques ni comisión). */
  mejor: FilaReal | null;
  /** Peor canal con problema (rojo o pérdida). */
  peor: FilaReal | null;
  base: FilaReal | null;
}

function resumirCarta(filas: FilaReal[]): PlatoResumen[] {
  const por = new Map<string, FilaReal[]>();
  for (const f of filas) por.set(f.producto_id, [...(por.get(f.producto_id) ?? []), f]);
  return [...por.values()].map((l) => {
    const conPrecio = l.filter((f) => f.ganancia != null);
    const orden = [...conPrecio].sort((a, b) => Number(b.ganancia) - Number(a.ganancia));
    const problemas = conPrecio.filter((f) => f.semaforo === "rojo").sort((a, b) => Number(a.ganancia) - Number(b.ganancia));
    const base = l.find((f) => f.canal_codigo === "salon" && f.precio != null) ?? l.find((f) => f.canal_codigo === "mostrador" && f.precio != null) ?? orden[0] ?? null;
    return { id: l[0].producto_id, nombre: l[0].producto, categoria: l[0].categoria, mejor: orden[0] ?? null, peor: problemas[0] ?? null, base };
  });
}

export default async function PaginaInicio({ searchParams }: PageProps<"/inicio">) {
  const { operador, restaurante } = await requerirOperador();
  if (!puedeVerCosteo(operador.rol)) redirect(inicioPara(operador.rol));
  const primerNombre = operador.nombre.split(" ")[0];
  const sp = await searchParams;
  const periodo = PERIODOS.find((p) => p.id === sp.periodo) ?? PERIODOS[0];

  const { desde, hasta } = rango(periodo.id);
  const mes = rango("mes");
  const [filas, [[{ v }], [{ m }], [metas], [{ pagos }], [{ avance }]]] = await Promise.all([
    costeoReal(operador.userId, restaurante.id),
    consultar((c, x) =>
      Promise.all([
        c.q<{ v: Ventas | null }>(
          periodo.id === "hoy" ? "select public.resumen_ventas($1, public.dia_operacion_actual($1::uuid), public.dia_operacion_actual($1::uuid)) as v" : "select public.resumen_ventas($1, $2::date, $3::date) as v",
          periodo.id === "hoy" ? [x.restaurante.id] : [x.restaurante.id, desde, hasta],
        ),
        // Lo acumulado del mes, para las metas (siempre del mes, elijas el periodo que elijas).
        c.q<{ m: Ventas | null }>("select public.resumen_ventas($1, $2::date, $3::date) as m", [x.restaurante.id, mes.desde, mes.hasta]),
        c.q<{ ventas: string | null; ganancia: string | null; pedidos: number | null }>(
          "select meta_ventas_mes as ventas, meta_ganancia_mes as ganancia, meta_pedidos_mes as pedidos from umbrales where restaurante_id = $1",
          [x.restaurante.id],
        ),
        c.q<{ pagos: { paga_el: string; monto: string }[] | null }>("select pagos_pendientes($1) as pagos", [x.restaurante.id]),
        c.q<{ avance: Record<string, { total: number; listas: number; rehacer: number }> }>("select avance_tareas($1) as avance", [x.restaurante.id]),
      ]),
    ),
  ]);
  const porPagar = pagos ?? [];
  const apertura = avance?.apertura;
  const vencidos = porPagar.filter((p) => p.paga_el <= hoyLima()).length;
  const hoyTexto = hoyLima();
  const dia = Number(hoyTexto.slice(8, 10));
  const diasMes = new Date(Date.UTC(Number(hoyTexto.slice(0, 4)), Number(hoyTexto.slice(5, 7)), 0)).getUTCDate();
  const datosMetas: DatoMeta[] = [
    { id: "ventas", titulo: "Ventas", logrado: Number(m?.ingresos ?? 0), meta: metas?.ventas ? Number(metas.ventas) : null },
    { id: "ganancia", titulo: "Ganancia neta real", logrado: Number(m?.ganancia ?? 0), meta: metas?.ganancia ? Number(metas.ganancia) : null },
    { id: "pedidos", titulo: "Pedidos", logrado: Number(m?.pedidos ?? 0), meta: metas?.pedidos ? Number(metas.pedidos) : null },
  ];
  const ventas: Ventas = {
    ingresos: Number(v?.ingresos ?? 0),
    ganancia: Number(v?.ganancia ?? 0),
    impuestos: Number(v?.impuestos ?? 0),
    costo: Number(v?.costo ?? 0),
    comisiones: Number(v?.comisiones ?? 0),
    pedidos: Number(v?.pedidos ?? 0),
    platos: Number(v?.platos ?? 0),
    caja: v?.caja ? { abierta: true, efectivo: Number(v.caja.efectivo ?? 0) } : null,
    top: (v?.top ?? []).map((t) => ({ ...t, cantidad: Number(t.cantidad), ingresos: Number(t.ingresos), ganancia: Number(t.ganancia) })),
  };

  const platos = resumirCarta(filas);
  const activos = platos.filter((p) => !filas.find((f) => f.producto_id === p.id)?.agotado).length;
  const alertas = platos.filter((p) => p.peor).sort((a, b) => Number(a.peor!.ganancia) - Number(b.peor!.ganancia));
  const sinPrecio = platos.filter((p) => !p.mejor).length;
  const top = platos.filter((p) => p.mejor && Number(p.mejor.ganancia) > 0).sort((a, b) => Number(b.mejor!.ganancia) - Number(a.mejor!.ganancia)).slice(0, 5);
  const margenReal = ventas.ingresos > 0 ? (ventas.ganancia / ventas.ingresos) * 100 : null;

  return (
    <>
      <header className="entrada mb-5">
        <h1 className="text-[28px] leading-[1.1] font-bold tracking-[-0.025em] sm:text-[32px]">Hola, {primerNombre}</h1>
        <p className="mt-1 text-[18px] text-tinta-2">Así va tu local {periodo.id === "hoy" ? "hoy" : periodo.id === "semana" ? "esta semana" : "este mes"}.</p>
      </header>
      <PestanasInicio activa="resumen" />

      <nav aria-label="Periodo" className="mb-5 flex gap-2 overflow-x-auto pb-1">
        {PERIODOS.map((p) => (
          <Link
            key={p.id}
            href={p.id === "hoy" ? "/inicio" : `/inicio?periodo=${p.id}`}
            aria-current={p.id === periodo.id ? "page" : undefined}
            className={cx(
              "presionable inline-flex min-h-12 shrink-0 items-center rounded-full px-5 font-semibold whitespace-nowrap",
              p.id === periodo.id ? "bg-luvio text-white" : "bg-white text-tinta-2 hover:text-tinta",
            )}
          >
            {p.texto}
          </Link>
        ))}
      </nav>

      <section aria-label="Ventas del periodo" className="entrada-2 mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi titulo="Ingresos" valor={sol(ventas.ingresos)} nota="lo cobrado, con impuestos" />
        <Kpi
          titulo="Ganancia neta real"
          valor={sol(ventas.ganancia)}
          nota={margenReal === null ? "lo que realmente quedó" : `${pct(margenReal)} de lo cobrado`}
          destacado
          negativo={ventas.ganancia < 0}
          tono={ventas.ganancia > 0 ? "bien" : ventas.ganancia < 0 ? "mal" : "neutro"}
        />
        <Kpi titulo="Pedidos" valor={ventas.pedidos.toLocaleString("en-US")} nota={`${ventas.platos.toLocaleString("en-US")} platos vendidos`} />
        <Kpi
          titulo="Caja"
          valor={ventas.caja ? "Abierta" : "Cerrada"}
          nota={ventas.caja ? `${sol(ventas.caja.efectivo)} en efectivo` : "ábrela en Mostrador → Caja"}
          href="/mostrador/caja"
        />
      </section>
      {ventas.pedidos === 0 && (
        <p className="mb-6 px-1 text-[16px] text-tinta-2">
          Todavía no hay ventas en este periodo. Cuando cobres en el Mostrador, aquí aparecen solas.
        </p>
      )}

      <section aria-label="Tu carta" className="entrada-2 mb-8 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi titulo="Platos activos" valor={String(activos)} nota={sinPrecio ? `${sinPrecio} sin precio` : "en tu carta"} pequeno href="/carta" />
      </section>

      <div className="grid gap-5 xl:grid-cols-2">
        <div className="flex flex-col gap-3">
          <MetasDelMes datos={datosMetas} dia={dia} diasMes={diasMes} puedeEditar={operador.rol === "admin"} />
          {apertura && apertura.total > 0 && (
            <Link href="/mostrador/tareas" className="vidrio presionable flex items-center gap-3 rounded-[20px] px-4 py-3 hover:shadow-[0_0_0_2px_var(--color-luvio)]">
              <ListChecks aria-hidden className={cx("size-5 shrink-0", apertura.rehacer ? "text-mal" : apertura.listas === apertura.total ? "text-bien" : "text-atento")} />
              <span className="min-w-0 flex-1 text-[16px]">
                Apertura de hoy: <span className="num font-bold">{apertura.listas}</span> de <span className="num font-bold">{apertura.total}</span> tareas listas
                {apertura.rehacer > 0 && <span className="font-semibold text-mal"> · {apertura.rehacer} para rehacer</span>}
              </span>
              <ArrowRight aria-hidden className="size-4 shrink-0 text-tinta-3" />
            </Link>
          )}
          {porPagar.length > 0 && (
            <Link href="/proveedores" className={cx("vidrio presionable flex items-center gap-3 rounded-[20px] px-4 py-3", vencidos ? "hover:shadow-[0_0_0_2px_var(--color-mal)]" : "hover:shadow-[0_0_0_2px_var(--color-luvio)]")}>
              <CalendarClock aria-hidden className={cx("size-5 shrink-0", vencidos ? "text-mal" : "text-atento")} />
              <span className="min-w-0 flex-1 text-[16px]">
                <span className="num font-bold">{porPagar.length}</span> {porPagar.length === 1 ? "pago" : "pagos"} a proveedores por{" "}
                <span className="num font-bold">{sol(porPagar.reduce((s, p) => s + Number(p.monto), 0))}</span>
                {vencidos > 0 && <span className="font-semibold text-mal"> · {vencidos} {vencidos === 1 ? "vence hoy o ya venció" : "vencen hoy o ya vencieron"}</span>}
              </span>
              <ArrowRight aria-hidden className="size-4 shrink-0 text-tinta-3" />
            </Link>
          )}
          {alertas.length > 0 && (
            <Link href="/carta?alertas=1" className="vidrio presionable flex items-center gap-3 rounded-[20px] px-4 py-3 hover:shadow-[0_0_0_2px_var(--color-mal)]">
              <TrendingDown aria-hidden className="size-5 shrink-0 text-mal" />
              <span className="min-w-0 flex-1 text-[16px]">
                <span className="num font-bold text-mal">{alertas.length}</span> {alertas.length === 1 ? "plato deja" : "platos dejan"} poco o te hacen perder en algún canal
              </span>
              <ArrowRight aria-hidden className="size-4 shrink-0 text-tinta-3" />
            </Link>
          )}
        </div>
        <section aria-labelledby="titulo-top" className="vidrio rounded-[var(--radius-tarjeta)] p-5 sm:p-6">
          <h2 id="titulo-top" className="text-[22px] font-bold tracking-[-0.02em]">
            {ventas.top.length ? "Lo más vendido" : "Los 5 platos que más te dejan"}
          </h2>
          {ventas.top.length ? (
            <ol className="mt-4 flex flex-col gap-2">
              {ventas.top.map((t, i) => (
                <li key={t.producto_id} className="fila flex items-center gap-3 rounded-[20px] px-4 py-3">
                  <span className="grid size-8 shrink-0 place-items-center rounded-full bg-luvio-suave font-bold text-luvio-hondo">{i + 1}</span>
                  <span className="min-w-0 flex-1 font-semibold [overflow-wrap:anywhere]">{t.nombre}</span>
                  <span className="shrink-0 text-right text-[16px]">
                    <span className="block font-bold tabular-nums">{t.cantidad} {t.cantidad === 1 ? "vendido" : "vendidos"}</span>
                    <span className="block text-tinta-2 tabular-nums">
                      te dejaron <span className={cx("font-bold", claseTono(t.ganancia > 0 ? "bien" : t.ganancia < 0 ? "mal" : "neutro"))}>{sol(t.ganancia)}</span>
                    </span>
                  </span>
                </li>
              ))}
            </ol>
          ) : top.length === 0 ? (
            <p className="mt-2 text-tinta-2">Cuando tus platos tengan receta y precio, aquí verás cuáles te dejan más.</p>
          ) : (
            <>
              <p className="mt-1 text-[16px] text-tinta-2">Ganancia real por plato en su mejor canal: precio sin IGV, menos insumos, empaques y comisión.</p>
              <ol className="mt-4 flex flex-col gap-2">
                {top.map((p, i) => (
                  <li key={p.id}>
                    <Link href={`/carta/${p.id}?canal=${p.mejor!.canal_codigo}`} className="fila presionable flex items-center gap-3 rounded-[20px] px-4 py-3">
                      <span className="grid size-8 shrink-0 place-items-center rounded-full bg-luvio-suave font-bold text-luvio-hondo">{i + 1}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block font-semibold [overflow-wrap:anywhere]">{p.nombre}</span>
                        <span className="block text-[15px] text-tinta-2">mejor en {p.mejor!.canal}</span>
                      </span>
                      <span className={cx("font-bold tabular-nums", claseTono(Number(p.mejor!.ganancia) > 0 ? "bien" : "mal"))}>{sol(p.mejor!.ganancia)}</span>
                    </Link>
                  </li>
                ))}
              </ol>
            </>
          )}
        </section>
      </div>
    </>
  );
}

function Kpi({ titulo, valor, nota, destacado, negativo, pequeno, href, tono }: { titulo: string; valor: string; nota?: string; destacado?: boolean; negativo?: boolean; pequeno?: boolean; href?: string; tono?: Tono }) {
  const cuerpo = (
    <>
      <p className={cx("text-[16px] font-semibold", destacado ? "text-white/85" : "text-tinta-2")}>{titulo}</p>
      <p
        className={cx(
          "num mt-1 font-[family-name:var(--font-titulo)] leading-[1.05] font-bold tracking-[-0.03em] [overflow-wrap:anywhere]",
          pequeno ? "text-[26px]" : "text-[30px] sm:text-[36px]",
          !destacado && (tono ? claseTono(tono) : negativo && "text-mal"),
        )}
      >
        {valor}
      </p>
      {nota &&
        (destacado && tono && tono !== "neutro" ? (
          <p className={cx("mt-2 inline-flex items-center gap-1 self-start rounded-full bg-white px-2.5 py-0.5 text-[15px] font-bold", claseTono(tono))}>
            <span aria-hidden>{tono === "bien" ? "▲" : "▼"}</span> {nota}
          </p>
        ) : (
          <p className={cx("mt-1 text-[15px]", destacado ? "text-white/85" : "text-tinta-2")}>{nota}</p>
        ))}
    </>
  );
  const clase = cx(
    "flex min-w-0 flex-col rounded-[24px] p-4 sm:p-5",
    destacado ? (negativo ? "bg-mal text-white" : "bg-[linear-gradient(110deg,#4c49ed_0%,#1814f3_100%)] text-white shadow-[0_16px_32px_-18px_rgba(24,20,243,.8)]") : "vidrio",
    href && "presionable hover:shadow-[0_0_0_2px_var(--color-luvio)]",
  );
  return href ? (
    <Link href={href} className={clase}>
      {cuerpo}
    </Link>
  ) : (
    <div className={clase}>{cuerpo}</div>
  );
}
