"use client";

import { useState, useTransition } from "react";
import { Plus } from "lucide-react";
import { cambiarActivo, cambiarPin, crearPersona, editarPersona } from "@/app/acciones/configuracion";
import { useAutorizacionAdmin } from "@/components/autorizacion-admin";
import { Avatar, NOMBRE_ROL_TITULO } from "@/components/nombres";
import { Aviso, Boton, Campo, DatoEjemplo, Entrada, Pildora, Selector, cx } from "@/components/ui";
import type { Rol } from "@/lib/auth/permisos";

export interface PersonaFila {
  id: string;
  nombre_visible: string;
  rol: Rol;
  avatar: string;
  activo: boolean;
  es_ejemplo: boolean;
  bloqueado_hasta: string | null;
  correo: string | null;
}

const AVATARES = Array.from({ length: 12 }, (_, i) => `clay-${String(i + 1).padStart(2, "0")}`);

const AYUDA_ROL: Record<Rol, string> = {
  admin: "Dueño o encargado: ve todo, cambia precios y configuración.",
  cajero: "Cobra, abre y cierra caja, toma pedidos y marca agotados.",
  mozo: "Toma pedidos desde el celular. No ve costos ni configuración.",
  cocina: "Ve la cocina, marca agotados y registra compras y mermas.",
  soporte: "Equipo de Luvio: configura y acompaña. Solo soporte puede dar este rol.",
};

function ElegirAvatar({ valor, onCambio }: { valor: string; onCambio: (v: string) => void }) {
  return (
    <fieldset>
      <legend className="px-1 text-[16px] font-semibold">Foto</legend>
      <div className="mt-2 flex flex-wrap gap-2">
        {AVATARES.map((a) => (
          <button
            key={a}
            type="button"
            onClick={() => onCambio(a)}
            aria-pressed={valor === a}
            aria-label={`Elegir avatar ${a.slice(-2)}`}
            className={cx("presionable rounded-full p-1", valor === a ? "bg-luvio" : "bg-transparent hover:bg-white")}
          >
            <Avatar avatar={a} nombre={`avatar ${a.slice(-2)}`} tam={52} />
          </button>
        ))}
      </div>
    </fieldset>
  );
}

