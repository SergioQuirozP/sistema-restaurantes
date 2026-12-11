import { redirect } from "next/navigation";
import { Plus } from "lucide-react";
import { consultar, requerirOperador } from "@/lib/auth/contexto";
import { puede, puedeVerCosteo, puedeVerInsumos } from "@/lib/auth/permisos";
import { PESTANAS_DESPENSA, PROPOSITO_DESPENSA, type AlertaSubida } from "@/lib/despensa";
import { BotonEnlace, Encabezado } from "@/components/ui";
import { Pestanas } from "@/components/pestanas";
import { AlertasSubida } from "@/components/alerta-subida";
import { ListaInsumos, type FilaInsumo } from "./lista";
import { RegistrarCompra } from "./compra";

export const metadata = { title: "Despensa · Insumos" };

export default async function Insumos({ searchParams }: PageProps<"/insumos">) {
  const ctx = await requerirOperador();
  if (!puedeVerInsumos(ctx.operador.rol)) redirect("/inicio");
  const sp = await searchParams;
  const inicial = {
    q: typeof sp.q === "string" ? sp.q.trim().slice(0, 80) : "",
    categoria: typeof sp.categoria === "string" ? sp.categoria : "",
    inactivos: sp.inactivos === "1",
  };
  const puedeEditar = puede(ctx.operador.rol, "cambiar_carta");

  // Una sola ida a la base con todo (también los desactivados): buscar y filtrar pasa en tu pantalla, al instante.
  const [filas, alertas, proveedores] = await consultar((c, x) =>
    Promise.all([
      c.q<FilaInsumo>(
        `select i.id, i.nombre, i.categoria, i.unidad_compra, i.cantidad_compra, i.precio_compra, i.unidad_uso, i.costo_actual,
                i.rendimiento_pct, i.stock_minimo, i.stock_actual, i.proveedor_id, pr.nombre as proveedor, i.activo, i.es_ejemplo
           from insumos i left join proveedores pr on pr.id = i.proveedor_id
          where i.restaurante_id = $1 order by i.categoria, i.nombre`,
        [x.restaurante.id],
      ),
      puedeVerCosteo(x.operador.rol)
        ? c.q<{ a: AlertaSubida[] }>("select public.alertas_subida_insumos($1) as a", [x.restaurante.id]).then((r) => r[0]?.a ?? [])
        : Promise.resolve([] as AlertaSubida[]),
      puedeEditar
        ? c.q<{ id: string; nombre: string }>("select id, nombre from proveedores where restaurante_id = $1 and activo order by nombre", [x.restaurante.id])
        : Promise.resolve([] as { id: string; nombre: string }[]),
    ]),
  );

  return (
    <div>
      <Encabezado
        titulo="Despensa"
        proposito={PROPOSITO_DESPENSA.proposito}
        clave={PROPOSITO_DESPENSA.clave}
        acciones={
          puedeEditar ? (
            <>
              <RegistrarCompra insumos={filas.filter((f) => f.activo)} proveedores={proveedores} />
              <BotonEnlace href="/insumos/nuevo">
                <Plus aria-hidden size={18} strokeWidth={2} /> Agregar insumo
              </BotonEnlace>
            </>
          ) : undefined
        }
      />
      <Pestanas items={PESTANAS_DESPENSA} activa="insumos" etiqueta="Secciones de la despensa" />
      <AlertasSubida alertas={alertas} />
      <ListaInsumos filas={filas} inicial={inicial} puedeEditar={puedeEditar} />
    </div>
  );
}
