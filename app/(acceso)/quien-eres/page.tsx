import type { Metadata } from "next";
import Link from "next/link";
import { requerirRestaurante, restaurantesDelDispositivo } from "@/lib/auth/contexto";
import { obtenerMotor } from "@/lib/db/servidor";
import { comoUsuario } from "@/lib/db/motor";
import type { Rol } from "@/lib/auth/permisos";
import { salirDelDispositivo } from "@/app/acciones/sesion";
import { claseBoton } from "@/components/ui";
import ElegirPersona from "./elegir-persona";

export const metadata: Metadata = { title: "¿Quién eres?" };

export default async function PaginaQuienEres({ searchParams }: PageProps<"/quien-eres">) {
  const sp = await searchParams;
  const { dispositivo, restaurante } = await requerirRestaurante();
  const motor = await obtenerMotor();
  const personas = await comoUsuario(motor, { userId: dispositivo.userId }, (c) =>
    c.q<{ id: string; nombre_visible: string; rol: Rol; avatar: string }>(
      `select id, nombre_visible, rol, avatar from usuarios_restaurante
        where restaurante_id = $1 and activo
        order by case rol when 'admin' then 1 when 'cajero' then 2 when 'mozo' then 3 when 'cocina' then 4 else 5 end, nombre_visible`,
      [restaurante.id],
    ),
  );
  const varios = (await restaurantesDelDispositivo(dispositivo.userId)).length > 1;

  return (
    <div className="mx-auto w-full max-w-5xl">
      <header className="entrada mb-8 max-w-3xl">
        <p className="mb-2 text-[16px] font-semibold text-tinta-2">{restaurante.nombre}</p>
        <h1 className="text-[44px] leading-[1.02] font-bold tracking-[-0.035em] sm:text-[60px]">¿Quién eres?</h1>
        <p className="mt-4 text-[19px] text-tinta-2">
          Toca tu foto y escribe tu PIN. Así <span className="resaltado font-semibold">todo lo que hagas queda a tu nombre</span>. Ej.: si
          Rosa cambia un precio, la bitácora dice &quot;Rosa Chávez&quot;.
        </p>
        {sp.inactivo ? (
          <p role="status" className="mt-5 inline-block rounded-[18px] bg-luvio-suave px-4 py-3 font-semibold text-luvio-hondo">
            Pasaron 5 minutos sin actividad. Por seguridad, vuelve a poner tu PIN.
          </p>
        ) : null}
      </header>
      <ElegirPersona personas={personas.map((p) => ({ id: p.id, nombre: p.nombre_visible, rol: p.rol, avatar: p.avatar }))} />
      <div className="mt-10 flex flex-wrap gap-3">
        {varios && (
          <Link href="/restaurantes" className={claseBoton("secundario")}>
            Cambiar de local
          </Link>
        )}
        <form action={salirDelDispositivo}>
          <button type="submit" className={claseBoton("fantasma")}>
            Salir de este equipo
          </button>
        </form>
      </div>
    </div>
  );
}
