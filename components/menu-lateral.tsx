"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { BookOpenText, CalendarDays, ConciergeBell, House, LogOut, Menu, Package, Settings, UtensilsCrossed, X } from "lucide-react";
import { estaActivo, type ItemNav } from "@/lib/navegacion";
import { cx } from "./ui";
import { Avatar, NOMBRE_ROL_TITULO } from "./nombres";
import type { Rol } from "@/lib/auth/permisos";
import { cambiarDeUsuario } from "@/app/acciones/sesion";

const ICONOS = {
  inicio: House,
  mostrador: ConciergeBell,
  carta: BookOpenText,
  despensa: Package,
  calendario: CalendarDays,
  configuracion: Settings,
} as const;

interface Props {
  items: ItemNav[];
  restaurante: string;
  operador: { nombre: string; rol: Rol; avatar: string };
}

/** Enlaces del menú: el activo va en azul con una barra a la izquierda, sin fondo. */
function Enlaces({ items, alNavegar }: { items: ItemNav[]; alNavegar?: () => void }) {
  const ruta = usePathname();
  return (
    <ul className="flex flex-col gap-1">
      {items.map((it) => {
        const activo = estaActivo(it, ruta);
        const Icono = ICONOS[it.icono];
        return (
          <li key={it.href}>
            <Link
              href={it.href}
              onClick={alNavegar}
              aria-current={activo ? "page" : undefined}
              className={cx(
                "relative flex min-h-[52px] items-center gap-4 pr-4 pl-8 text-[18px] font-semibold transition-colors",
                "before:absolute before:inset-y-2 before:left-0 before:w-1.5 before:rounded-r-[10px] before:transition-colors",
                activo ? "text-luvio before:bg-luvio" : "text-tinta-3 before:bg-transparent hover:text-tinta",
              )}
            >
              <Icono aria-hidden size={22} strokeWidth={activo ? 2.2 : 1.8} />
              {it.texto}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function Marca({ restaurante }: { restaurante: string }) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-[12px] bg-luvio text-white">
        <UtensilsCrossed size={20} strokeWidth={2} />
      </span>
      <p className="line-clamp-2 text-[19px] leading-tight font-bold tracking-[-0.015em] break-words text-tinta">{restaurante}</p>
    </div>
  );
}

function BotonCambiar() {
  return (
    <form action={cambiarDeUsuario}>
      <button
        type="submit"
        className="presionable inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-luvio-suave px-3 text-[16px] font-semibold whitespace-nowrap text-luvio-hondo hover:bg-[#dfe2fd]"
      >
        <LogOut aria-hidden size={18} strokeWidth={2} /> Cambiar de usuario
      </button>
    </form>
  );
}

function TarjetaOperador({ operador }: { operador: Props["operador"] }) {
  return (
    <div className="flex flex-col gap-3 rounded-[20px] bg-cielo p-3">
      <div className="flex items-center gap-3">
        <Avatar avatar={operador.avatar} nombre={operador.nombre} tam={44} />
        <div className="min-w-0">
          <p className="truncate font-semibold">{operador.nombre}</p>
          <p className="text-[15px] text-tinta-2">{NOMBRE_ROL_TITULO[operador.rol]}</p>
        </div>
      </div>
      <BotonCambiar />
    </div>
  );
}

/** Barra superior en escritorio: local y fecha a la izquierda, quién está usando el sistema a la derecha. */
export function BarraSuperior({ restaurante, fecha, operador }: { restaurante: string; fecha: string; operador: Props["operador"] }) {
  return (
    <header className="sticky top-0 z-20 hidden h-[88px] items-center justify-between gap-6 border-b border-cielo-2 bg-white px-10 lg:flex">
      <div className="min-w-0">
        <p className="truncate text-[22px] leading-tight font-bold tracking-[-0.015em] text-tinta">{restaurante}</p>
        <p className="text-[16px] text-tinta-3 first-letter:uppercase">{fecha}</p>
      </div>
      <div className="flex shrink-0 items-center gap-3">
        <div className="text-right leading-tight">
          <p className="font-semibold text-tinta">{operador.nombre}</p>
          <p className="text-[15px] text-tinta-3">{NOMBRE_ROL_TITULO[operador.rol]}</p>
        </div>
        <Avatar avatar={operador.avatar} nombre={operador.nombre} tam={50} />
      </div>
    </header>
  );
}

export function MenuLateral({ items, restaurante, operador }: Props) {
  // Se cierra al tocar un enlace (alNavegar), no con un efecto al cambiar de ruta.
  const [abierto, setAbierto] = useState(false);

  return (
    <>
      {/* Escritorio y tablet */}
      <aside className="sticky top-0 hidden h-dvh w-[250px] shrink-0 flex-col justify-between gap-6 border-r border-cielo-2 bg-white pb-6 lg:flex">
        <div className="flex min-h-0 flex-col gap-4">
          <div className="flex h-[88px] items-center px-7">
            <Marca restaurante={restaurante} />
          </div>
          <nav aria-label="Menú principal" className="min-h-0 overflow-y-auto">
            <Enlaces items={items} />
          </nav>
        </div>
        <div className="px-5">
          <BotonCambiar />
        </div>
      </aside>

      {/* Celular */}
      <div className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-cielo-2 bg-white px-4 py-2.5 lg:hidden">
        <div className="flex min-w-0 items-center gap-3">
          <Avatar avatar={operador.avatar} nombre={operador.nombre} tam={40} />
          <div className="min-w-0 leading-tight">
            <p className="truncate text-[16px] font-semibold">{operador.nombre}</p>
            <p className="truncate text-[14px] text-tinta-2">{restaurante}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setAbierto(true)}
          aria-expanded={abierto}
          aria-controls="menu-movil"
          className="presionable inline-flex min-h-12 items-center gap-2 rounded-full bg-luvio px-5 font-semibold text-white"
        >
          <Menu aria-hidden size={20} strokeWidth={1.75} /> Menú
        </button>
      </div>
      {abierto && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Menú">
          <button type="button" aria-label="Cerrar menú" className="velo absolute inset-0 bg-tinta/25" onClick={() => setAbierto(false)} />
          <div
            id="menu-movil"
            className="hoja absolute inset-y-0 left-0 flex w-[min(320px,88vw)] flex-col gap-5 overflow-y-auto bg-white py-4 shadow-[var(--sombra-flotante)]"
          >
            <div className="flex items-center justify-between gap-3 px-5">
              <Marca restaurante={restaurante} />
              <button
                type="button"
                onClick={() => setAbierto(false)}
                className="presionable inline-flex min-h-12 shrink-0 items-center gap-2 rounded-full px-3 font-semibold text-tinta-2 hover:bg-cielo"
              >
                <X aria-hidden size={20} strokeWidth={1.75} /> Cerrar
              </button>
            </div>
            <nav aria-label="Menú principal">
              <Enlaces items={items} alNavegar={() => setAbierto(false)} />
            </nav>
            <div className="mt-auto px-4">
              <TarjetaOperador operador={operador} />
            </div>
          </div>
        </div>
      )}
    </>
  );
}
