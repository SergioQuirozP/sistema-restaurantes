"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, useSyncExternalStore, useTransition } from "react";
import { CalendarClock, ChevronLeft, ChevronRight, Clock, Handshake, MapPin, Plus, ShoppingBasket, Truck, Users, type LucideIcon } from "lucide-react";
import { cancelarEvento, guardarEvento } from "@/app/acciones/calendario";
import {
  DIAS_CORTOS,
  DIAS_LARGOS,
  MESES,
  NOMBRE_TIPO,
  TIPOS,
  aFecha,
  diaSemana,
  horaLegible,
  minutos,
  minutosAhoraLima,
  primeroDelMes,
  sumarDias,
  sumarMeses,
  type Evento,
  type EventoForm,
  type TipoEvento,
} from "@/lib/calendario";
import { Hoja } from "@/components/hoja";
import { Boton, Campo, Entrada, Selector, claseBoton, claseEntrada, cx } from "@/components/ui";

/** Color de cada tipo: barra, fondo suave y texto. Distintos de los colores de estado (verde/ámbar/rojo del semáforo). */
const ESTILO: Record<TipoEvento, { barra: string; suave: string; texto: string; icono: LucideIcon }> = {
  reunion: { barra: "#6d4aff", suave: "#f1edff", texto: "#4a2fd1", icono: Users },
  compra: { barra: "#0d9488", suave: "#e2f5f3", texto: "#0b6f66", icono: ShoppingBasket },
  proveedor: { barra: "#1814f3", suave: "#eceefe", texto: "#0f0bc2", icono: Handshake },
  envio: { barra: "#f59e0b", suave: "#fff3dd", texto: "#94530a", icono: Truck },
  otro: { barra: "#64748b", suave: "#eef1f5", texto: "#475569", icono: CalendarClock },
};

/** Minuto actual en Lima; en el servidor es null (así no hay diferencias al hidratar). Se actualiza cada 30 s. */
function suscribirMinuto(aviso: () => void) {
  const t = setInterval(aviso, 30_000);
  return () => clearInterval(t);
}
function useMinutoLima(): number | null {
  return useSyncExternalStore(suscribirMinuto, minutosAhoraLima, () => null);
}


interface Props {
  vista: "mes" | "semana";
  fecha: string;
  hoy: string;
  desde: string;
  hasta: string;
  eventos: Evento[];
  proveedores: { id: string; nombre: string }[];
}

function href(vista: "mes" | "semana", fecha: string) {
  return `/calendario?vista=${vista}&fecha=${fecha}`;
}

function tituloVista(vista: "mes" | "semana", fecha: string, desde: string) {
  if (vista === "mes") {
    const f = aFecha(fecha);
    return `${MESES[f.getUTCMonth()]} ${f.getUTCFullYear()}`;
  }
  const a = aFecha(desde);
  const b = aFecha(sumarDias(desde, 6));
  return a.getUTCMonth() === b.getUTCMonth()
    ? `${a.getUTCDate()} – ${b.getUTCDate()} de ${MESES[b.getUTCMonth()]}`
    : `${a.getUTCDate()} ${MESES[a.getUTCMonth()].slice(0, 3)} – ${b.getUTCDate()} ${MESES[b.getUTCMonth()].slice(0, 3)}`;
}

function textoHora(e: Evento) {
  if (e.todo_el_dia) return "Todo el día";
  return e.hora_fin ? `${horaLegible(e.hora)} – ${horaLegible(e.hora_fin)}` : horaLegible(e.hora);
}

function fechaLarga(s: string) {
  const f = aFecha(s);
  return `${DIAS_LARGOS[diaSemana(s)]} ${f.getUTCDate()} de ${MESES[f.getUTCMonth()]}`;
}

