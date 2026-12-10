import Link from "next/link";
import { Plus } from "lucide-react";
import { consultar, requerirOperador } from "@/lib/auth/contexto";
import { puede, puedeVerCosteo } from "@/lib/auth/permisos";
import { sol } from "@/lib/formato";
import { costeoCarta, type FilaCosteo } from "@/lib/datos/cache";
import { BotonEnlace, Campo, DatoEjemplo, Encabezado, Entrada, Pildora, Semaforo, Vacio, claseBoton, cx } from "@/components/ui";
import { InterruptorAgotado } from "./agotado";
import { NuevaCategoria } from "./categoria";

export const metadata = { title: "Carta" };

const TIPO: Record<string, string> = { plato: "Plato", bebida: "Bebida", combo: "Combo", menu: "Menú" };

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
      const p: unknown[] = [x.restaurante.id];
      let filtro = "";
      if (q) {
        p.push(`%${q}%`);
        filtro = ` and (nombre ilike $2 or nombre_normalizado like normalizar($2))`;
      }
      const [categorias, productos, precios] = await Promise.all([
        c.q<{ id: string; nombre: string }>("select id, nombre from categorias_carta where restaurante_id = $1 and activo order by orden, nombre", [x.restaurante.id]),
        c.q<{ id: string; nombre: string; categoria_id: string; tipo: string; agotado: boolean; es_ejemplo: boolean; descripcion: string | null }>(
          `select id, nombre, categoria_id, tipo, agotado, es_ejemplo, descripcion from productos where restaurante_id = $1 and activo${filtro} order by orden, nombre`,
          p,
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
  const preciosPorProducto = new Map<string, typeof precios>();
  for (const x of precios) preciosPorProducto.set(x.producto_id, [...(preciosPorProducto.get(x.producto_id) ?? []), x]);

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

      <form method="get" action="/carta" className="vidrio mb-6 flex flex-col gap-3 rounded-[var(--radius-tarjeta)] p-4 sm:flex-row sm:items-end sm:p-5">
        <Campo etiqueta="Buscar en la carta" htmlFor="c-q" className="flex-1">
          <Entrada id="c-q" type="search" name="q" defaultValue={q} placeholder="Ej.: broaster" />
        </Campo>
        <button type="submit" className={claseBoton("principal")}>
          Buscar
        </button>
      </form>

      {productos.length === 0 && (
        <Vacio
          titulo={q ? "No hay productos con ese nombre" : "Tu carta está vacía"}
          texto={q ? "Prueba con otra palabra." : "Crea tus categorías y productos, o súbelos con la plantilla de Excel."}
          accion={editar && !q ? <BotonEnlace href="/importar" variante="secundario">Importar desde Excel</BotonEnlace> : undefined}
        />
      )}

      <div className="flex flex-col gap-8">
        {categorias.map((cat) => {
          const lista = productos.filter((p) => p.categoria_id === cat.id);
          if (!lista.length) return null;
          return (
            <section key={cat.id} aria-labelledby={`cat-${cat.id}`}>
              <h2 id={`cat-${cat.id}`} className="mb-3 px-1 text-[22px] font-bold tracking-[-0.01em]">
                {cat.nombre} <span className="num text-[16px] font-medium text-tinta-2">({lista.length})</span>
              </h2>
              <ul className="grid gap-2 lg:grid-cols-2">
                {lista.map((p) => {
                  const ps = preciosPorProducto.get(p.id) ?? [];
                  const fc = costeo.get(p.id);
                  const contenido = (
                    <>
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="font-semibold [overflow-wrap:anywhere]">{p.nombre}</p>
                          <p className="mt-0.5 flex flex-wrap items-center gap-2 text-[14px] text-tinta-2">
                            {TIPO[p.tipo]}
                            {p.agotado && <Pildora tono="mal">Agotado</Pildora>}
                            <DatoEjemplo si={p.es_ejemplo} />
                          </p>
                        </div>
                        {fc && <Semaforo valor={fc.food_cost_pct} umbral={fc.food_cost_max_pct} />}
                      </div>
                      <p className="num mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[14px] text-tinta-2">
                        {ps.length === 0 ? (
                          <span className="font-semibold text-atento">Sin precios todavía</span>
                        ) : (
                          ps.map((x) => (
                            <span key={x.canal}>
                              {x.canal} <strong className="text-tinta">{sol(x.precio)}</strong>
                            </span>
                          ))
                        )}
                      </p>
                    </>
                  );
                  return (
                    <li key={p.id} className="vidrio flex flex-col gap-3 rounded-[22px] px-4 py-3 sm:px-5">
                      {editar || verCosto ? (
                        <Link href={`/carta/${p.id}`} className={cx("block rounded-[14px] hover:text-luvio")}>
                          {contenido}
                        </Link>
                      ) : (
                        <div>{contenido}</div>
                      )}
                      {agotar && <InterruptorAgotado productoId={p.id} agotado={p.agotado} nombre={p.nombre} />}
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}
      </div>

      {editar && (
        <div className="mt-10">
          <NuevaCategoria categorias={categorias} />
        </div>
      )}
    </div>
  );
}
