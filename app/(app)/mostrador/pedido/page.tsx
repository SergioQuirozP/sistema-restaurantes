import { redirect } from "next/navigation";
import { requerirOperador } from "@/lib/auth/contexto";
import { pestanasMostrador } from "@/lib/mostrador/pestanas";
import { inicioPara } from "@/lib/navegacion";
import { Encabezado, Vacio } from "@/components/ui";
import { Pestanas } from "@/components/pestanas";

export const metadata = { title: "Mostrador" };

export default async function Pagina() {
  const { operador } = await requerirOperador();
  const pestanas = pestanasMostrador(operador.rol);
  if (!pestanas.some((p) => p.id === "pedido")) redirect(inicioPara(operador.rol));
  return (
    <div>
      <Encabezado titulo="Mostrador" proposito="Aquí se atiende: {clave}." clave="pedidos, cocina y caja" />
      <Pestanas items={pestanas} activa="pedido" etiqueta="Secciones del mostrador" />
      <Vacio titulo="Próximamente: pedidos, cocina y caja" texto="Esta sección se activa en el siguiente paso." />
    </div>
  );
}