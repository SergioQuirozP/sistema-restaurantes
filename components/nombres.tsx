import Image from "next/image";
import type { Rol } from "@/lib/auth/permisos";
import { cx } from "./ui";
export { DatoEjemplo } from "./ui";

export const NOMBRES_ROL_CORTO: Record<Rol, string> = {
  admin: "admin",
  cajero: "cajero",
  mozo: "mozo",
  cocina: "cocina",
  soporte: "soporte Luvio",
};

export const NOMBRE_ROL_TITULO: Record<Rol, string> = {
  admin: "Admin",
  cajero: "Cajero",
  mozo: "Mozo",
  cocina: "Cocina",
  soporte: "Soporte Luvio",
};

/** Avatar de arcilla. Nunca círculos con iniciales. */
export function Avatar({ avatar, nombre, tam = 56, className }: { avatar: string; nombre: string; tam?: number; className?: string }) {
  const archivo = /^clay-\d{2}$/.test(avatar) ? avatar : "clay-01";
  return (
    <Image
      src={`/avatares/${archivo}.svg`}
      alt={`Foto de ${nombre}`}
      width={tam}
      height={tam}
      unoptimized
      className={cx("shrink-0 rounded-full shadow-[0_6px_14px_-6px_rgba(11,31,58,.35)]", className)}
    />
  );
}