function formVacio(fecha: string, hora = "09:00"): EventoForm {
  const [h, m] = hora.split(":").map(Number);
  const fin = `${String(Math.min(23, h + 1)).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
  return { titulo: "", tipo: "reunion", fecha, hora, hora_fin: fin, todo_el_dia: false, proveedor_id: null, lugar: "", notas: "" };
}

export function VistaCalendario({ vista, fecha, hoy, desde, hasta, eventos, proveedores }: Props) {
  const [detalle, setDetalle] = useState<Evento | null>(null);
  const [form, setForm] = useState<EventoForm | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  const porDia = useMemo(() => {
    const m = new Map<string, Evento[]>();
    for (const e of eventos) m.set(e.fecha, [...(m.get(e.fecha) ?? []), e]);
    return m;
  }, [eventos]);

  const enVista = eventos.filter((e) => e.fecha >= (vista === "mes" ? primeroDelMes(fecha) : desde) && e.fecha <= (vista === "mes" ? sumarDias(sumarMeses(fecha, 1), -1) : hasta));
  const cuenta = (t: TipoEvento) => enVista.filter((e) => e.tipo === t).length;

  const anterior = vista === "mes" ? sumarMeses(fecha, -1) : sumarDias(desde, -7);
  const siguiente = vista === "mes" ? sumarMeses(fecha, 1) : sumarDias(desde, 7);

  return (
    <div className="grid gap-4">
      <Lateral hoy={hoy} eventos={eventos} onEvento={setDetalle} />
      <section aria-label="Calendario" className="vidrio min-w-0 rounded-[var(--radius-tarjeta)] p-4 sm:p-6">
        {/* Barra de herramientas */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2">
            <Link href={href(vista, anterior)} aria-label={vista === "mes" ? "Mes anterior" : "Semana anterior"} className="presionable grid size-11 shrink-0 place-items-center rounded-full bg-cielo text-tinta-2 hover:bg-cielo-2 hover:text-tinta">
              <ChevronLeft aria-hidden size={20} />
            </Link>
            <h2 className="min-w-0 truncate px-1 text-[21px] font-bold tracking-[-0.02em] first-letter:uppercase sm:text-[29px]" aria-live="polite">
              {tituloVista(vista, fecha, desde)}
            </h2>
            <Link href={href(vista, siguiente)} aria-label={vista === "mes" ? "Mes siguiente" : "Semana siguiente"} className="presionable grid size-11 shrink-0 place-items-center rounded-full bg-cielo text-tinta-2 hover:bg-cielo-2 hover:text-tinta">
              <ChevronRight aria-hidden size={20} />
            </Link>
            <Link href={href(vista, hoy)} className="presionable ml-1 inline-flex min-h-11 items-center rounded-full border border-cielo-2 px-4 text-[16px] font-semibold text-tinta-2 hover:border-luvio hover:text-luvio">
              Hoy
            </Link>
          </div>
          <div className="flex items-center gap-2">
            <nav aria-label="Vista" className="inline-flex rounded-full bg-cielo p-1">
              {(["mes", "semana"] as const).map((v) => (
                <Link
                  key={v}
                  href={href(v, fecha)}
                  aria-current={v === vista ? "page" : undefined}
                  className={cx(
                    "presionable inline-flex min-h-10 items-center rounded-full px-4 text-[16px] font-semibold",
                    v === vista ? "bg-white text-luvio shadow-[var(--sombra-corta)]" : "text-tinta-2 hover:text-tinta",
                  )}
                >
                  {v === "mes" ? "Mes" : "Semana"}
                </Link>
              ))}
            </nav>
            <Boton onClick={() => setForm(formVacio(fecha >= hoy ? fecha : hoy))} className="min-h-11">
              <Plus aria-hidden size={18} /> Agendar
            </Boton>
          </div>
        </div>

        {/* Leyenda con cuántos hay de cada tipo en lo que estás viendo */}
        <ul aria-label="Tipos de evento" className="mt-4 flex flex-wrap gap-2">
          {TIPOS.map((t) => {
            const E = ESTILO[t.id];
            return (
              <li key={t.id} className="inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-[15px] font-semibold" style={{ background: E.suave, color: E.texto }}>
                <E.icono aria-hidden size={15} strokeWidth={2.2} />
                {t.corto}
                <span className="num rounded-full bg-white/80 px-1.5 text-[14px]">{cuenta(t.id)}</span>
              </li>
            );
          })}
        </ul>

        {aviso && (
          <p role="status" className="mt-4 rounded-[16px] bg-bien-suave px-4 py-2.5 text-[16px] font-semibold text-bien">
            {aviso}
          </p>
        )}

        <div className="mt-5">
          {vista === "mes" ? (
            <Mes fecha={fecha} hoy={hoy} desde={desde} porDia={porDia} onEvento={setDetalle} onNuevo={(d) => setForm(formVacio(d))} />
          ) : (
            <Semana desde={desde} hoy={hoy} porDia={porDia} onEvento={setDetalle} onNuevo={(d, h) => setForm(formVacio(d, h))} />
          )}
        </div>
      </section>

      {detalle && (
        <Detalle
          evento={detalle}
          onCerrar={() => setDetalle(null)}
          onEditar={() => {
            setForm({ ...detalle, lugar: detalle.lugar ?? "", notas: detalle.notas ?? "", hora: detalle.hora || "09:00" });
            setDetalle(null);
          }}
          onCancelado={(m) => {
            setDetalle(null);
            setAviso(m);
          }}
        />
      )}
      {form && (
        <Formulario
          inicial={form}
          proveedores={proveedores}
          onCerrar={() => setForm(null)}
          onGuardado={(m) => {
            setForm(null);
            setAviso(m);
          }}
        />
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ Mes */

function Pastilla({ e, onClick }: { e: Evento; onClick: () => void }) {
  const E = ESTILO[e.tipo];
  return (
    <button
      type="button"
      onClick={(ev) => {
        ev.stopPropagation();
        onClick();
      }}
      className="presionable flex w-full min-w-0 flex-col rounded-[10px] py-1.5 pr-2 pl-3 text-left leading-tight hover:brightness-[0.97]"
      style={{ background: E.suave, color: E.texto, boxShadow: `inset 4px 0 0 ${E.barra}` }}
      title={`${e.titulo} · ${textoHora(e)}`}
    >
      <span className="num flex items-center gap-1 text-[13px] font-semibold opacity-85">
        <E.icono aria-hidden size={13} strokeWidth={2.3} className="shrink-0" />
        {e.todo_el_dia ? "Todo el día" : horaLegible(e.hora)}
      </span>
      <span className="mt-0.5 line-clamp-2 text-[15px] font-bold [overflow-wrap:normal] [word-break:normal]">{e.titulo}</span>
    </button>
  );
}
function Mes({ fecha, hoy, desde, porDia, onEvento, onNuevo }: { fecha: string; hoy: string; desde: string; porDia: Map<string, Evento[]>; onEvento: (e: Evento) => void; onNuevo: (d: string) => void }) {
  const mes = fecha.slice(0, 7);
  const semanas = Math.ceil((aFecha(sumarDias(sumarMeses(fecha, 1), -1)).getTime() - aFecha(desde).getTime()) / 86400000 / 7 + 0.01);
  const dias = Array.from({ length: Math.max(5, semanas) * 7 }, (_, i) => sumarDias(desde, i));
  const [elegido, setElegido] = useState(fecha.slice(0, 7) === hoy.slice(0, 7) ? hoy : primeroDelMes(fecha));
  const delDia = porDia.get(elegido) ?? [];

  return (
    <div>
      <div className="overflow-hidden rounded-[18px] border border-cielo-2">
        <div className="grid grid-cols-7 border-b border-cielo-2 bg-cielo">
          {DIAS_CORTOS.map((d, i) => (
            <div key={d} className={cx("py-2.5 text-center text-[14px] font-bold tracking-wide text-tinta-3 uppercase", i >= 5 && "text-tinta-2")}>
              {d}
            </div>
          ))}
        </div>
        <div className="grid grid-cols-7">
          {dias.map((d, i) => {
            const lista = porDia.get(d) ?? [];
            const fuera = d.slice(0, 7) !== mes;
            const esHoy = d === hoy;
            const pasado = d < hoy;
            return (
              <div
                key={d}
                role="button"
                tabIndex={0}
                aria-label={`${fechaLarga(d)}${lista.length ? `, ${lista.length} ${lista.length === 1 ? "evento" : "eventos"}` : ""}`}
                aria-pressed={d === elegido}
                onClick={() => (window.matchMedia("(min-width: 768px)").matches ? onNuevo(d) : setElegido(d))}
                onKeyDown={(ev) => (ev.key === "Enter" || ev.key === " ") && (ev.preventDefault(), onNuevo(d))}
                className={cx(
                  "group relative flex min-h-[68px] cursor-pointer flex-col gap-1 border-cielo-2 p-1.5 transition-colors outline-none focus-visible:ring-2 focus-visible:ring-luvio md:min-h-[150px] md:p-2",
                  i % 7 !== 6 && "border-r",
                  i < dias.length - 7 && "border-b",
                  fuera ? "bg-[#fafbfd]" : i % 7 >= 5 ? "bg-[#fbfcff]" : "bg-white",
                  "hover:bg-luvio-suave/40",
                  d === elegido && "max-md:bg-luvio-suave/60",
                )}
              >
                <div className="flex items-center justify-between">
                  <span
                    className={cx(
                      "num grid size-8 place-items-center rounded-full text-[16px] font-bold",
                      esHoy ? "bg-luvio text-white shadow-[0_6px_14px_-6px_rgba(24,20,243,.8)]" : fuera ? "text-tinta-3/60" : pasado ? "text-tinta-3" : "text-tinta",
                    )}
                  >
                    {aFecha(d).getUTCDate()}
                  </span>
                  <Plus aria-hidden size={16} className="hidden text-luvio opacity-0 transition-opacity group-hover:opacity-100 md:block" />
                </div>
                {/* Escritorio: pastillas. Celular: puntitos de color. */}
                <div className="hidden min-w-0 flex-col gap-1 md:flex">
                  {lista.slice(0, 3).map((e) => (
                    <Pastilla key={e.id} e={e} onClick={() => onEvento(e)} />
                  ))}
                  {lista.length > 3 && <span className="px-1 text-[14px] font-semibold text-tinta-3">+{lista.length - 3} más</span>}
                </div>
                <div className="flex flex-wrap gap-1 px-1 md:hidden">
                  {lista.slice(0, 4).map((e) => (
                    <span key={e.id} aria-hidden className="size-2 rounded-full" style={{ background: ESTILO[e.tipo].barra }} />
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Celular: lo del día tocado, debajo de la grilla */}
      <div className="mt-4 md:hidden">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-[18px] font-bold first-letter:uppercase">{fechaLarga(elegido)}</h3>
          <button type="button" onClick={() => onNuevo(elegido)} className={claseBoton("suave", "min-h-10 px-4 text-[16px]")}>
            <Plus aria-hidden size={16} /> Agendar
          </button>
        </div>
        {delDia.length ? (
          <ul className="mt-3 flex flex-col gap-2">
            {delDia.map((e) => (
              <li key={e.id}>
                <FilaEvento e={e} onClick={() => onEvento(e)} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-[16px] text-tinta-2">Nada agendado este día.</p>
        )}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ Semana */

/**
 * Semana como tablero: una columna por día con sus eventos en orden de hora.
 * Cada tarjeta muestra la hora, el tipo, el título completo y el proveedor o lugar.
 */
function Semana({ desde, hoy, porDia, onEvento, onNuevo }: { desde: string; hoy: string; porDia: Map<string, Evento[]>; onEvento: (e: Evento) => void; onNuevo: (d: string, h?: string) => void }) {
  const dias = Array.from({ length: 7 }, (_, i) => sumarDias(desde, i));
  const ahora = useMinutoLima();

  return (
    <ol className="grid gap-3 md:grid-cols-7 md:gap-2.5">
      {dias.map((d, i) => {
        const lista = porDia.get(d) ?? [];
        const esHoy = d === hoy;
        const pasado = d < hoy;
        return (
          <li
            key={d}
            className={cx(
              "flex min-w-0 flex-col gap-2 rounded-[20px] p-2.5 md:min-h-[380px] max-md:flex-row max-md:items-start max-md:gap-3",
              esHoy ? "bg-luvio-suave/60 ring-2 ring-luvio/25" : "bg-cielo",
            )}
          >
            <div className={cx("flex shrink-0 items-center justify-between gap-2 px-1 pt-1 max-md:w-14 max-md:flex-col max-md:rounded-[14px] max-md:py-2", esHoy && "max-md:bg-luvio max-md:text-white")}>
              <div className="flex flex-col max-md:items-center">
                <span className={cx("text-[13px] font-bold tracking-wide uppercase", esHoy ? "text-luvio max-md:text-white/85" : "text-tinta-3")}>{DIAS_CORTOS[i]}</span>
                <span className={cx("num text-[26px] leading-none font-bold", esHoy ? "text-luvio max-md:text-white" : pasado ? "text-tinta-3" : "text-tinta")}>
                  {aFecha(d).getUTCDate()}
                </span>
              </div>
              <button
                type="button"
                onClick={() => onNuevo(d)}
                aria-label={`Agendar el ${fechaLarga(d)}`}
                className="presionable grid size-8 place-items-center rounded-full bg-white text-luvio shadow-[var(--sombra-corta)] hover:bg-luvio hover:text-white max-md:hidden"
              >
                <Plus aria-hidden size={16} strokeWidth={2.4} />
              </button>
            </div>
            <div className="flex min-w-0 flex-1 flex-col gap-2">
              {lista.length === 0 ? (
                <button
                  type="button"
                  onClick={() => onNuevo(d)}
                  className="flex min-h-16 items-center justify-center rounded-[14px] border-2 border-dashed border-cielo-3/70 px-2 text-center text-[14px] font-semibold text-tinta-3 hover:border-luvio/40 hover:text-luvio md:min-h-28"
                >
                  Libre
                </button>
              ) : (
                lista.map((e) => {
                  const E = ESTILO[e.tipo];
                  const enCurso = esHoy && ahora !== null && !e.todo_el_dia && minutos(e.hora) <= ahora && ahora < (e.hora_fin ? minutos(e.hora_fin) : minutos(e.hora) + 60);
                  return (
                    <button
                      key={e.id}
                      type="button"
                      onClick={() => onEvento(e)}
                      className="presionable flex w-full min-w-0 flex-col gap-1.5 rounded-[14px] bg-white p-2.5 text-left shadow-[var(--sombra-corta)] hover:shadow-[0_0_0_2px_var(--color-cielo-3)]"
                      style={{ borderTop: `4px solid ${E.barra}` }}
                    >
                      <span className="flex items-center justify-between gap-1.5">
                        <span className="num text-[14px] font-bold" style={{ color: E.texto }}>
                          {e.todo_el_dia ? "Todo el día" : horaLegible(e.hora)}
                        </span>
                        <span className="grid size-7 shrink-0 place-items-center rounded-[8px]" style={{ background: E.suave, color: E.texto }}>
                          <E.icono aria-hidden size={15} strokeWidth={2.2} />
                        </span>
                      </span>
                      <span className="text-[15px] leading-snug font-bold text-tinta [overflow-wrap:normal]">{e.titulo}</span>
                      {(e.proveedor || e.lugar) && <span className="line-clamp-1 text-[13px] text-tinta-2">{e.proveedor ?? e.lugar}</span>}
                      {enCurso && <span className="self-start rounded-full bg-mal px-2 py-0.5 text-[12px] font-bold text-white">Ahora</span>}
                    </button>
                  );
                })
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
/* ------------------------------------------------------------------ Piezas */

function FilaEvento({ e, onClick, conFecha }: { e: Evento; onClick: () => void; conFecha?: boolean }) {
  const E = ESTILO[e.tipo];
  return (
    <button type="button" onClick={onClick} className="presionable flex w-full min-w-0 items-center gap-3 rounded-[16px] bg-white p-3 text-left shadow-[inset_0_0_0_1px_#edf1f7] hover:shadow-[inset_0_0_0_1px_var(--color-cielo-3)]">
      <span className="grid size-10 shrink-0 place-items-center rounded-[12px]" style={{ background: E.suave, color: E.texto }}>
        <E.icono aria-hidden size={19} strokeWidth={2.1} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-semibold">{e.titulo}</span>
        <span className="num block truncate text-[15px] text-tinta-2">
          {conFecha ? `${DIAS_CORTOS[diaSemana(e.fecha)]} ${aFecha(e.fecha).getUTCDate()} · ` : ""}
          {textoHora(e)}
          {e.proveedor ? ` · ${e.proveedor}` : ""}
        </span>
      </span>
    </button>
  );
}

function Lateral({ hoy, eventos, onEvento }: { hoy: string; eventos: Evento[]; onEvento: (e: Evento) => void }) {
  const f = aFecha(hoy);
  const minuto = useMinutoLima();
  const ahora = minuto === null ? null : `${String(Math.floor(minuto / 60)).padStart(2, "0")}:${String(minuto % 60).padStart(2, "0")}`;
  const deHoy = eventos.filter((e) => e.fecha === hoy);
  const proximos = eventos.filter((e) => e.fecha > hoy || (e.fecha === hoy && (e.todo_el_dia || ahora === null || (e.hora_fin || e.hora) >= ahora))).slice(0, 6);
  const siguiente = proximos[0];
  const lunes = sumarDias(hoy, -diaSemana(hoy));
  const semana = eventos.filter((e) => e.fecha >= lunes && e.fecha <= sumarDias(lunes, 6));

  return (
    <aside aria-label="Resumen de la agenda" className="grid min-w-0 gap-3 md:grid-cols-2 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)_minmax(0,1.2fr)]">
      {/* Hoy: franja compacta con el degradado de la marca */}
      <div className="relative flex min-w-0 items-center gap-4 overflow-hidden rounded-[20px] bg-[linear-gradient(135deg,#4c49ed_0%,#1814f3_60%,#0f0bc2_100%)] px-4 py-3.5 text-white shadow-[0_14px_30px_-20px_rgba(24,20,243,.9)]">
        <span aria-hidden className="absolute -top-10 -right-10 size-28 rounded-full border-[18px] border-white/10" />
        <div className="relative flex shrink-0 flex-col items-center rounded-[14px] bg-white/14 px-3 py-1.5">
          <span className="text-[12px] font-bold tracking-wide text-white/85 uppercase">{DIAS_CORTOS[diaSemana(hoy)]}</span>
          <span className="num text-[34px] leading-none font-bold tracking-[-0.03em]">{f.getUTCDate()}</span>
          <span className="text-[12px] font-semibold text-white/85">{MESES[f.getUTCMonth()].slice(0, 3)}</span>
        </div>
        <div className="relative min-w-0">
          <p className="text-[14px] text-white/80">
            Hoy: {deHoy.length === 0 ? "nada agendado" : `${deHoy.length} ${deHoy.length === 1 ? "evento" : "eventos"}`}
          </p>
          {siguiente ? (
            <button type="button" onClick={() => onEvento(siguiente)} className="block w-full min-w-0 text-left">
              <span className="block truncate text-[16px] font-bold">Próximo: {siguiente.titulo}</span>
              <span className="num block truncate text-[14px] text-white/80">
                {siguiente.fecha === hoy ? "Hoy" : fechaLarga(siguiente.fecha)} · {textoHora(siguiente)}
              </span>
            </button>
          ) : (
            <p className="font-semibold">Nada pendiente en los próximos días.</p>
          )}
        </div>
      </div>

      {/* Esta semana, por tipo */}
      <section aria-labelledby="titulo-semana" className="vidrio hidden min-w-0 rounded-[20px] px-4 py-3 md:block">
        <h2 id="titulo-semana" className="text-[15px] font-bold text-tinta-2">Esta semana</h2>
        <ul className="mt-2 grid grid-cols-4 gap-1.5">
          {TIPOS.filter((t) => t.id !== "otro").map((t) => {
            const E = ESTILO[t.id];
            const n = semana.filter((e) => e.tipo === t.id).length;
            return (
              <li key={t.id} title={t.corto} className="flex min-w-0 flex-col items-center rounded-[12px] px-1 py-1.5" style={{ background: E.suave }}>
                <span className="flex items-center gap-1" style={{ color: E.texto }}>
                  <E.icono aria-hidden size={15} strokeWidth={2.2} />
                  <span className="num text-[19px] leading-none font-bold">{n}</span>
                </span>
                <span className="mt-0.5 block max-w-full truncate text-[12px] font-semibold text-tinta-2">{t.corto}</span>
              </li>
            );
          })}
        </ul>
      </section>

      {/* Próximos: los 3 siguientes, en filas finas */}
      <section aria-labelledby="titulo-proximos" className="vidrio hidden min-w-0 rounded-[20px] px-4 py-3 md:col-span-2 md:block lg:col-span-1">
        <h2 id="titulo-proximos" className="text-[15px] font-bold text-tinta-2">Próximos</h2>
        {proximos.length ? (
          <ol className="mt-1.5 flex flex-col">
            {proximos.slice(0, 3).map((e) => {
              const E = ESTILO[e.tipo];
              return (
                <li key={e.id}>
                  <button type="button" onClick={() => onEvento(e)} className="flex w-full min-w-0 items-center gap-2 rounded-[10px] px-1 py-1 text-left hover:bg-cielo">
                    <span aria-hidden className="size-2.5 shrink-0 rounded-full" style={{ background: E.barra }} />
                    <span className="min-w-0 flex-1 truncate text-[15px] font-semibold">{e.titulo}</span>
                    <span className="num shrink-0 text-[13px] text-tinta-3">
                      {DIAS_CORTOS[diaSemana(e.fecha)].slice(0, 3)} {aFecha(e.fecha).getUTCDate()} · {e.todo_el_dia ? "Todo el día" : horaLegible(e.hora)}
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
        ) : (
          <p className="mt-1 text-[15px] text-tinta-2">Nada agendado. Usa “Agendar”.</p>
        )}
      </section>
    </aside>
  );
}
function Detalle({ evento, onCerrar, onEditar, onCancelado }: { evento: Evento; onCerrar: () => void; onEditar: () => void; onCancelado: (m: string) => void }) {
  const E = ESTILO[evento.tipo];
  const [pendiente, iniciar] = useTransition();
  const [confirmar, setConfirmar] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();
  return (
    <Hoja titulo={evento.titulo} descripcion={NOMBRE_TIPO[evento.tipo]} onCerrar={onCerrar}>
      <div className="flex flex-col gap-3 rounded-[20px] p-4" style={{ background: E.suave }}>
        <p className="flex items-center gap-2.5 font-semibold" style={{ color: E.texto }}>
          <E.icono aria-hidden size={20} /> <span className="first-letter:uppercase">{fechaLarga(evento.fecha)}</span>
        </p>
        <p className="num flex items-center gap-2.5 text-tinta">
          <Clock aria-hidden size={18} className="text-tinta-3" /> {textoHora(evento)}
        </p>
        {evento.proveedor && (
          <p className="flex items-center gap-2.5 text-tinta">
            <Handshake aria-hidden size={18} className="text-tinta-3" /> {evento.proveedor}
          </p>
        )}
        {evento.lugar && (
          <p className="flex items-center gap-2.5 text-tinta">
            <MapPin aria-hidden size={18} className="text-tinta-3" /> {evento.lugar}
          </p>
        )}
      </div>
      {evento.notas && <p className="text-tinta-2">{evento.notas}</p>}
      {error && (
        <p role="alert" className="font-semibold text-mal">
          {error}
        </p>
      )}
      {confirmar ? (
        <div className="flex flex-col gap-3 rounded-[20px] bg-mal-suave p-4">
          <p className="font-semibold text-mal">¿Cancelar este evento? Quedará registrado en la bitácora.</p>
          <div className="flex flex-wrap gap-2">
            <Boton
              variante="peligro"
              disabled={pendiente}
              onClick={() =>
                iniciar(async () => {
                  const r = await cancelarEvento(evento.id);
                  if (r.ok) {
                    onCancelado(r.mensaje ?? "Evento cancelado.");
                    router.refresh();
                  } else setError(r.error);
                })
              }
            >
              Sí, cancelar evento
            </Boton>
            <Boton variante="fantasma" onClick={() => setConfirmar(false)}>
              No
            </Boton>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          <Boton onClick={onEditar}>Editar</Boton>
          <Boton variante="secundario" onClick={() => setConfirmar(true)}>
            Cancelar evento
          </Boton>
          <Boton variante="fantasma" onClick={onCerrar}>
            Cerrar
          </Boton>
        </div>
      )}
    </Hoja>
  );
}

function Formulario({ inicial, proveedores, onCerrar, onGuardado }: { inicial: EventoForm; proveedores: { id: string; nombre: string }[]; onCerrar: () => void; onGuardado: (m: string) => void }) {
  const [f, setF] = useState<EventoForm>(inicial);
  const [error, setError] = useState<string | null>(null);
  const [pendiente, iniciar] = useTransition();
  const router = useRouter();
  const poner = <K extends keyof EventoForm>(k: K, v: EventoForm[K]) => setF((x) => ({ ...x, [k]: v }));
  const conProveedor = f.tipo === "compra" || f.tipo === "proveedor" || f.tipo === "envio";

  return (
    <Hoja titulo={inicial.id ? "Editar evento" : "Agendar"} descripcion="Las horas son de Lima." onCerrar={onCerrar} ancho="max-w-xl">
      <form
        className="flex flex-col gap-4"
        onSubmit={(ev) => {
          ev.preventDefault();
          setError(null);
          iniciar(async () => {
            const r = await guardarEvento({ ...f, proveedor_id: conProveedor ? f.proveedor_id : null });
            if (r.ok) {
              onGuardado(r.mensaje ?? "Listo.");
              router.refresh();
            } else setError(r.error);
          });
        }}
      >
        <fieldset>
          <legend className="mb-2 px-1 text-[17px] font-semibold">¿Qué es?</legend>
          <div className="flex flex-wrap gap-2">
            {TIPOS.map((t) => {
              const E = ESTILO[t.id];
              const activo = f.tipo === t.id;
              return (
                <label
                  key={t.id}
                  className={cx("presionable inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full px-4 text-[16px] font-semibold", activo ? "text-white" : "")}
                  style={activo ? { background: E.barra, color: t.id === "envio" ? "#3b2402" : "#fff" } : { background: E.suave, color: E.texto }}
                >
                  <input type="radio" name="tipo" value={t.id} checked={activo} onChange={() => poner("tipo", t.id)} className="sr-only" />
                  <E.icono aria-hidden size={16} strokeWidth={2.2} /> {t.texto}
                </label>
              );
            })}
          </div>
        </fieldset>
        <Campo etiqueta="Título" htmlFor="ev-titulo">
          <Entrada id="ev-titulo" value={f.titulo} maxLength={120} onChange={(e) => poner("titulo", e.target.value)} placeholder="Ej.: Entrega de pollo" required />
        </Campo>
        <div className="grid gap-4 sm:grid-cols-3">
          <Campo etiqueta="Fecha" htmlFor="ev-fecha" className="sm:col-span-1">
            <Entrada id="ev-fecha" type="date" value={f.fecha} onChange={(e) => poner("fecha", e.target.value)} required />
          </Campo>
          {!f.todo_el_dia && (
            <>
              <Campo etiqueta="Desde" htmlFor="ev-hora">
                <Entrada id="ev-hora" type="time" value={f.hora} onChange={(e) => poner("hora", e.target.value)} required />
              </Campo>
              <Campo etiqueta="Hasta" htmlFor="ev-fin">
                <Entrada id="ev-fin" type="time" value={f.hora_fin} onChange={(e) => poner("hora_fin", e.target.value)} />
              </Campo>
            </>
          )}
        </div>
        <label className="inline-flex cursor-pointer items-center gap-3 px-1 font-semibold">
          <input type="checkbox" checked={f.todo_el_dia} onChange={(e) => poner("todo_el_dia", e.target.checked)} className="size-5 accent-[var(--color-luvio)]" />
          Todo el día
        </label>
        {conProveedor && (
          <Campo etiqueta="Proveedor" htmlFor="ev-prov" ayuda="Opcional. Así sabes a quién le compras o quién te trae el insumo.">
            <Selector id="ev-prov" value={f.proveedor_id ?? ""} onChange={(e) => poner("proveedor_id", e.target.value || null)}>
              <option value="">Sin proveedor</option>
              {proveedores.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nombre}
                </option>
              ))}
            </Selector>
          </Campo>
        )}
        <Campo etiqueta="Lugar" htmlFor="ev-lugar">
          <Entrada id="ev-lugar" value={f.lugar} maxLength={120} onChange={(e) => poner("lugar", e.target.value)} placeholder="Ej.: Mercado Moshoqueque" />
        </Campo>
        <Campo etiqueta="Notas" htmlFor="ev-notas">
          <textarea
            id="ev-notas"
            value={f.notas}
            maxLength={500}
            rows={3}
            onChange={(e) => poner("notas", e.target.value)}
            placeholder="Ej.: 40 kg de pollo entero"
            className={cx(claseEntrada, "min-h-24 rounded-[20px] py-3")}
          />
        </Campo>
        {error && (
          <p role="alert" className="px-1 font-semibold text-mal">
            {error}
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <Boton type="submit" disabled={pendiente}>
            {pendiente ? "Guardando…" : inicial.id ? "Guardar cambios" : "Agendar"}
          </Boton>
          <Boton variante="fantasma" onClick={onCerrar}>
            Cancelar
          </Boton>
        </div>
      </form>
    </Hoja>
  );
}
