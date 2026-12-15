"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Printer, ArrowDownLeft, ArrowUpRight, Ban } from "lucide-react";
import { Boton, Entrada, Aviso, Tarjeta, cx, claseBoton } from "@/components/ui";
import { sol, hora, fecha } from "@/lib/formato";
import type { ResumenTurno } from "@/lib/mostrador/caja";
import { abrirCaja, moverCaja, cerrarCaja, anularPedido } from "@/app/acciones/mostrador";
import { CampoF, HojaAnular } from "../pedido/pos";
import { Hoja } from "@/components/hoja";
import { CompartirCierre } from "./compartir";

export interface VentaTurno {
  id: string;
  numero: number;
  estado: "abierto" | "cobrado" | "anulado";
  total: string;
  canal: string;
  mesa: string | null;
  en: string | null;
  medios: string | null;
  anulado_motivo: string | null;
  platos: string | null;
}

export interface PlatoTurno {
  producto_id: string;
  nombre: string;
  cantidad: number;
  total: string;
}

export function PanelCaja({
  resumen,
  ventas,
  platosTurno,
  ultimo,
  motivos,
  esAdmin,
  textoTurno,
  apertura = null,
  cuentas = [],
}: {
  resumen: ResumenTurno | null;
  ventas: VentaTurno[];
  platosTurno: PlatoTurno[];
  ultimo: { id: string; cerrado_en: string; texto: string | null } | null;
  motivos: string[];
  esAdmin: boolean;
  textoTurno: string | null;
  apertura?: { total: number; listas: number; rehacer: number } | null;
  cuentas?: { id: string; numero: number; mesa: string; total: string; desde: string }[];
}) {
  const router = useRouter();
  const [pendiente, iniciar] = useTransition();
  const [aviso, setAviso] = useState<{ tono: "bien" | "mal"; texto: string } | null>(null);
  const [monto, setMonto] = useState("");
  const [mov, setMov] = useState<{ tipo: "ingreso" | "egreso"; monto: string; motivo: string }>({ tipo: "egreso", monto: "", motivo: "" });
  const [cerrando, setCerrando] = useState(false);
  const [anular, setAnular] = useState<VentaTurno | null>(null);

  const correr = (f: () => Promise<{ ok: boolean; error?: string; mensaje?: string }>, despues?: () => void) =>
    iniciar(async () => {
      const r = await f();
      if (!r.ok) return setAviso({ tono: "mal", texto: r.error ?? "No se pudo." });
      setAviso({ tono: "bien", texto: r.mensaje ?? "Listo." });
      despues?.();
      router.refresh();
    });

  if (!resumen) {
    return (
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Tarjeta className="flex flex-col gap-4">
          <h2 className="text-[24px] font-bold tracking-[-0.02em]">La caja está cerrada</h2>
          <p className="text-tinta-2">Cuenta el sencillo con el que empiezas el día y ábrela. Mientras esté cerrada no se puede cobrar.</p>
          {apertura && apertura.total > 0 && apertura.listas < apertura.total && (
            <Aviso tono="atento">
              Antes de abrir: faltan <strong>{apertura.total - apertura.listas}</strong> de {apertura.total} tareas de apertura.{" "}
              <a href="/mostrador/tareas" className="font-semibold underline">
                Ver la lista
              </a>
            </Aviso>
          )}
          <CampoF etiqueta="Monto inicial (S/)" ayuda="El sencillo para dar vuelto. Ej.: 150.00">
            {(a) => <Entrada {...a} inputMode="decimal" value={monto} onChange={(e) => setMonto(e.target.value)} placeholder="0.00" />}
          </CampoF>
          {aviso && <Aviso tono={aviso.tono}>{aviso.texto}</Aviso>}
          <Boton disabled={pendiente} onClick={() => correr(() => abrirCaja(monto || "0"), () => setMonto(""))}>
            {pendiente ? "Abriendo…" : "Abrir caja"}
          </Boton>
        </Tarjeta>
        {ultimo && (
          <Tarjeta className="flex flex-col gap-3">
            <h2 className="text-[20px] font-bold">Último cierre</h2>
            <p className="text-tinta-2">Cerrado el {fecha(ultimo.cerrado_en)} a las {hora(ultimo.cerrado_en)}.</p>
            <a href={`/imprimir/cierre/${ultimo.id}`} target="_blank" rel="noopener" className={claseBoton("secundario")}>
              <Printer className="size-5" aria-hidden /> Imprimir resumen del cierre
            </a>
            {ultimo.texto && <CompartirCierre texto={ultimo.texto} />}
          </Tarjeta>
        )}
      </div>
    );
  }

  const efectivo = resumen.medios.find((m) => m.codigo === "efectivo");
  return (
    <div className="flex flex-col gap-5">
      {aviso && <Aviso tono={aviso.tono}>{aviso.texto}</Aviso>}
      {cuentas.length > 0 && (
        <div role="status" className="flex flex-col gap-2 rounded-[22px] border border-atento/30 bg-atento-suave px-4 py-3.5 sm:px-5">
          <p className="font-bold text-atento">{cuentas.length === 1 ? "1 mesa pidió la cuenta" : `${cuentas.length} mesas pidieron la cuenta`}</p>
          <ul className="flex flex-wrap gap-2">
            {cuentas.map((m) => (
              <li key={m.id}>
                <a href={`/mostrador/pedido?canal=mesas&pedido=${m.id}`} className="presionable inline-flex min-h-11 items-center gap-2 rounded-full bg-white px-4 font-semibold text-tinta hover:shadow-[0_0_0_2px_var(--color-atento)]">
                  Mesa {m.mesa} · <span className="tabular-nums">{sol(m.total)}</span> · desde {hora(m.desde)}
                </a>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="grid gap-4 sm:grid-cols-3">
        <Dato titulo="Efectivo en caja" valor={sol(efectivo?.esperado ?? 0)} detalle={`Empezó con ${sol(resumen.monto_inicial)}`} fuerte />
        <Dato titulo="Vendido en este turno" valor={sol(resumen.ventas)} detalle={`${resumen.pedidos} pedidos${resumen.anulados ? ` · ${resumen.anulados} anulados` : ""}`} />
        <Dato titulo="Caja abierta" valor={hora(resumen.abierto_en)} detalle={`Por ${resumen.abierto_por}`} />
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start">
        <Tarjeta className="flex min-w-0 flex-col gap-4">
          <h2 className="text-[20px] font-bold">Platos vendidos en el turno</h2>
          {platosTurno.length === 0 ? (
            <p className="text-tinta-2">Todavía no se ha vendido nada.</p>
          ) : (
            <div className="overflow-hidden rounded-[18px] border border-cielo-2">
              <table className="w-full text-[16px]">
                <thead className="bg-cielo text-left text-[14px] text-tinta-2">
                  <tr>
                    <th scope="col" className="px-4 py-2 font-semibold">Plato</th>
                    <th scope="col" className="px-3 py-2 text-right font-semibold">Cant.</th>
                    <th scope="col" className="px-4 py-2 text-right font-semibold">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-cielo-2">
                  {platosTurno.map((p) => (
                    <tr key={p.producto_id}>
                      <td className="px-4 py-2 [overflow-wrap:anywhere]">{p.nombre}</td>
                      <td className="px-3 py-2 text-right font-semibold tabular-nums">{p.cantidad}</td>
                      <td className="px-4 py-2 text-right tabular-nums">{sol(p.total)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="bg-cielo font-bold">
                  <tr>
                    <th scope="row" className="px-4 py-2 text-left">Total</th>
                    <td className="px-3 py-2 text-right tabular-nums">{platosTurno.reduce((s, p) => s + Number(p.cantidad), 0)}</td>
                    <td className="px-4 py-2 text-right tabular-nums">{sol(platosTurno.reduce((s, p) => s + Number(p.total), 0))}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
          <h2 className="mt-2 text-[20px] font-bold">Pedidos del turno</h2>
          {ventas.length === 0 ? (
            <p className="py-6 text-center text-tinta-2">Todavía no hay ventas en este turno.</p>
          ) : (
            <ul className="flex flex-col divide-y divide-tinta/8">
              {ventas.map((v) => (
                <li key={v.id} className={cx("flex flex-wrap items-center gap-x-3 gap-y-1 py-3", v.estado === "anulado" && "opacity-60")}>
                  <span className="w-16 font-bold tabular-nums">N.º {v.numero}</span>
                  <span className="min-w-0 flex-1">
                    <span className="font-semibold">{v.mesa ? `Mesa ${v.mesa}` : v.canal}</span>
                    {v.platos && <span className="block text-[15px] [overflow-wrap:anywhere]">{v.platos}</span>}
                    <span className="block text-[15px] text-tinta-2">
                      {v.en ? hora(v.en) : ""} · {v.estado === "anulado" ? `Anulado: ${v.anulado_motivo}` : (v.medios ?? "")}
                    </span>
                  </span>
                  <span className={cx("font-semibold tabular-nums", v.estado === "anulado" && "line-through")}>{sol(v.total)}</span>
                  <a href={`/imprimir/ticket/${v.id}`} target="_blank" rel="noopener" className="presionable grid size-10 place-items-center rounded-full text-tinta-2 hover:bg-white" aria-label={`Reimprimir ticket ${v.numero}`}>
                    <Printer className="size-[18px]" />
                  </a>
                  {v.estado === "cobrado" && (
                    <button onClick={() => setAnular(v)} className="presionable grid size-10 place-items-center rounded-full text-mal hover:bg-mal-suave" aria-label={`Anular venta ${v.numero}`}>
                      <Ban className="size-[18px]" />
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Tarjeta>

        <div className="flex flex-col gap-5">
          <Tarjeta className="flex flex-col gap-4">
            <h2 className="text-[20px] font-bold">Caja chica</h2>
            <div role="radiogroup" aria-label="Tipo de movimiento" className="grid grid-cols-2 gap-2">
              {(["egreso", "ingreso"] as const).map((t) => (
                <button
                  key={t}
                  role="radio"
                  aria-checked={mov.tipo === t}
                  onClick={() => setMov({ ...mov, tipo: t })}
                  className={cx("presionable inline-flex min-h-12 items-center justify-center gap-2 rounded-full font-semibold", mov.tipo === t ? "bg-luvio text-white" : "bg-white text-tinta-2")}
                >
                  {t === "egreso" ? <ArrowUpRight className="size-5" aria-hidden /> : <ArrowDownLeft className="size-5" aria-hidden />}
                  {t === "egreso" ? "Sale dinero" : "Entra dinero"}
                </button>
              ))}
            </div>
            <CampoF etiqueta="Monto (S/)">{(a) => <Entrada {...a} inputMode="decimal" value={mov.monto} onChange={(e) => setMov({ ...mov, monto: e.target.value })} placeholder="0.00" />}</CampoF>
            <CampoF etiqueta="Motivo" ayuda="Ej.: compra de gas, cambio de sencillo">
              {(a) => <Entrada {...a} value={mov.motivo} maxLength={200} onChange={(e) => setMov({ ...mov, motivo: e.target.value })} />}
            </CampoF>
            <Boton variante="suave" disabled={pendiente} onClick={() => correr(() => moverCaja(mov.tipo, mov.monto, mov.motivo), () => setMov({ ...mov, monto: "", motivo: "" }))}>
              Registrar
            </Boton>
            {resumen.movimientos.length > 0 && (
              <ul className="flex flex-col gap-1.5 border-t border-tinta/10 pt-3 text-[16px]">
                {resumen.movimientos.map((m, i) => (
                  <li key={i} className="flex justify-between gap-3">
                    <span className="min-w-0">
                      {hora(m.en)} · {m.motivo}
                    </span>
                    <span className={cx("font-semibold whitespace-nowrap tabular-nums", m.tipo === "egreso" ? "text-mal" : "text-bien")}>
                      {m.tipo === "egreso" ? "−" : "+"} {sol(m.monto)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Tarjeta>
          {textoTurno && (
            <Tarjeta className="flex flex-col gap-3">
              <h2 className="text-[20px] font-bold">Resumen del día</h2>
              <p className="text-[15px] text-tinta-2">Mándale al dueño cómo va el día: ventas por medio de pago, ganancia y anulaciones.</p>
              <CompartirCierre texto={textoTurno} titulo="Enviar por WhatsApp" />
            </Tarjeta>
          )}
          <Boton variante="peligro" onClick={() => setCerrando(true)}>
            Cerrar caja y cuadrar
          </Boton>
        </div>
      </div>

      {cerrando && <HojaCierre resumen={resumen} onCerrar={() => setCerrando(false)} onListo={(turno) => {
        setCerrando(false);
        window.open(`/imprimir/cierre/${turno}`, "_blank", "noopener");
        router.refresh();
      }} />}
      {anular && (
        <HojaAnular
          que={`la venta N.º ${anular.numero} (${sol(anular.total)})`}
          motivos={motivos}
          conPin={!esAdmin}
          onCerrar={() => setAnular(null)}
          onAnular={async (motivo, pin) => {
            const r = await anularPedido(anular.id, motivo, pin);
            if (!r.ok) return r.error;
            setAnular(null);
            setAviso({ tono: "bien", texto: r.mensaje ?? "Anulado." });
            router.refresh();
            return null;
          }}
        />
      )}
    </div>
  );
}

function Dato({ titulo, valor, detalle, fuerte }: { titulo: string; valor: string; detalle: string; fuerte?: boolean }) {
  return (
    <div className={cx("rounded-[28px] p-5", fuerte ? "bg-luvio text-white shadow-[0_16px_32px_-18px_rgba(31,79,224,.8)]" : "vidrio")}>
      <p className={cx("text-[16px] font-semibold", fuerte ? "text-white/80" : "text-tinta-2")}>{titulo}</p>
      <p className="mt-1 text-[30px] font-bold tracking-[-0.02em] tabular-nums">{valor}</p>
      <p className={cx("text-[15px]", fuerte ? "text-white/80" : "text-tinta-2")}>{detalle}</p>
    </div>
  );
}

function HojaCierre({ resumen, onCerrar, onListo }: { resumen: ResumenTurno; onCerrar: () => void; onListo: (turno: string) => void }) {
  const [contado, setContado] = useState<Record<string, string>>({});
  const [notas, setNotas] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  async function cerrar() {
    if (!contado.efectivo?.trim()) return setError("Cuenta el efectivo y escribe cuánto hay.");
    setOcupado(true);
    setError(null);
    const r = await cerrarCaja(contado, notas);
    setOcupado(false);
    if (!r.ok) return setError(r.error);
    onListo(r.datos!.turno);
  }
  return (
    <Hoja titulo="Cerrar caja" descripcion="Cuenta lo que hay y escríbelo. Si un medio cuadra, puedes dejarlo vacío." onCerrar={onCerrar} ancho="max-w-xl">
      <ul className="flex flex-col gap-3">
        {resumen.medios.map((m) => {
          const esp = Number(m.esperado);
          const c = contado[m.codigo];
          const dif = c && c.trim() !== "" ? Math.round((Number(c.replace(",", ".")) - esp) * 100) / 100 : null;
          return (
            <li key={m.codigo} className="grid grid-cols-[minmax(0,1fr)_140px] items-end gap-3 rounded-[20px] bg-white/70 p-3">
              <div>
                <p className="font-semibold">{m.nombre}</p>
                <p className="text-[15px] text-tinta-2">Debería haber {sol(esp)}</p>
                {dif !== null && (
                  <p className={cx("text-[15px] font-semibold", dif === 0 ? "text-bien" : dif > 0 ? "text-tinta" : "text-mal")}>
                    {dif === 0 ? "Cuadra" : dif > 0 ? `Sobra ${sol(dif)}` : `Falta ${sol(-dif)}`}
                  </p>
                )}
              </div>
              <CampoF etiqueta="Contado">
                {(a) => <Entrada {...a} inputMode="decimal" value={c ?? ""} placeholder={esp.toFixed(2)} onChange={(e) => setContado({ ...contado, [m.codigo]: e.target.value })} />}
              </CampoF>
            </li>
          );
        })}
      </ul>
      <CampoF etiqueta="Notas del cierre" ayuda="Opcional. Ej.: faltó S/ 2 de sencillo">
        {(a) => <Entrada {...a} value={notas} maxLength={300} onChange={(e) => setNotas(e.target.value)} />}
      </CampoF>
      {error && <Aviso tono="mal">{error}</Aviso>}
      <Boton variante="peligro" onClick={cerrar} disabled={ocupado}>
        {ocupado ? "Cerrando…" : "Cerrar caja e imprimir resumen"}
      </Boton>
    </Hoja>
  );
}