"use client";

import { useState, useTransition } from "react";
import { Plus } from "lucide-react";
import type { DefTabla } from "@/lib/config/tablas";
import { cambiarActivo, guardarRegistro } from "@/app/acciones/configuracion";
import { CampoDinamico, type ValorForm } from "./campo-dinamico";
import { Aviso, Boton, DatoEjemplo, Pildora, cx } from "./ui";
import { fecha, pct, sol } from "@/lib/formato";

export type FilaConfig = Record<string, string | number | boolean | null> & { id: string; activo: boolean; es_ejemplo: boolean };

function aForm(def: DefTabla, fila?: FilaConfig): Record<string, ValorForm> {
  const r: Record<string, ValorForm> = {};
  for (const c of def.campos) {
    const v = fila?.[c.campo];
    r[c.campo] = c.tipo === "bool" ? v === true : v === null || v === undefined ? "" : String(v);
  }
  return r;
}

function mostrar(def: DefTabla, campo: string, v: FilaConfig[string], refs?: Record<string, { valor: string; texto: string }[]>) {
  const c = def.campos.find((x) => x.campo === campo)!;
  if (v === null || v === undefined || v === "") return <span className="text-tinta-3">—</span>;
  switch (c.tipo) {
    case "bool":
      return v ? "Sí" : "No";
    case "pct":
      return <span className="num">{pct(v as string, 2)}</span>;
    case "dinero":
      return <span className="num">{sol(v as string)}</span>;
    case "fecha":
      return fecha(String(v));
    case "opcion":
      return c.opciones?.find((o) => o.valor === v)?.texto ?? String(v);
    case "ref":
      return refs?.[campo]?.find((o) => o.valor === v)?.texto ?? "—";
    default:
      return String(v);
  }
}

export function EditorTabla({
  def,
  filas,
  refs,
  puedeEditar,
}: {
  def: DefTabla;
  filas: FilaConfig[];
  refs?: Record<string, { valor: string; texto: string }[]>;
  puedeEditar: boolean;
}) {
  const [editando, setEditando] = useState<string | "nuevo" | null>(null);
  const [form, setForm] = useState<Record<string, ValorForm>>({});
  const [mensaje, setMensaje] = useState<{ tono: "bien" | "mal"; texto: string } | null>(null);
  const [pendiente, iniciar] = useTransition();
  const [verInactivos, setVerInactivos] = useState(false);

  const visibles = filas.filter((f) => verInactivos || f.activo);
  const inactivos = filas.filter((f) => !f.activo).length;
  const enLista = def.campos.filter((c) => c.enLista);

  function abrir(fila?: FilaConfig) {
    setMensaje(null);
    setEditando(fila ? fila.id : "nuevo");
    setForm(aForm(def, fila));
  }

  function guardar() {
    iniciar(async () => {
      const r = await guardarRegistro(def.tabla, editando === "nuevo" ? null : editando, form);
      if (r.ok) {
        setMensaje({ tono: "bien", texto: r.mensaje ?? "Guardado." });
        setEditando(null);
      } else setMensaje({ tono: "mal", texto: r.error });
    });
  }

  function alternar(fila: FilaConfig) {
    iniciar(async () => {
      const r = await cambiarActivo(def.tabla, fila.id, !fila.activo);
      setMensaje(r.ok ? { tono: "bien", texto: r.mensaje ?? "Listo." } : { tono: "mal", texto: r.error });
    });
  }

  const formulario = (esNuevo: boolean) => (
    <div className="flex flex-col gap-5 rounded-[24px] bg-cielo/70 p-4 sm:p-6">
      <div className="grid gap-5 sm:grid-cols-2">
        {def.campos
          .filter((c) => esNuevo || !c.soloCrear)
          .map((c) => (
            <div key={c.campo} className={cx(c.tipo === "bool" || c.ancho === "largo" ? "sm:col-span-2" : "")}>
              <CampoDinamico
                id={`${def.tabla}-${c.campo}`}
                def={c}
                valor={form[c.campo]}
                opcionesRef={refs?.[c.campo]}
                onCambio={(v) => setForm((f) => ({ ...f, [c.campo]: v }))}
              />
            </div>
          ))}
      </div>
      <div className="flex flex-wrap gap-3">
        <Boton onClick={guardar} disabled={pendiente}>
          {pendiente ? "Guardando…" : esNuevo ? `Agregar ${def.singular}` : "Guardar cambios"}
        </Boton>
        <Boton variante="fantasma" onClick={() => setEditando(null)} disabled={pendiente}>
          Cancelar
        </Boton>
      </div>
    </div>
  );

  return (
    <div className="flex flex-col gap-4">
      {mensaje && <Aviso tono={mensaje.tono}>{mensaje.texto}</Aviso>}
      {puedeEditar && def.crear && editando !== "nuevo" && (
        <div>
          <Boton variante="suave" onClick={() => abrir()}>
            <Plus aria-hidden size={18} strokeWidth={2} /> Agregar {def.singular}
          </Boton>
        </div>
      )}
      {editando === "nuevo" && formulario(true)}
      {visibles.length === 0 && editando !== "nuevo" && (
        <p className="rounded-[20px] bg-white/60 px-5 py-4 text-tinta-2">Todavía no hay registros. Usa &quot;Agregar {def.singular}&quot;.</p>
      )}
      <ul className="flex flex-col gap-2">
        {visibles.map((f) => (
          <li key={f.id} className={cx("rounded-[22px] bg-white/75 px-4 py-3 sm:px-5", !f.activo && "opacity-60")}>
            {editando === f.id ? (
              formulario(false)
            ) : (
              <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-2 font-semibold break-words">
                    {String(f[def.columnaNombre] ?? "")}
                    {!f.activo && <Pildora tono="gris">Desactivado</Pildora>}
                    <DatoEjemplo si={f.es_ejemplo} />
                    {f.por_confirmar === true && (
                      <Pildora tono="atento">{def.tabla === "tasas_impuesto" ? "Confirma esta tasa con tu contador" : "Comisión por confirmar"}</Pildora>
                    )}
                  </p>
                  <dl className="mt-1 flex flex-wrap gap-x-5 gap-y-1 text-[15px] text-tinta-2">
                    {enLista
                      .filter((c) => c.campo !== def.columnaNombre)
                      .map((c) => (
                        <div key={c.campo} className="flex gap-1.5">
                          <dt>{c.etiqueta}:</dt>
                          <dd className="font-semibold text-tinta">{mostrar(def, c.campo, f[c.campo], refs)}</dd>
                        </div>
                      ))}
                  </dl>
                </div>
                {puedeEditar && (
                  <div className="flex shrink-0 gap-2">
                    <Boton variante="secundario" onClick={() => abrir(f)} disabled={pendiente || !f.activo}>
                      Editar
                    </Boton>
                    <Boton variante="fantasma" onClick={() => alternar(f)} disabled={pendiente}>
                      {f.activo ? "Desactivar" : "Reactivar"}
                    </Boton>
                  </div>
                )}
              </div>
            )}
          </li>
        ))}
      </ul>
      {inactivos > 0 && (
        <div>
          <Boton variante="fantasma" onClick={() => setVerInactivos((v) => !v)}>
            {verInactivos ? "Ocultar desactivados" : `Ver desactivados (${inactivos})`}
          </Boton>
        </div>
      )}
    </div>
  );
}
