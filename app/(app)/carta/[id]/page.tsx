import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { consultar, requerirOperador } from "@/lib/auth/contexto";
import { puede, puedeVerCosteo } from "@/lib/auth/permisos";
import { componentesReceta } from "@/lib/calculos/componentes";
import { costoProducto } from "@/lib/calculos/costeo";
import type { ProductoForm } from "@/app/acciones/carta";
import { DatoEjemplo, Encabezado } from "@/components/ui";
import { BotonActivo } from "@/components/boton-activo";
import { FormProducto, type CanalPrecio } from "./form-producto";

const UUID = /^[0-9a-f-]{36}$/i;

export default async function EditarProducto({ params }: PageProps<"/carta/[id]">) {
  const ctx = await requerirOperador();
  const rol = ctx.operador.rol;
  const puedeEditar = puede(rol, "cambiar_carta");
  if (!puedeEditar && !puedeVerCosteo(rol)) redirect("/carta");
  const { id } = await params;
  const nuevo = id === "nuevo";
  if (!nuevo && !UUID.test(id)) notFound();
  if (nuevo && !puedeEditar) redirect("/carta");

  const r = await consultar(async (c, x) => {
    const rid = x.restaurante.id;
    const { componentes, unidades, datos } = await componentesReceta(c, rid);
    const [categorias, gruposCrudos, productos, canalesCrudos, [umb], [tasa]] = await Promise.all([
      c.q<{ id: string; nombre: string }>("select id, nombre from categorias_carta where restaurante_id = $1 and activo order by orden, nombre", [rid]),
      c.q<{ id: string; nombre: string; minimo: number; maximo: number; opciones: string | null }>(
        `select g.id, g.nombre, g.minimo, g.maximo,
                (select string_agg(m.nombre || case when m.precio_extra > 0 then ' (+S/ ' || to_char(m.precio_extra, 'FM9990.00') || ')' else '' end, ', ' order by m.nombre)
                   from modificadores m where m.grupo_id = g.id and m.activo) as opciones
           from grupos_modificadores g where g.restaurante_id = $1 and g.activo order by g.nombre`,
        [rid],
      ),
      c.q<{ id: string; nombre: string; tipo: string }>("select id, nombre, tipo from productos where restaurante_id = $1 and activo order by nombre", [rid]),
      c.q<{ id: string; nombre: string; comision_pct: string }>("select id, nombre, comision_pct from canales where restaurante_id = $1 and activo order by orden, nombre", [rid]),
      c.q<{ food_cost_max_pct: string }>("select food_cost_max_pct from umbrales where restaurante_id = $1", [rid]),
      c.q<{ t: string }>("select tasa_total_vigente($1, (now() at time zone 'America/Lima')::date) as t", [rid]),
    ]);
    const costosProducto: Record<string, number> = {};
    for (const p of productos) {
      if (p.tipo === "combo") continue;
      try {
        costosProducto[p.id] = Number(costoProducto(datos, p.id).toString());
      } catch {
        costosProducto[p.id] = 0;
      }
    }
    if (nuevo) return { componentes, unidades, categorias, gruposCrudos, productos, canalesCrudos, umb, tasa, costosProducto, p: null, items: [], combo: [], grupos: [], precios: [] };

    const [p] = await c.q<{ nombre: string; categoria_id: string; tipo: ProductoForm["tipo"]; descripcion: string | null; activo: boolean; es_ejemplo: boolean }>(
      "select nombre, categoria_id, tipo, descripcion, activo, es_ejemplo from productos where id = $1 and restaurante_id = $2",
      [id, rid],
    );
    if (!p) return null;
    const [items, combo, grupos, precios] = await Promise.all([
      c.q<{ insumo_id: string | null; subreceta_id: string | null; cantidad: string; unidad: string }>(
        "select insumo_id, subreceta_id, cantidad, unidad from producto_items where producto_id = $1 and activo order by orden, creado_en",
        [id],
      ),
      c.q<{ producto_id: string; cantidad: string }>("select producto_id, cantidad from combo_componentes where combo_id = $1 and activo order by creado_en", [id]),
      c.q<{ grupo_id: string }>("select grupo_id from producto_modificadores where producto_id = $1 and activo", [id]),
      c.q<{ canal_id: string; precio: string }>(
        "select id as canal_id, precio_vigente($1, id, (now() at time zone 'America/Lima')::date) as precio from canales where restaurante_id = $2",
        [id, rid],
      ),
    ]);
    return { componentes, unidades, categorias, gruposCrudos, productos, canalesCrudos, umb, tasa, costosProducto, p, items, combo, grupos, precios };
  });
  if (!r) notFound();

  const inicial: ProductoForm = {
    nombre: r.p?.nombre ?? "",
    categoria_id: r.p?.categoria_id ?? r.categorias[0]?.id ?? "",
    tipo: r.p?.tipo ?? "plato",
    descripcion: r.p?.descripcion ?? "",
    items: r.items.map((it) => ({
      tipo: it.insumo_id ? "insumo" : "subreceta",
      id: (it.insumo_id ?? it.subreceta_id)!,
      cantidad: String(Number(it.cantidad)),
      unidad: it.unidad,
    })),
    combo: r.combo.map((cc) => ({ producto_id: cc.producto_id, cantidad: String(Number(cc.cantidad)) })),
    grupos: r.grupos.map((g) => g.grupo_id),
  };
  const canales: CanalPrecio[] = r.canalesCrudos.map((ch) => {
    const pr = r.precios.find((x) => x.canal_id === ch.id)?.precio;
    return { canal_id: ch.id, canal: ch.nombre, precio: pr === null || pr === undefined ? "" : Number(pr).toFixed(2), tasa: Number(r.tasa?.t ?? 0), comision: Number(ch.comision_pct) };
  });
  const grupos = r.gruposCrudos.map((g) => ({
    id: g.id,
    nombre: g.nombre,
    detalle: `${g.minimo > 0 ? `Elige ${g.minimo === g.maximo ? g.minimo : `de ${g.minimo} a ${g.maximo}`}` : `Opcional, hasta ${g.maximo}`}${g.opciones ? `: ${g.opciones}` : ""}`,
  }));

  return (
    <div>
      <Encabezado
        titulo={nuevo ? "Nuevo producto" : r.p!.nombre}
        proposito="Aquí armas {clave}: qué lleva, cuánto cuesta y a cuánto lo vendes en cada canal. Ej.: si el pollo sube, ves al toque cuánto menos ganas."
        clave="el plato completo"
        volver={{ href: "/carta", texto: "Volver a la carta" }}
        acciones={
          !nuevo ? (
            <div className="flex flex-wrap items-center gap-3">
              {puedeVerCosteo(rol) && (
                <Link href={`/costeo/${id}`} className="presionable inline-flex min-h-12 items-center rounded-full bg-white/80 px-5 font-semibold hover:bg-white">
                  Ver desglose de costo
                </Link>
              )}
              {puedeEditar && <BotonActivo tabla="productos" id={id} activo={r.p!.activo} />}
            </div>
          ) : undefined
        }
      />
      {!nuevo && (
        <div className="mb-5">
          <DatoEjemplo si={r.p!.es_ejemplo} />
        </div>
      )}
      <FormProducto
        id={nuevo ? null : id}
        inicial={inicial}
        categorias={r.categorias}
        grupos={grupos}
        productos={r.productos.filter((p) => p.tipo !== "combo")}
        costosProducto={r.costosProducto}
        componentes={r.componentes}
        unidades={r.unidades}
        canales={canales}
        umbral={Number(r.umb?.food_cost_max_pct ?? 35)}
        puedeEditar={puedeEditar}
      />
    </div>
  );
}
