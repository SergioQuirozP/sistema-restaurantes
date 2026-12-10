"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import {
  BookOpenText,
  ChartNoAxesColumn,
  FileSpreadsheet,
  History,
  House,
  Layers,
  Menu,
  Settings,
  Truck,
  Wheat,
  X,
} from "lucide-react";
import type { ItemNav } from "@/lib/navegacion";
import { cx } from "./ui";
import { Avatar, NOMBRE_ROL_TITULO } from "./nombres";
import type { Rol } from "@/lib/auth/permisos";
import { cambiarDeUsuario } from "@/app/acciones/sesion";

const ICONOS = {
  inicio: House,
  costeo: ChartNoAxesColumn,
  carta: BookOpenText,
  insumos: Wheat,
  subrecetas: Layers,
  proveedores: Truck,
  importar: FileSpreadsheet,
  configuracion: Settings,
  bitacora: History,
} as const;

interface Props {
  items: ItemNav[];
  restaurante: string;
  esEjemplo: boolean;
  operador: { nombre: string; rol: Rol; avatar: string };
}

function Enlaces({ items, alNavegar }: { items: ItemNav[]; alNavegar?: () => void }) {
  const ruta = usePathname();
  return (
    <ul className="flex flex-col gap-1">
      {items.map((it) => {
        const activo = ruta === it.href || ruta.startsWith(`${it.href}/`);
        const Icono = ICONOS[it.icono];
        return (
          <li key={it.href}>
            <Link
              href={it.href}
              onClick={alNavegar}
              aria-current={activo ? "page" : undefined}
              className={cx(
                "presionable flex min-h-12 items-center gap-3 rounded-full px-4 text-[16px] font-semibold",
                activo ? "bg-luvio text-white shadow-[0_10px_20px_-12px_rgba(31,79,224,.8)]" : "text-tinta-2 hover:bg-white/80 hover:text-tinta",
              )}
            >
              <Icono aria-hidden size={20} strokeWidth={1.75} />
              {it.texto}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function TarjetaOperador({ operador }: { operador: Props["operador"] }) {
  return (
    <div className="flex flex-col gap-3 rounded-[24px] bg-white/70 p-3">
      <div className="flex items-center gap-3">
        <Avatar avatar={operador.avatar} nombre={operador.nombre} tam={44} />
        <div className="min-w-0">
          <p className="truncate font-semibold">{operador.nombre}</p>
          <p className="text-[14px] text-tinta-2">{NOMBRE_ROL_TITULO[operador.rol]}</p>
        </div>
      </div>
      <form action={cambiarDeUsuario}>
        <button type="submit" className="presionable min-h-12 w-full rounded-full bg-luvio-suave px-4 text-[16px] font-semibold text-luvio-hondo hover:bg-[#d4e0ff]">
          Cambiar de usuario
        </button>
      </form>
    </div>
  );
}

export function MenuLateral({ items, restaurante, esEjemplo, operador }: Props) {
  // Se cierra al tocar un enlace (alNavegar), no con un efecto al cambiar de ruta.
  const [abierto, setAbierto] = useState(false);

  return (
    <>
      {/* Escritorio y tablet */}
      <aside className="vidrio-fijo sticky top-4 hidden h-[calc(100dvh-2rem)] w-[248px] shrink-0 flex-col justify-between gap-6 rounded-[30px] p-4 lg:flex">
        <div className="flex min-h-0 flex-col gap-6">
          <div className="px-2 pt-2">
            <p className="text-[14px] font-semibold text-tinta-2">Sistema Restaurantes</p>
            <p className="mt-0.5 line-clamp-2 font-[family-name:var(--font-titulo)] text-[21px] leading-tight font-bold tracking-[-0.02em] break-words">
              {restaurante}
            </p>
            {esEjemplo && <p className="mt-1 text-[13px] font-semibold text-atento">Restaurante de ejemplo</p>}
          </div>
          <nav aria-label="Menú principal" className="min-h-0 overflow-y-auto">
            <Enlaces items={items} />
          </nav>
        </div>
        <TarjetaOperador operador={operador} />
      </aside>

      {/* Celular */}
      <div className="vidrio-fijo sticky top-3 z-30 flex items-center justify-between gap-3 rounded-full py-2 pr-2 pl-3 lg:hidden">
        <div className="flex min-w-0 items-center gap-3">
          <Avatar avatar={operador.avatar} nombre={operador.nombre} tam={40} />
          <div className="min-w-0 leading-tight">
            <p className="truncate text-[15px] font-semibold">{operador.nombre}</p>
            <p className="truncate text-[13px] text-tinta-2">{restaurante}</p>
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
            className="vidrio-fuerte hoja absolute inset-x-3 top-3 flex max-h-[calc(100dvh-1.5rem)] flex-col gap-4 overflow-y-auto rounded-[30px] p-4"
          >
            <div className="flex items-center justify-between gap-3 px-2">
              <p className="line-clamp-2 font-[family-name:var(--font-titulo)] text-[20px] font-bold tracking-[-0.02em]">{restaurante}</p>
              <button
                type="button"
                onClick={() => setAbierto(false)}
                className="presionable inline-flex min-h-12 items-center gap-2 rounded-full px-4 font-semibold text-tinta-2 hover:bg-white"
              >
                <X aria-hidden size={20} strokeWidth={1.75} /> Cerrar
              </button>
            </div>
            <nav aria-label="Menú principal">
              <Enlaces items={items} alNavegar={() => setAbierto(false)} />
            </nav>
            <TarjetaOperador operador={operador} />
          </div>
        </div>
      )}
    </>
  );
}
