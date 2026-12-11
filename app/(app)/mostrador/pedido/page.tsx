import { redirect } from "next/navigation";
import { requerirOperador } from "@/lib/auth/contexto";
import { pestanasMostrador } from "@/lib/mostrador/pestanas";
import { datosPos } from "@/lib/mostrador/datos";
import { GRUPOS_CANAL, type GrupoCanal } from "@/lib/mostrador/tipos";
import { inicioPara } from "@/lib/navegacion";
import { Encabezado } from "@/components/ui";
import { Pestanas } from "@/components/pestanas";
import { Pos } from "./pos";

export const metadata = { title: "Mostrador · Tomar pedido" };

export default async function Pagina({ searchParams }: PageProps<"/mostrador/pedido">) {
  const { operador } = await requerirOperador();
  const pestanas = pestanasMostrador(operador.rol);
  if (!pestanas.some((p) => p.id === "pedido")) redirect(inicioPara(operador.rol));
  const sp = await searchParams;
  const pedir = typeof sp.canal === "string" ? sp.canal : "";
  const pedidoId = typeof sp.pedido === "string" ? sp.pedido : null;
  const mesaId = typeof sp.mesa === "string" && /^[0-9a-f-]{36}$/i.test(sp.mesa) ? sp.mesa : null;
  // ?canal= acepta el grupo (mostrador, mesas, delivery) o un canal (rappi, para_llevar…)
  const grupo: GrupoCanal =
    (GRUPOS_CANAL.find((g) => g.id === pedir)?.id ?? GRUPOS_CANAL.find((g) => g.codigos.includes(pedir))?.id) ?? (operador.rol === "mozo" ? "mesas" : "mostrador");
  const canal = GRUPOS_CANAL.some((g) => g.codigos.includes(pedir)) ? pedir : null;
  const datos = await datosPos(pedidoId);
  return (
    <div>
      <Encabezado
        titulo="Mostrador"
        proposito="Aquí se atiende: {clave}. Ej.: eliges Rappi y los precios cambian solos al precio de Rappi."
        clave="tomas el pedido, lo mandas a cocina y cobras"
      />
      <Pestanas items={pestanas} activa="pedido" etiqueta="Secciones del mostrador" />
      <Pos key={`${grupo}-${canal ?? ""}`} datos={datos} grupoInicial={grupo} canalInicial={canal} mesaInicial={mesaId} />
    </div>
  );
}