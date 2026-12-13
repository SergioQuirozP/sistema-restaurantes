import { redirect } from "next/navigation";
import { consultar, requerirOperador } from "@/lib/auth/contexto";
import { puede, puedeVerInsumos } from "@/lib/auth/permisos";
import { TABLAS } from "@/lib/config/tablas";
import { EditorTabla, type FilaConfig } from "@/components/editor-tabla";
import { Encabezado, Seccion } from "@/components/ui";
import { Pestanas } from "@/components/pestanas";
import { PESTANAS_DESPENSA, PROPOSITO_DESPENSA } from "@/lib/despensa";
import { PedirWhatsApp, type ProveedorWhatsApp } from "./whatsapp";
import { PorPagar, type PagoPendiente } from "./por-pagar";
import { hoyLima } from "@/lib/formato";

export const metadata = { title: "Despensa · Proveedores" };

export default async function Proveedores() {
  const ctx = await requerirOperador();
  if (!puedeVerInsumos(ctx.operador.rol)) redirect("/inicio");
  const [filas, faltantes, [{ pagos }]] = await consultar((c, x) =>
    Promise.all([
      c.q<FilaConfig>(
        `select p.*, (select count(*) from insumos i where i.proveedor_id = p.id and i.activo)::int as insumos
           from proveedores p where p.restaurante_id = $1 order by p.activo desc, p.nombre`,
        [x.restaurante.id],
      ),
      // Lo que está por debajo del mínimo: se pide para llegar al doble del mínimo, en la unidad de compra.
      c.q<{ proveedor_id: string; nombre: string; cantidad: string; unidad: string }>(
        `select i.proveedor_id, i.nombre, ceil((i.stock_minimo * 2 - i.stock_actual) / i.factor_conversion) as cantidad, i.unidad_compra as unidad
           from insumos i
          where i.restaurante_id = $1 and i.activo and i.proveedor_id is not null and i.stock_minimo > 0 and i.stock_actual < i.stock_minimo
          order by i.nombre`,
        [x.restaurante.id],
      ),
      c.q<{ pagos: PagoPendiente[] | null }>("select pagos_pendientes($1) as pagos", [x.restaurante.id]),
    ]),
  );
  const paraWhatsApp: ProveedorWhatsApp[] = filas
    .filter((f) => f.activo)
    .map((f) => ({
      id: String(f.id),
      nombre: String(f.nombre),
      telefono: (f.telefono as string | null) ?? null,
      faltan: faltantes.filter((x) => x.proveedor_id === f.id).map((x) => ({ nombre: x.nombre, cantidad: Number(x.cantidad), unidad: x.unidad })),
    }));
  return (
    <div>
      <Encabezado titulo="Despensa" proposito={PROPOSITO_DESPENSA.proposito} clave={PROPOSITO_DESPENSA.clave} />
      <Pestanas items={PESTANAS_DESPENSA} activa="proveedores" etiqueta="Secciones de la despensa" />
      {(pagos ?? []).length > 0 && (
        <Seccion titulo="Por pagar" descripcion="Compras al crédito. Cada pago también aparece como recordatorio en el Calendario.">
          <PorPagar pagos={pagos ?? []} hoy={hoyLima()} puedePagar={ctx.operador.rol === "admin" || ctx.operador.rol === "soporte"} />
        </Seccion>
      )}
      {paraWhatsApp.some((p) => p.telefono) && (
        <Seccion titulo="Pedir por WhatsApp" descripcion="Abre WhatsApp con el pedido ya escrito. Lo que está por debajo del stock mínimo va solo en el mensaje.">
          <PedirWhatsApp proveedores={paraWhatsApp} local={ctx.restaurante.nombre} />
        </Seccion>
      )}
      <Seccion titulo="Tus proveedores" descripcion="Para asignar un proveedor a un insumo, abre el insumo y elígelo en su ficha.">
        <EditorTabla def={TABLAS.proveedores} filas={filas} puedeEditar={puede(ctx.operador.rol, "cambiar_carta")} />
      </Seccion>
    </div>
  );
}
