import { redirect } from "next/navigation";
import { Plus } from "lucide-react";
import { consultar, requerirOperador } from "@/lib/auth/contexto";
import { puede, puedeVerInsumos } from "@/lib/auth/permisos";
import { BotonEnlace, Encabezado } from "@/components/ui";
import { ListaInsumos, type FilaInsumo } from "./lista";

export const metadata = { title: "Insumos" };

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

  // Una sola consulta con todo (también los desactivados): buscar y filtrar pasa en tu pantalla, al instante.
  const filas = await consultar((c, x) =>
    c.q<FilaInsumo>(
      `select i.id, i.nombre, i.categoria, i.unidad_compra, i.cantidad_compra, i.precio_compra, i.unidad_uso, i.costo_actual,
              i.rendimiento_pct, i.stock_minimo, pr.nombre as proveedor, i.activo, i.es_ejemplo
         from insumos i left join proveedores pr on pr.id = i.proveedor_id
        where i.restaurante_id = $1 order by i.categoria, i.nombre`,
      [x.restaurante.id],
    ),
  );

  return (
    <div>
      <Encabezado
        titulo="Insumos"
        proposito="Aquí registras {clave}: precio, rendimiento y cuánto cuesta cada gramo que usas. Ej.: un saco de papa de 25 kg a S/ 45.00 con 80 % de rendimiento."
        clave="todo lo que compras"
        acciones={
          puedeEditar ? (
            <BotonEnlace href="/insumos/nuevo">
              <Plus aria-hidden size={18} strokeWidth={2} /> Agregar insumo
            </BotonEnlace>
          ) : undefined
        }
      />
      <ListaInsumos filas={filas} inicial={inicial} puedeEditar={puedeEditar} />
    </div>
  );
}