export function Usuarios({ personas, rolActual }: { personas: PersonaFila[]; rolActual: Rol }) {
  const [modo, setModo] = useState<{ tipo: "nuevo" } | { tipo: "editar" | "pin"; id: string } | null>(null);
  const [mensaje, setMensaje] = useState<{ tono: "bien" | "mal"; texto: string } | null>(null);
  const [pendiente, iniciar] = useTransition();
  const [nuevo, setNuevo] = useState({ nombre: "", rol: "mozo" as Rol, avatar: "clay-08", pin: "", correo: "", clave: "", sinCorreo: true });
  const [edicion, setEdicion] = useState({ nombre: "", rol: "mozo" as Rol, avatar: "clay-01" });
  const [pin, setPin] = useState("");
  const { pedir, dialogo } = useAutorizacionAdmin();
  const roles: Rol[] = rolActual === "soporte" ? ["admin", "cajero", "mozo", "cocina", "soporte"] : ["admin", "cajero", "mozo", "cocina"];

  function ejecutar(fn: () => Promise<{ ok: true; mensaje?: string } | { ok: false; error: string }>) {
    iniciar(async () => {
      const r = await fn();
      if (r.ok) {
        setMensaje({ tono: "bien", texto: r.mensaje ?? "Listo." });
        setModo(null);
      } else setMensaje({ tono: "mal", texto: r.error });
    });
  }

  async function probarAutorizacion() {
    const quien = await pedir("una prueba de autorización (no cambia nada)");
    setMensaje(quien ? { tono: "bien", texto: `Autorizado por ${quien.nombre}. Quedó registrado en la bitácora.` } : { tono: "mal", texto: "Se canceló la autorización." });
  }

  return (
    <div className="flex flex-col gap-4">
      {dialogo}
      {mensaje && <Aviso tono={mensaje.tono}>{mensaje.texto}</Aviso>}
      <div className="flex flex-wrap gap-3">
        {modo?.tipo !== "nuevo" && (
          <Boton variante="suave" onClick={() => { setMensaje(null); setModo({ tipo: "nuevo" }); }}>
            <Plus aria-hidden size={18} strokeWidth={2} /> Agregar persona
          </Boton>
        )}
        <Boton variante="secundario" onClick={probarAutorizacion}>
          Probar autorización del admin
        </Boton>
      </div>

      {modo?.tipo === "nuevo" && (
        <div className="flex flex-col gap-5 rounded-[24px] bg-cielo/70 p-4 sm:p-6">
          <div className="grid gap-5 sm:grid-cols-2">
            <Campo etiqueta="Nombre" htmlFor="p-nombre" ayuda="Como lo verán todos en la pantalla ¿Quién eres? Ej.: Ana Sandoval">
              <Entrada id="p-nombre" value={nuevo.nombre} onChange={(e) => setNuevo({ ...nuevo, nombre: e.target.value })} maxLength={60} />
            </Campo>
            <Campo etiqueta="Rol" htmlFor="p-rol" ayuda={AYUDA_ROL[nuevo.rol]}>
              <Selector id="p-rol" value={nuevo.rol} onChange={(e) => setNuevo({ ...nuevo, rol: e.target.value as Rol })}>
                {roles.map((r) => (
                  <option key={r} value={r}>
                    {NOMBRE_ROL_TITULO[r]}
                  </option>
                ))}
              </Selector>
            </Campo>
            <Campo etiqueta="PIN de 4 dígitos" htmlFor="p-pin" ayuda="Con esto entra cada día. Que no sea 1234 ni su fecha de nacimiento.">
              <Entrada
                id="p-pin"
                inputMode="numeric"
                autoComplete="off"
                maxLength={4}
                value={nuevo.pin}
                onChange={(e) => setNuevo({ ...nuevo, pin: e.target.value.replace(/\D/g, "").slice(0, 4) })}
                className="num tracking-[0.4em]"
              />
            </Campo>
            <div className="sm:col-span-2">
              <label className="flex min-h-12 cursor-pointer items-start gap-3 rounded-[20px] bg-white/70 px-4 py-3">
                <input
                  type="checkbox"
                  checked={nuevo.sinCorreo}
                  onChange={(e) => setNuevo({ ...nuevo, sinCorreo: e.target.checked })}
                  className="mt-0.5 size-6 shrink-0 accent-[var(--color-luvio)]"
                />
                <span>
                  <span className="block font-semibold">No tiene correo, solo usará su PIN</span>
                  <span className="mt-0.5 block text-[15px] text-tinta-2">
                    Lo normal para mozos y cocina: usan el equipo del local, que ya tiene la sesión abierta.
                  </span>
                </span>
              </label>
            </div>
            {!nuevo.sinCorreo && (
              <>
                <Campo etiqueta="Correo" htmlFor="p-correo" ayuda="Para que pueda abrir sesión en su propio equipo.">
                  <Entrada id="p-correo" type="email" value={nuevo.correo} onChange={(e) => setNuevo({ ...nuevo, correo: e.target.value })} />
                </Campo>
                <Campo etiqueta="Contraseña inicial" htmlFor="p-clave" ayuda="Mínimo 8 caracteres. Si el correo ya existe, se mantiene su contraseña.">
                  <Entrada id="p-clave" type="password" autoComplete="new-password" value={nuevo.clave} onChange={(e) => setNuevo({ ...nuevo, clave: e.target.value })} />
                </Campo>
              </>
            )}
            <div className="sm:col-span-2">
              <ElegirAvatar valor={nuevo.avatar} onCambio={(a) => setNuevo({ ...nuevo, avatar: a })} />
            </div>
          </div>
          <div className="flex flex-wrap gap-3">
            <Boton disabled={pendiente} onClick={() => ejecutar(() => crearPersona(nuevo))}>
              {pendiente ? "Guardando…" : "Agregar persona"}
            </Boton>
            <Boton variante="fantasma" onClick={() => setModo(null)}>
              Cancelar
            </Boton>
          </div>
        </div>
      )}

      <ul className="flex flex-col gap-2">
        {personas.map((p) => {
          const bloqueado = p.bloqueado_hasta && new Date(p.bloqueado_hasta) > new Date();
          const editandoEsta = modo && modo.tipo !== "nuevo" && modo.id === p.id;
          return (
            <li key={p.id} className={cx("rounded-[22px] bg-white/75 px-4 py-3 sm:px-5", !p.activo && "opacity-60")}>
              <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                <div className="flex min-w-0 items-center gap-4">
                  <Avatar avatar={p.avatar} nombre={p.nombre_visible} tam={52} />
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-2 font-semibold break-words">
                      {p.nombre_visible}
                      {!p.activo && <Pildora tono="gris">Desactivado</Pildora>}
                      {bloqueado && <Pildora tono="mal">PIN bloqueado</Pildora>}
                      <DatoEjemplo si={p.es_ejemplo} />
                    </p>
                    <p className="text-[15px] text-tinta-2">
                      <span className="font-semibold text-tinta">{NOMBRE_ROL_TITULO[p.rol]}</span>
                      <span className="block [overflow-wrap:anywhere]">{p.correo && !p.correo.endsWith("@sin-correo.local") ? p.correo : "Solo entra con PIN"}</span>
                    </p>
                  </div>
                </div>
                {!editandoEsta && (
                  <div className="flex shrink-0 flex-wrap gap-2">
                    <Boton
                      variante="secundario"
                      disabled={!p.activo || pendiente}
                      onClick={() => {
                        setMensaje(null);
                        setEdicion({ nombre: p.nombre_visible, rol: p.rol, avatar: p.avatar });
                        setModo({ tipo: "editar", id: p.id });
                      }}
                    >
                      Editar
                    </Boton>
                    <Boton variante="secundario" disabled={!p.activo || pendiente} onClick={() => { setPin(""); setMensaje(null); setModo({ tipo: "pin", id: p.id }); }}>
                      Cambiar PIN
                    </Boton>
                    <Boton variante="fantasma" disabled={pendiente} onClick={() => ejecutar(() => cambiarActivo("usuarios_restaurante", p.id, !p.activo))}>
                      {p.activo ? "Desactivar" : "Reactivar"}
                    </Boton>
                  </div>
                )}
              </div>
              {editandoEsta && modo.tipo === "editar" && (
                <div className="mt-4 flex flex-col gap-5 rounded-[22px] bg-cielo/70 p-4 sm:p-5">
                  <div className="grid gap-5 sm:grid-cols-2">
                    <Campo etiqueta="Nombre" htmlFor={`e-nombre-${p.id}`} ayuda="Como aparece en la pantalla ¿Quién eres?">
                      <Entrada id={`e-nombre-${p.id}`} value={edicion.nombre} maxLength={60} onChange={(e) => setEdicion({ ...edicion, nombre: e.target.value })} />
                    </Campo>
                    <Campo etiqueta="Rol" htmlFor={`e-rol-${p.id}`} ayuda={AYUDA_ROL[edicion.rol]}>
                      <Selector id={`e-rol-${p.id}`} value={edicion.rol} onChange={(e) => setEdicion({ ...edicion, rol: e.target.value as Rol })}>
                        {(roles.includes(edicion.rol) ? roles : [...roles, edicion.rol]).map((r) => (
                          <option key={r} value={r}>
                            {NOMBRE_ROL_TITULO[r]}
                          </option>
                        ))}
                      </Selector>
                    </Campo>
                    <div className="sm:col-span-2">
                      <ElegirAvatar valor={edicion.avatar} onCambio={(a) => setEdicion({ ...edicion, avatar: a })} />
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-3">
                    <Boton disabled={pendiente} onClick={() => ejecutar(() => editarPersona(p.id, edicion))}>
                      {pendiente ? "Guardando…" : "Guardar cambios"}
                    </Boton>
                    <Boton variante="fantasma" onClick={() => setModo(null)}>
                      Cancelar
                    </Boton>
                  </div>
                </div>
              )}
              {editandoEsta && modo.tipo === "pin" && (
                <div className="mt-4 flex flex-col gap-4 rounded-[22px] bg-cielo/70 p-4 sm:flex-row sm:items-end sm:p-5">
                  <Campo etiqueta="PIN nuevo" htmlFor={`pin-${p.id}`} ayuda="4 dígitos. Si estaba bloqueado, se desbloquea." className="sm:w-64">
                    <Entrada
                      id={`pin-${p.id}`}
                      inputMode="numeric"
                      autoComplete="off"
                      maxLength={4}
                      value={pin}
                      onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 4))}
                      className="num tracking-[0.4em]"
                    />
                  </Campo>
                  <div className="flex gap-3 pb-7 sm:pb-[30px]">
                    <Boton disabled={pendiente || pin.length !== 4} onClick={() => ejecutar(() => cambiarPin(p.id, pin))}>
                      Guardar PIN
                    </Boton>
                    <Boton variante="fantasma" onClick={() => setModo(null)}>
                      Cancelar
                    </Boton>
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
