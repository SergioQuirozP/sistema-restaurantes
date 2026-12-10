import Link from "next/link";
import { redirect } from "next/navigation";
import { Plus } from "lucide-react";
import { consultar, requerirOperador } from "@/lib/auth/contexto";
import { puede, puedeVerInsumos } from "@/lib/auth/permisos";
import { cantidadLegible, costoPorUnidadGrande, exacto } from "@/lib/formato";
import { ConExacto } from "@/components/numero";
import { BotonEnlace, DatoEjemplo, Encabezado, Vacio } from "@/components/ui";

export const metadata = { title: "Sub-recetas" };

export default async function Subrecetas() {
  const ctx = await requerirOperador();
  if (!puedeVerInsumos(ctx.operador.rol)) redirect("/inicio");
  const puedeEditar = puede(ctx.operador.rol, "cambiar_carta");
  // Una consulta: la base calcula el costo de cada sub-receta (antes se recalculaba toda la carta con 9 consultas).
  const lista = await consultar((c, x) =>
    c.q<{ id: string; nombre: string; rendimiento_cantidad: string; rendimiento_unidad: string; es_ejemplo: boolean; ingredientes: number; usos: number; costo: string }>(
      `select s.id, s.nombre, s.rendimiento_cantidad, s.rendimiento_unidad, s.es_ejemplo,
              coalesce(public.costo_subreceta(s.id), 0)::text as costo,
              (select count(*) from subreceta_items si where si.subreceta_id = s.id and si.activo)::int as ingredientes,
              ((select count(*) from producto_items pi where pi.subreceta_id = s.id and pi.activo) +
               (select count(*) from subreceta_items si where si.subreceta_hija_id = s.id and si.activo))::int as usos
         from subrecetas s where s.restaurante_id = $1 and s.activo order by s.nombre`,
      [x.restaurante.id],
    ),
  );

  return (
    <div>
      <Encabezado
        titulo="Sub-recetas"
        proposito="Aquí armas {clave} que luego usas en varios platos. Ej.: el aderezo del broaster: 1 kg cuesta S/ 8.40, y cada plato usa 50 g."
        clave="las preparaciones base"
        acciones={
          puedeEditar ? (
            <BotonEnlace href="/subrecetas/nueva">
              <Plus aria-hidden size={18} strokeWidth={2} /> Nueva sub-receta
            </BotonEnlace>
          ) : undefined
        }
      />
      {lista.length === 0 ? (
        <Vacio titulo="Todavía no tienes sub-recetas" texto="Crea las salsas, aderezos y masas que preparas antes del servicio." />
      ) : (
        <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {lista.map((s) => (
            <li key={s.id}>
              <Link href={`/subrecetas/${s.id}`} className="fila presionable flex h-full flex-col gap-3 rounded-[24px] p-5">
                <p className="text-[19px] font-bold [overflow-wrap:anywhere]">{s.nombre}</p>
                <p className="num text-[28px] leading-none font-bold tracking-[-0.02em]">
                  <ConExacto exacto={exacto(s.costo, s.rendimiento_unidad)}>{costoPorUnidadGrande(s.costo, s.rendimiento_unidad)}</ConExacto>
                </p>
                <p className="num mt-auto flex flex-wrap items-center gap-x-3 gap-y-1 text-[14px] text-tinta-2">
                  <span>
                    Rinde {cantidadLegible(s.rendimiento_cantidad, s.rendimiento_unidad)}
                  </span>
                  <span>{s.ingredientes} ingredientes</span>
                  <span>{s.usos === 0 ? "Sin usar" : `Se usa en ${s.usos}`}</span>
                  <DatoEjemplo si={s.es_ejemplo} />
                </p>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
