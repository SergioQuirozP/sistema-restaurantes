"use client";
/**
 * Metas del mes: cuánto llevas de lo que te propusiste vender, ganar y atender.
 * Verde si vas al ritmo (o ya llegaste), negro si vas un poco atrás, rojo si vas muy atrás.
 */
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Pencil, Target, Trophy } from "lucide-react";
import { Hoja } from "@/components/hoja";
import { Aviso, Boton, Campo, Entrada, claseTono, cx, type Tono } from "@/components/ui";
import { sol } from "@/lib/formato";
import { guardarMetas } from "@/app/acciones/metas";

export interface DatoMeta {
  id: "ventas" | "ganancia" | "pedidos";
  titulo: string;
  logrado: number;
  meta: number | null;
}

const BARRA: Record<Tono, string> = { bien: "bg-bien", neutro: "bg-tinta", mal: "bg-mal" };

function formato(id: DatoMeta["id"], n: number) {
  return id === "pedidos" ? `${Math.round(n).toLocaleString("en-US")} ${Math.round(n) === 1 ? "pedido" : "pedidos"}` : sol(n);
}

export function MetasDelMes({ datos, dia, diasMes, puedeEditar }: { datos: DatoMeta[]; dia: number; diasMes: number; puedeEditar: boolean }) {
  const [editando, setEditando] = useState(false);
  const ritmo = dia / diasMes;
  const conMeta = datos.filter((d) => d.meta);
  const restantes = Math.max(1, diasMes - dia + 1);

  return (
    <section aria-labelledby="titulo-metas" className="vidrio rounded-[var(--radius-tarjeta)] p-5 sm:p-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 id="titulo-metas" className="flex items-center gap-2 text-[22px] font-bold tracking-[-0.02em]">
            <Target aria-hidden className="size-6 text-luvio" /> Metas del mes
          </h2>
          <p className="mt-1 text-[16px] text-tinta-2">
            Día {dia} de {diasMes}: para ir al ritmo deberías llevar el <span className="num font-semibold text-tinta">{Math.round(ritmo * 100)} %</span>.
          </p>
        </div>
        {puedeEditar && (
          <Boton variante="fantasma" onClick={() => setEditando(true)} className="shrink-0">
            <Pencil aria-hidden className="size-4" /> {conMeta.length ? "Editar" : "Poner metas"}
          </Boton>
        )}
      </div>

      {conMeta.length === 0 ? (
        <p className="mt-4 rounded-[20px] bg-cielo px-4 py-5 text-center text-tinta-2">
          Todavía no hay metas. {puedeEditar ? "Ponle una meta de ventas, de ganancia o de pedidos y aquí verás cuánto te falta." : "El admin puede ponerlas."}
        </p>
      ) : (
        <ul className="mt-5 flex flex-col gap-5">
          {conMeta.map((d) => {
            const meta = d.meta!;
            const avance = Math.max(0, d.logrado / meta);
            const tono: Tono = avance >= 1 || avance >= ritmo ? "bien" : avance >= ritmo * 0.8 ? "neutro" : "mal";
            const falta = Math.max(0, meta - d.logrado);
            return (
              <li key={d.id}>
                <div className="flex items-baseline justify-between gap-3">
                  <span className="font-semibold">{d.titulo}</span>
                  <span className={cx("num text-[26px] leading-none font-bold tracking-[-0.02em]", claseTono(tono))}>{Math.floor(avance * 100)} %</span>
                </div>
                <div
                  role="progressbar"
                  aria-label={`${d.titulo}: ${Math.floor(avance * 100)} % de la meta`}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.min(100, Math.floor(avance * 100))}
                  className="relative mt-2 h-3 overflow-hidden rounded-full bg-cielo-2"
                >
                  <div className={cx("h-full rounded-full transition-[width] duration-500", BARRA[tono])} style={{ width: `${Math.min(100, avance * 100)}%` }} />
                  {/* Marca del ritmo esperado para hoy */}
                  <span aria-hidden className="absolute top-0 h-full w-0.5 bg-tinta/40" style={{ left: `${Math.min(100, ritmo * 100)}%` }} />
                </div>
                <p className="mt-1.5 flex flex-wrap justify-between gap-x-3 text-[15px] text-tinta-2">
                  <span className="num">
                    {formato(d.id, d.logrado)} de {formato(d.id, meta)}
                  </span>
                  {falta === 0 ? (
                    <span className="inline-flex items-center gap-1 font-semibold text-bien">
                      <Trophy aria-hidden className="size-4" /> ¡Meta cumplida!
                    </span>
                  ) : (
                    <span className="num">
                      Faltan <span className={cx("font-semibold", claseTono(tono))}>{formato(d.id, falta)}</span> · unos {formato(d.id, falta / restantes)} por día
                    </span>
                  )}
                </p>
              </li>
            );
          })}
        </ul>
      )}

      {editando && <EditarMetas datos={datos} onCerrar={() => setEditando(false)} />}
    </section>
  );
}

function EditarMetas({ datos, onCerrar }: { datos: DatoMeta[]; onCerrar: () => void }) {
  const valor = (id: DatoMeta["id"]) => String(datos.find((d) => d.id === id)?.meta ?? "");
  const [form, setForm] = useState({ ventas: valor("ventas"), ganancia: valor("ganancia"), pedidos: valor("pedidos") });
  const [error, setError] = useState<string | null>(null);
  const [pendiente, iniciar] = useTransition();
  const router = useRouter();

  return (
    <Hoja titulo="Metas del mes" descripcion="Lo que te propones lograr cada mes. Deja vacío lo que no quieras medir." onCerrar={onCerrar}>
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          setError(null);
          iniciar(async () => {
            const r = await guardarMetas(form);
            if (!r.ok) return setError(r.error);
            router.refresh();
            onCerrar();
          });
        }}
      >
        <Campo etiqueta="Ventas del mes (S/)" ayuda="Lo cobrado, con impuestos. Ej.: 30000" htmlFor="meta-ventas">
          <Entrada id="meta-ventas" inputMode="decimal" value={form.ventas} onChange={(e) => setForm({ ...form, ventas: e.target.value })} />
        </Campo>
        <Campo etiqueta="Ganancia neta del mes (S/)" ayuda="Lo que realmente queda. Ej.: 9000" htmlFor="meta-ganancia">
          <Entrada id="meta-ganancia" inputMode="decimal" value={form.ganancia} onChange={(e) => setForm({ ...form, ganancia: e.target.value })} />
        </Campo>
        <Campo etiqueta="Pedidos del mes" ayuda="Ej.: 1000" htmlFor="meta-pedidos">
          <Entrada id="meta-pedidos" inputMode="numeric" value={form.pedidos} onChange={(e) => setForm({ ...form, pedidos: e.target.value })} />
        </Campo>
        {error && <Aviso tono="mal">{error}</Aviso>}
        <Boton type="submit" disabled={pendiente}>
          {pendiente ? "Guardando…" : "Guardar metas"}
        </Boton>
      </form>
    </Hoja>
  );
}
