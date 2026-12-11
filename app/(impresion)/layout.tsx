import { requerirOperador } from "@/lib/auth/contexto";
import { ImprimirAlAbrir } from "./imprimir-al-abrir";

/** Hojas para ticketera térmica de 80 mm: sin menú, letra monoespaciada, se imprimen solas. */
export default async function LayoutImpresion({ children }: LayoutProps<"/">) {
  await requerirOperador();
  return (
    <div className="impresion-80">
      {children}
      <ImprimirAlAbrir />
    </div>
  );
}