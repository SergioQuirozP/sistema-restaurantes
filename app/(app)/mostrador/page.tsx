import { redirect } from "next/navigation";
import { requerirOperador } from "@/lib/auth/contexto";
import { pestanasMostrador } from "@/lib/mostrador/pestanas";
import { inicioPara } from "@/lib/navegacion";

export default async function Mostrador() {
  const { operador } = await requerirOperador();
  const primera = pestanasMostrador(operador.rol)[0];
  redirect(primera ? (operador.rol === "mozo" ? "/mostrador/pedido?canal=mesas" : primera.href) : inicioPara(operador.rol));
}