import { redirect } from "next/navigation";

/** La ficha de costos de un plato ahora está en Carta y Costos. */
export default async function DetalleCosteo({ params }: PageProps<"/costeo/[producto]">) {
  const { producto } = await params;
  redirect(/^[0-9a-f-]{36}$/i.test(producto) ? `/carta/${producto}` : "/carta");
}