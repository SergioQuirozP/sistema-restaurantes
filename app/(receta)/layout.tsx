import { requerirOperador } from "@/lib/auth/contexto";

/** Fichas de receta en hoja A4 para pegar en la cocina: sin menú, letra grande y clara. */
export default async function LayoutReceta({ children }: { children: React.ReactNode }) {
  await requerirOperador();
  return <div className="hoja-receta">{children}</div>;
}