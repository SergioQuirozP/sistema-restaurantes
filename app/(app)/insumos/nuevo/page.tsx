import { redirect } from "next/navigation";
import { consultar, requerirOperador } from "@/lib/auth/contexto";
import { puede } from "@/lib/auth/permisos";
import { Encabezado, Tarjeta } from "@/components/ui";
import { FormInsumo } from "../form-insumo";
import { opcionesInsumo } from "../datos";

export const metadata = { title: "Nuevo insumo" };

export default async function NuevoInsumo() {
  const ctx = await requerirOperador();
  if (!puede(ctx.operador.rol, "cambiar_carta")) redirect("/insumos");
  const op = await consultar((c, x) => opcionesInsumo(c, x.restaurante.id));
  return (
    <div>
      <Encabezado
        titulo="Nuevo insumo"
        proposito="Registra {clave} y el sistema calcula cuánto te cuesta cada gramo, mililitro o unidad. Ej.: aceite, bidón de 20 l a S/ 160.00."
        clave="lo que compras tal como lo compras"
        volver={{ href: "/insumos", texto: "Volver a insumos" }}
      />
      <Tarjeta>
        <FormInsumo
          id={null}
          inicial={{
            nombre: "",
            categoria: "",
            unidad_compra: "kg",
            cantidad_compra: "1",
            precio_compra: "",
            precio_incluye_igv: true,
            unidad_uso: "g",
            factor_conversion: "1000",
            rendimiento_pct: "100",
            stock_minimo: "0",
            proveedor_id: "",
            perecible: false,
          }}
          {...op}
          puedeEditar
        />
      </Tarjeta>
    </div>
  );
}
