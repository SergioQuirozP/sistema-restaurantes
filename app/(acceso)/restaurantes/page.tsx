import type { Metadata } from "next";
import { requerirDispositivo, restaurantesDelDispositivo } from "@/lib/auth/contexto";
import { elegirRestaurante, salirDelDispositivo } from "@/app/acciones/sesion";
import { DatoEjemplo, NOMBRES_ROL_CORTO } from "@/components/nombres";
import { claseBoton } from "@/components/ui";

export const metadata: Metadata = { title: "Elige el restaurante" };

export default async function PaginaRestaurantes() {
  const disp = await requerirDispositivo();
  const lista = await restaurantesDelDispositivo(disp.userId);
  return (
    <div className="mx-auto w-full max-w-3xl">
      <header className="entrada mb-8">
        <h1 className="text-[40px] leading-[1.02] font-bold tracking-[-0.035em] sm:text-[52px]">¿En qué local trabajas hoy?</h1>
        <p className="mt-4 text-[19px] text-tinta-2">
          Este correo tiene acceso a varios locales. <span className="resaltado font-semibold">Elige uno para este equipo</span>; lo puedes
          cambiar luego desde el menú. Ej.: la tablet del local de Balta.
        </p>
      </header>
      <ul className="entrada-2 flex flex-col gap-3">
        {lista.map((r) => (
          <li key={r.id}>
            <form action={elegirRestaurante.bind(null, r.id)}>
              <button
                type="submit"
                className="presionable vidrio flex min-h-20 w-full items-center justify-between gap-4 rounded-[26px] px-6 py-4 text-left hover:bg-white"
              >
                <span className="min-w-0">
                  <span className="block truncate font-[family-name:var(--font-titulo)] text-[24px] font-bold tracking-[-0.02em]">{r.nombre}</span>
                  <span className="mt-1 flex flex-wrap items-center gap-2 text-[17px] text-tinta-2">
                    {r.ciudad ?? "Sin ciudad"} · Entras como {NOMBRES_ROL_CORTO[r.rol]} <DatoEjemplo si={r.es_ejemplo} />
                  </span>
                </span>
                <span aria-hidden className="text-[24px] text-luvio">→</span>
              </button>
            </form>
          </li>
        ))}
      </ul>
      <form action={salirDelDispositivo} className="mt-8">
        <button type="submit" className={claseBoton("fantasma")}>
          Salir de este equipo
        </button>
      </form>
    </div>
  );
}
