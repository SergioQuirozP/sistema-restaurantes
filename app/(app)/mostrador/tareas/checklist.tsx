"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, CheckCircle2, RotateCcw, ChevronDown } from "lucide-react";
import { marcarTarea, revisarTarea } from "@/app/acciones/tareas";
import { OPCIONES_AREA } from "@/lib/config/tablas";
import { Aviso, cx } from "@/components/ui";
import { hora } from "@/lib/formato";

export interface TareaDia {
  id: string;
  area: string;
  texto: string;
  estandar: string | null;
  registro: string | null;
  estado: "hecha" | "aprobada" | "rehacer" | null;
  hecho_por: string | null;
  hecho_en: string | null;
  revisado_por: string | null;
  nota: string | null;
}

const NOMBRE_AREA = Object.fromEntries(OPCIONES_AREA.map((o) => [o.valor, o.texto]));

export function Checklist({ tareas, momento, encargado }: { tareas: TareaDia[]; momento: "apertura" | "cierre"; encargado: boolean }) {
  const router = useRouter();
  const [pendiente, iniciar] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [rehaciendo, setRehaciendo] = useState<string | null>(null);
  const [nota, setNota] = useState("");

  const listas = tareas.filter((t) => t.estado === "hecha" || t.estado === "aprobada").length;
  const rehacer = tareas.filter((t) => t.estado === "rehacer").length;
  const total = tareas.length;
  const avance = total ? Math.round((listas / total) * 100) : 0;
  const areas = [...new Set(tareas.map((t) => t.area))];

  function correr(fn: () => Promise<{ ok: boolean; error?: string }>) {
    setError(null);
    iniciar(async () => {
      const r = await fn();
      if (!r.ok) setError(r.error ?? "No se pudo guardar.");
      router.refresh();
    });
  }

  if (total === 0) {
    return <Aviso>No hay tareas de {momento} todavía.{encargado ? " Agrégalas abajo en \"Editar la lista\"." : " Pídele al encargado que las cree."}</Aviso>;
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="vidrio rounded-[24px] p-5">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <p className="text-[17px]">
            <span className={cx("num text-[28px] font-bold tabular-nums", listas === total ? "text-bien" : "text-tinta")}>{listas}</span>
            <span className="text-tinta-2"> de {total} tareas listas</span>
          </p>
          {rehacer > 0 ? (
            <p className="font-semibold text-mal">{rehacer} para rehacer</p>
          ) : listas === total ? (
            <p className="font-semibold text-bien">¡{momento === "apertura" ? "Listos para abrir" : "Todo cerrado"}!</p>
          ) : null}
        </div>
        <div className="mt-3 h-3 overflow-hidden rounded-full bg-cielo" role="progressbar" aria-valuenow={avance} aria-valuemin={0} aria-valuemax={100} aria-label="Avance de las tareas">
          <div className={cx("h-full rounded-full transition-[width] duration-300", listas === total ? "bg-bien" : "bg-luvio")} style={{ width: `${avance}%` }} />
        </div>
      </div>
      {error && <Aviso tono="mal">{error}</Aviso>}
      <div className="grid gap-4 lg:grid-cols-2">
        {areas.map((area) => {
          const deArea = tareas.filter((t) => t.area === area);
          const ok = deArea.filter((t) => t.estado === "hecha" || t.estado === "aprobada").length;
          return (
            <section key={area} className="rounded-[24px] border border-cielo-2 bg-white p-4" aria-label={NOMBRE_AREA[area] ?? area}>
              <header className="mb-2 flex items-center justify-between px-1">
                <h2 className="text-[18px] font-bold">{NOMBRE_AREA[area] ?? area}</h2>
                <span className={cx("num rounded-full px-3 py-1 text-[14px] font-semibold", ok === deArea.length ? "bg-bien-suave text-bien" : "bg-cielo text-tinta-2")}>
                  {ok}/{deArea.length}
                </span>
              </header>
              <ul className="flex flex-col gap-2">
                {deArea.map((t) => {
                  const hecha = t.estado === "hecha" || t.estado === "aprobada";
                  return (
                    <li key={t.id} className={cx("rounded-[18px] px-3 py-2", t.estado === "rehacer" ? "bg-mal-suave" : hecha ? "bg-bien-suave/50" : "bg-cielo/40")}>
                      <div className="flex items-start gap-3">
                        <button
                          type="button"
                          role="checkbox"
                          aria-checked={hecha}
                          aria-label={`${t.texto}: ${hecha ? "lista" : "pendiente"}`}
                          disabled={pendiente || t.estado === "aprobada"}
                          onClick={() => correr(() => marcarTarea(t.id, !hecha))}
                          className={cx(
                            "presionable mt-0.5 flex size-11 shrink-0 items-center justify-center rounded-[14px] border-2",
                            hecha ? "border-bien bg-bien text-white" : t.estado === "rehacer" ? "border-mal bg-white" : "border-cielo-2 bg-white",
                          )}
                        >
                          {hecha && <Check className="size-6" aria-hidden />}
                        </button>
                        <div className="min-w-0 flex-1 py-1.5">
                          <p className={cx("font-semibold [overflow-wrap:anywhere]", hecha && "text-tinta-2")}>{t.texto}</p>
                          {t.estado === "rehacer" && (
                            <p className="mt-1 text-[15px] font-semibold text-mal">
                              Rehacer{t.revisado_por ? ` (pedido por ${t.revisado_por})` : ""}: {t.nota}
                            </p>
                          )}
                          {hecha && t.hecho_por && (
                            <p className="text-[14px] text-tinta-2">
                              Hecha por {t.hecho_por} · {hora(t.hecho_en)}
                              {t.estado === "aprobada" && (
                                <span className="ml-2 inline-flex items-center gap-1 font-semibold text-bien">
                                  <CheckCircle2 className="size-4" aria-hidden /> Aprobada{t.revisado_por ? ` por ${t.revisado_por}` : ""}
                                </span>
                              )}
                            </p>
                          )}
                          {t.estandar && (
                            <details className="group mt-1">
                              <summary className="inline-flex cursor-pointer list-none items-center gap-1 text-[14px] font-semibold text-luvio">
                                Cómo se hace <ChevronDown className="size-4 transition-transform group-open:rotate-180" aria-hidden />
                              </summary>
                              <p className="mt-1 text-[15px] text-tinta-2">{t.estandar}</p>
                            </details>
                          )}
                          {encargado && t.estado === "hecha" && t.registro && rehaciendo !== t.registro && (
                            <div className="mt-2 flex flex-wrap gap-2">
                              <button type="button" disabled={pendiente} onClick={() => correr(() => revisarTarea(t.registro!, true))} className="presionable inline-flex min-h-10 items-center gap-1 rounded-full bg-bien px-4 text-[15px] font-semibold text-white">
                                <CheckCircle2 className="size-4" aria-hidden /> Aprobar
                              </button>
                              <button
                                type="button"
                                disabled={pendiente}
                                onClick={() => {
                                  setRehaciendo(t.registro);
                                  setNota("");
                                }}
                                className="presionable inline-flex min-h-10 items-center gap-1 rounded-full bg-white px-4 text-[15px] font-semibold text-mal shadow-[0_0_0_1px_var(--color-mal)]"
                              >
                                <RotateCcw className="size-4" aria-hidden /> Rehacer
                              </button>
                            </div>
                          )}
                          {encargado && rehaciendo === t.registro && t.registro && (
                            <form
                              className="mt-2 flex flex-col gap-2"
                              onSubmit={(e) => {
                                e.preventDefault();
                                const id = t.registro!;
                                correr(async () => {
                                  const r = await revisarTarea(id, false, nota);
                                  if (r.ok) setRehaciendo(null);
                                  return r;
                                });
                              }}
                            >
                              <label htmlFor={`nota-${t.id}`} className="text-[15px] font-semibold">
                                ¿Qué falta para que quede bien?
                              </label>
                              <input
                                id={`nota-${t.id}`}
                                autoFocus
                                value={nota}
                                onChange={(e) => setNota(e.target.value)}
                                maxLength={300}
                                placeholder="Ej.: Falta reponer el papel toalla"
                                className="min-h-11 rounded-[14px] border border-cielo-2 bg-white px-3"
                              />
                              <div className="flex gap-2">
                                <button type="submit" disabled={pendiente} className="presionable min-h-10 rounded-full bg-mal px-4 text-[15px] font-semibold text-white">
                                  Mandar a rehacer
                                </button>
                                <button type="button" onClick={() => setRehaciendo(null)} className="presionable min-h-10 rounded-full px-4 text-[15px] font-semibold text-tinta-2">
                                  Cancelar
                                </button>
                              </div>
                            </form>
                          )}
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}