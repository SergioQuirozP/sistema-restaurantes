"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { entrarConPin } from "@/app/acciones/sesion";
import { TecladoPin } from "@/components/teclado-pin";
import { Avatar, NOMBRE_ROL_TITULO } from "@/components/nombres";
import { Boton, cx } from "@/components/ui";
import type { Rol } from "@/lib/auth/permisos";
import { inicioPara } from "@/lib/navegacion";

interface Persona {
  id: string;
  nombre: string;
  rol: Rol;
  avatar: string;
}

export default function ElegirPersona({ personas }: { personas: Persona[] }) {
  const router = useRouter();
  const [elegida, setElegida] = useState<Persona | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [bloqueado, setBloqueado] = useState(false);

  async function probar(pin: string) {
    if (!elegida) return false;
    setOcupado(true);
    setError(null);
    const r = await entrarConPin(elegida.id, pin);
    if (r.ok) {
      router.replace(inicioPara(elegida.rol));
      router.refresh();
      return true;
    }
    setOcupado(false);
    setError(r.mensaje);
    if (r.motivo === "bloqueado") setBloqueado(true);
    return false;
  }

  if (!personas.length) {
    return <p className="text-tinta-2">Todavía no hay personas en este restaurante. Soporte de Luvio las crea en Configuración.</p>;
  }

  if (elegida) {
    return (
      <div className="hoja vidrio-fuerte mx-auto flex w-full max-w-md flex-col items-center gap-6 rounded-[32px] p-6 sm:p-8">
        <div className="flex flex-col items-center gap-3 text-center">
          <Avatar avatar={elegida.avatar} nombre={elegida.nombre} tam={96} />
          <div>
            <p className="font-[family-name:var(--font-titulo)] text-[26px] font-bold tracking-[-0.02em]">{elegida.nombre}</p>
            <p className="text-tinta-2">{NOMBRE_ROL_TITULO[elegida.rol]}</p>
          </div>
        </div>
        <TecladoPin onCompleto={probar} ocupado={ocupado} error={error} bloqueado={bloqueado} />
        <Boton
          variante="secundario"
          className="w-full"
          onClick={() => {
            setElegida(null);
            setError(null);
            setBloqueado(false);
          }}
        >
          Cambiar de usuario
        </Boton>
      </div>
    );
  }

  return (
    <ul className="entrada-2 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
      {personas.map((p) => (
        <li key={p.id}>
          <button
            type="button"
            onClick={() => setElegida(p)}
            className={cx(
              "presionable vidrio flex h-full w-full flex-col items-center gap-3 rounded-[28px] px-4 py-6 text-center hover:bg-white",
            )}
          >
            <Avatar avatar={p.avatar} nombre={p.nombre} tam={88} />
            <span className="w-full">
              <span className="line-clamp-2 block font-[family-name:var(--font-titulo)] text-[20px] leading-tight font-bold tracking-[-0.02em] break-words">
                {p.nombre}
              </span>
              <span className="mt-1 block text-[16px] text-tinta-2">{NOMBRE_ROL_TITULO[p.rol]}</span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}
