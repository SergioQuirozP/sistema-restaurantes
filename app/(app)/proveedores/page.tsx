import { redirect } from "next/navigation";
import { consultar, requerirOperador } from "@/lib/auth/contexto";
import { puede, puedeVerInsumos } from "@/lib/auth/permisos";
import { TABLAS } from "@/lib/config/tablas";
import { EditorTabla, type FilaConfig } from "@/components/editor-tabla";
import { Encabezado, Seccion } from "@/components/ui";

export const metadata = { title: "Proveedores" };

export default async function Proveedores() {
  const ctx = await requerirOperador();
  if (!puedeVerInsumos(ctx.operador.rol)) redirect("/inicio");
  const filas = await consultar((c, x) =>
    c.q<FilaConfig>(
      `select p.*, (select count(*) from insumos i where i.proveedor_id = p.id and i.activo)::int as insumos
         from proveedores p where p.restaurante_id = $1 order by p.activo desc, p.nombre`,
      [x.restaurante.id],
    ),
  );
  return (
    <div>
      <Encabezado
        titulo="Proveedores"
        proposito="Aquí anotas {clave} y cómo ubicarlo. Ej.: el pollo a Avícola San Fernando, que reparte martes y viernes."
        clave="a quién le compras cada insumo"
      />
      <Seccion titulo="Tus proveedores" descripcion="Para asignar un proveedor a un insumo, abre el insumo y elígelo en su ficha.">
        <EditorTabla def={TABLAS.proveedores} filas={filas} puedeEditar={puede(ctx.operador.rol, "cambiar_carta")} />
      </Seccion>
    </div>
  );
}
