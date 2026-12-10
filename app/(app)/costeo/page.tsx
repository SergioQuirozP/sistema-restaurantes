import { redirect } from "next/navigation";
import { requerirOperador } from "@/lib/auth/contexto";
import { costeoCarta } from "@/lib/datos/cache";
import { puedeVerCosteo } from "@/lib/auth/permisos";
import { BotonEnlace, Encabezado } from "@/components/ui";
import { ORDENES, TablaCosteo, type FilaCosteoVista, type Orden } from "./tabla";

export const metadata = { title: "Costeo" };

export default async function Costeo({ searchParams }: PageProps<"/costeo">) {
  const ctx = await requerirOperador();
  if (!puedeVerCosteo(ctx.operador.rol)) redirect("/inicio");
  const sp = await searchParams;
  const inicial = {
    categoria: typeof sp.categoria === "string" ? sp.categoria : "",
    canal: typeof sp.canal === "string" ? sp.canal : "",
    rojo: sp.rojo === "1",
    orden: (typeof sp.orden === "string" && ORDENES.includes(sp.orden) ? sp.orden : "producto") as Orden,
    dir: (sp.dir === "desc" ? "desc" : "asc") as "asc" | "desc",
  };

  // El costeo lo calcula la base (función costeo) y se guarda en caché hasta que cambie un precio o una receta.
  const todas = await costeoCarta(ctx.operador.userId, ctx.restaurante.id);
  // Solo lo que la pantalla usa (menos datos viajando al navegador).
  const filas: FilaCosteoVista[] = todas.map((f) => ({
    producto_id: f.producto_id,
    producto: f.producto,
    categoria_id: f.categoria_id,
    categoria: f.categoria,
    canal_id: f.canal_id,
    canal: f.canal,
    precio: f.precio,
    costo: f.costo,
    margen: f.margen,
    margen_pct: f.margen_pct,
    food_cost_pct: f.food_cost_pct,
    food_cost_max_pct: f.food_cost_max_pct,
    sobre_umbral: f.sobre_umbral,
    es_ejemplo: f.es_ejemplo,
  }));

  return (
    <div>
      <Encabezado
        titulo="Costeo"
        proposito="Aquí ves {clave} en cada canal, ya sin impuestos ni comisiones. Ej.: una hamburguesa a S/ 18.90 en Rappi puede dejarte menos que a S/ 15.00 en salón."
        clave="cuánto ganas por plato"
        acciones={<BotonEnlace href="/importar" variante="secundario">Exportar carta y costeo</BotonEnlace>}
      />
      <TablaCosteo todas={filas} inicial={inicial} />
      <p className="mt-4 px-1 text-[15px] text-tinta-2">
        Margen = precio sin IGV ni IPM − costo de la receta − comisión del canal − comisión del medio de pago. Food cost = costo ÷ precio sin impuestos. Verde: dentro de tu límite;
        ámbar: a 5 puntos o menos; rojo: lo pasa.
      </p>
    </div>
  );
}
