import { Plus } from "lucide-react";
import { consultar, requerirOperador } from "@/lib/auth/contexto";
import { puede, puedeVerCosteo } from "@/lib/auth/permisos";
import { costeoCarta, type FilaCosteo } from "@/lib/datos/cache";
import { BotonEnlace, Encabezado } from "@/components/ui";
import { NuevaCategoria } from "./categoria";
import { ListaCarta, type ProductoCarta } from "./lista";

export const metadata = { title: "Carta" };

export default async function Carta({ searchParams }: PageProps<"/carta">) {
  const ctx = await requerirOperador();
  const rol = ctx.operador.rol;
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim().slice(0, 80) : "";
  const verCosto = puedeVerCosteo(rol);
  const editar = puede(rol, "cambiar_carta");
  const agotar = puede(rol, "marcar_agotado");

  // Todo en paralelo: las tres lecturas van juntas a la base y el costeo sale de la caché.
  const [{ categorias, productos, precios }, filasCosteo] = await Promise.all([
    consultar(async (c, x) => {
      // Toda la carta de una vez: la búsqueda filtra en tu pantalla, sin volver al servidor.
      const [categorias, productos, precios] = await Promise.all([
        c.q<{ id: string; nombre: string }>("select id, nombre from categorias_carta where restaurante_id = $1 and activo order by orden, nombre", [x.restaurante.id]),
        c.q<{ id: string; nombre: string; categoria_id: string; tipo: string; agotado: boolean; es_ejemplo: boolean }>(
          "select id, nombre, categoria_id, tipo, agotado, es_ejemplo from productos where restaurante_id = $1 and activo order by orden, nombre",
          [x.restaurante.id],
        ),
        c.q<{ producto_id: string; canal: string; precio: string; orden: number }>(
          `select pp.producto_id, ch.nombre as canal, pp.precio, ch.orden from producto_precios pp join canales ch on ch.id = pp.canal_id
            where pp.restaurante_id = $1 and ch.activo and pp.vigente_desde <= (now() at time zone 'America/Lima')::date
              and (pp.vigente_hasta is null or pp.vigente_hasta >= (now() at time zone 'America/Lima')::date)
            order by ch.orden`,
          [x.restaurante.id],
        ),
      ]);
      return { categorias, productos, precios };
    }),
    verCosto ? costeoCarta(ctx.operador.userId, ctx.restaurante.id) : Promise.resolve([] as FilaCosteo[]),
  ]);
  // Peor food cost de cada producto entre sus canales.
  const costeo = new Map<string, { food_cost_pct: string | null; food_cost_max_pct: string }>();
  for (const f of filasCosteo) {
    const previo = costeo.get(f.producto_id);
    if (!previo || (f.food_cost_pct !== null && (previo.food_cost_pct === null || Number(f.food_cost_pct) > Number(previo.food_cost_pct)))) {
      costeo.set(f.producto_id, { food_cost_pct: f.food_cost_pct, food_cost_max_pct: f.food_cost_max_pct });
    }
  }
  const preciosPorProducto = new Map<string, { canal: string; precio: string }[]>();
  for (const x of precios) preciosPorProducto.set(x.producto_id, [...(preciosPorProducto.get(x.producto_id) ?? []), { canal: x.canal, precio: x.precio }]);
  const lista: ProductoCarta[] = productos.map((p) => ({ ...p, precios: preciosPorProducto.get(p.id) ?? [], fc: costeo.get(p.id) ?? null }));

  return (
    <div>
      <Encabezado
        titulo="Carta"
        proposito={
          editar
            ? "Aquí están {clave}: su receta, sus precios por canal, extras y combos. Ej.: la Hamburguesa clásica a S/ 15.00 en salón y S/ 18.90 en Rappi."
            : "Aquí están {clave} con su precio en cada canal y lo que está agotado hoy. Ej.: la Hamburguesa clásica a S/ 15.00 en salón y S/ 18.90 en Rappi."
        }
        clave="tus platos y bebidas"
        acciones={
          editar ? (
            <BotonEnlace href="/carta/nuevo">
              <Plus aria-hidden size={18} strokeWidth={2} /> Nuevo producto
            </BotonEnlace>
          ) : undefined
        }
      />

      <ListaCarta categorias={categorias} productos={lista} inicial={q} permisos={{ editar, verCosto, agotar }} />

      {editar && (
        <div className="mt-10">
          <NuevaCategoria categorias={categorias} />
        </div>
      )}
    </div>
  );
}
