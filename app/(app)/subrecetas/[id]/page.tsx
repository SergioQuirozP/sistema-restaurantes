import { notFound, redirect } from "next/navigation";
import { consultar, requerirOperador } from "@/lib/auth/contexto";
import { puede, puedeVerInsumos } from "@/lib/auth/permisos";
import { componentesReceta } from "@/lib/calculos/componentes";
import { DatoEjemplo, Encabezado, Tarjeta, claseBoton } from "@/components/ui";
import { Printer } from "lucide-react";
import { BotonActivo } from "@/components/boton-activo";
import { FormSubreceta } from "../form-subreceta";

const UUID = /^[0-9a-f-]{36}$/i;

export default async function EditarSubreceta({ params }: PageProps<"/subrecetas/[id]">) {
  const ctx = await requerirOperador();
  if (!puedeVerInsumos(ctx.operador.rol)) redirect("/inicio");
  const { id } = await params;
  const nueva = id === "nueva";
  if (!nueva && !UUID.test(id)) notFound();
  const puedeEditar = puede(ctx.operador.rol, "cambiar_carta");
  if (nueva && !puedeEditar) redirect("/subrecetas");

  const r = await consultar(async (c, x) => {
    const { componentes, unidades } = await componentesReceta(c, x.restaurante.id);
    if (nueva) return { componentes, unidades, s: null, items: [] };
    const [s] = await c.q<{ nombre: string; rendimiento_cantidad: string; rendimiento_unidad: string; activo: boolean; es_ejemplo: boolean }>(
      "select nombre, rendimiento_cantidad, rendimiento_unidad, activo, es_ejemplo from subrecetas where id = $1 and restaurante_id = $2",
      [id, x.restaurante.id],
    );
    if (!s) return null;
    const items = await c.q<{ insumo_id: string | null; subreceta_hija_id: string | null; cantidad: string; unidad: string }>(
      "select insumo_id, subreceta_hija_id, cantidad, unidad from subreceta_items where subreceta_id = $1 and activo order by orden, creado_en",
      [id],
    );
    return { componentes, unidades, s, items };
  });
  if (!r) notFound();

  const inicial = {
    nombre: r.s?.nombre ?? "",
    rendimiento_cantidad: r.s ? String(Number(r.s.rendimiento_cantidad)) : "1000",
    rendimiento_unidad: r.s?.rendimiento_unidad ?? "g",
    items: r.items.map((it) => ({
      tipo: (it.insumo_id ? "insumo" : "subreceta") as "insumo" | "subreceta",
      id: (it.insumo_id ?? it.subreceta_hija_id)!,
      cantidad: String(Number(it.cantidad)),
      unidad: it.unidad,
    })),
  };

  return (
    <div>
      <Encabezado
        titulo={nueva ? "Nueva sub-receta" : r.s!.nombre}
        proposito="Aquí defines {clave} y cuánto rinde. Ej.: 1 kg de salsa sale de 800 g de mayonesa, 150 g de ají y 50 g de limón."
        clave="qué lleva la preparación"
        volver={{ href: "/subrecetas", texto: "Volver a sub-recetas" }}
        acciones={
          !nueva ? (
            <>
              <a href={`/receta/subreceta/${id}`} target="_blank" rel="noopener" className={claseBoton("secundario")}>
                <Printer aria-hidden size={17} strokeWidth={1.75} /> Ficha para cocina
              </a>
              {puedeEditar && <BotonActivo tabla="subrecetas" id={id} activo={r.s!.activo} />}
            </>
          ) : undefined
        }
      />
      {!nueva && <div className="mb-5"><DatoEjemplo si={r.s!.es_ejemplo} /></div>}
      <Tarjeta>
        <FormSubreceta id={nueva ? null : id} inicial={inicial} componentes={r.componentes} unidades={r.unidades} puedeEditar={puedeEditar} />
      </Tarjeta>
    </div>
  );
}
