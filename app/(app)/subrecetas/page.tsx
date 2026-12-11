import Link from "next/link";
import { redirect } from "next/navigation";
import { Plus } from "lucide-react";
import { consultar, requerirOperador } from "@/lib/auth/contexto";
import { puede, puedeVerInsumos } from "@/lib/auth/permisos";
import { cantidadLegible, costoPorUnidadGrande, exacto } from "@/lib/formato";
import { ConExacto } from "@/components/numero";
import { BotonEnlace, Encabezado, Vacio, cx } from "@/components/ui";
import { Pestanas } from "@/components/pestanas";
import { PESTANAS_DESPENSA, PROPOSITO_DESPENSA } from "@/lib/despensa";

export const metadata = { title: "Despensa · Sub-recetas" };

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
        titulo="Despensa"
        proposito={PROPOSITO_DESPENSA.proposito}
        clave={PROPOSITO_DESPENSA.clave}
        acciones={
          puedeEditar ? (
            <BotonEnlace href="/subrecetas/nueva">
              <Plus aria-hidden size={18} strokeWidth={2} /> Nueva sub-receta
            </BotonEnlace>
          ) : undefined
        }
      />
      <Pestanas items={PESTANAS_DESPENSA} activa="subrecetas" etiqueta="Secciones de la despensa" />
      {lista.length === 0 ? (
        <Vacio titulo="Todavía no tienes sub-recetas" texto="Crea las salsas, aderezos y masas que preparas antes del servicio. Ej.: el aderezo del broaster." />
      ) : (
        <div role="table" aria-label="Sub-recetas" className="flex flex-col gap-2">
          <div role="row" className={cx("hidden px-5 pb-1 text-[14px] font-semibold tracking-wide text-tinta-3 uppercase", COLUMNAS)}>
            <span role="columnheader">Preparación</span>
            <span role="columnheader">Rinde</span>
            <span role="columnheader" className="text-right">Costo</span>
            <span role="columnheader" className="text-right">Ingredientes</span>
            <span role="columnheader" className="text-right">Se usa en</span>
          </div>
          {lista.map((s) => (
            <Link key={s.id} href={`/subrecetas/${s.id}`} role="row" className={cx("fila presionable flex flex-col gap-1 rounded-[18px] px-4 py-3 sm:px-5", COLUMNAS)}>
              <span role="cell" className="font-semibold [overflow-wrap:anywhere]">{s.nombre}</span>
              <span role="cell" className="num text-[16px] text-tinta-2">
                <span className="md:hidden">Rinde </span>
                {cantidadLegible(s.rendimiento_cantidad, s.rendimiento_unidad)}
              </span>
              <span role="cell" className="num font-semibold md:text-right">
                <ConExacto exacto={exacto(s.costo, s.rendimiento_unidad)}>{costoPorUnidadGrande(s.costo, s.rendimiento_unidad)}</ConExacto>
              </span>
              <span role="cell" className="num text-[16px] text-tinta-2 md:text-right">
                {s.ingredientes} <span className="md:hidden">ingredientes</span>
              </span>
              <span role="cell" className="num text-[16px] text-tinta-2 md:text-right">
                {s.usos === 0 ? "Sin usar" : `${s.usos} ${s.usos === 1 ? "plato" : "platos"}`}
              </span>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

const COLUMNAS = "md:grid md:grid-cols-[minmax(0,2.4fr)_minmax(0,1fr)_minmax(0,1.3fr)_110px_110px] md:items-center md:gap-4";