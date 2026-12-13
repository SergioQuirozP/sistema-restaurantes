import { notFound, redirect } from "next/navigation";
import { Pencil, Printer } from "lucide-react";
import { consultar, requerirOperador } from "@/lib/auth/contexto";
import { puede, puedeVerCosteo } from "@/lib/auth/permisos";
import { costeoReal } from "@/lib/datos/cache";
import { agruparCanales } from "@/lib/carta/canales";
import { BotonEnlace, Encabezado, Pildora, claseBoton } from "@/components/ui";
import { InterruptorAgotado } from "../agotado";
import { FichaCostos, type DatosFicha } from "./ficha";

const UUID = /^[0-9a-f-]{36}$/i;
const TIPO: Record<string, string> = { plato: "Plato", bebida: "Bebida", combo: "Combo", menu: "Menú" };

export default async function FichaPlato({ params, searchParams }: PageProps<"/carta/[id]">) {
  const { id } = await params;
  if (id === "nuevo") redirect("/carta/nuevo/editar");
  if (!UUID.test(id)) notFound();
  const ctx = await requerirOperador();
  const rol = ctx.operador.rol;
  const editar = puede(rol, "cambiar_carta");
  if (!puedeVerCosteo(rol)) redirect(editar ? `/carta/${id}/editar` : "/carta");
  const sp = await searchParams;

  const [datos, todas] = await Promise.all([
    consultar(async (c, x) => {
      const rid = x.restaurante.id;
      const [p] = await c.q<{ id: string; nombre: string; tipo: string; agotado: boolean; categoria: string }>(
        "select p.id, p.nombre, p.tipo, p.agotado, c.nombre as categoria from productos p join categorias_carta c on c.id = p.categoria_id where p.id = $1 and p.restaurante_id = $2 and p.activo",
        [id, rid],
      );
      if (!p) return null;
      const [ingredientes, combo, empaques, opciones, canales, [umb]] = await Promise.all([
        c.q<DatosFicha["ingredientes"][number]>(
          `select pi.id, (pi.insumo_id is null) as es_subreceta, coalesce(i.nombre, s.nombre) as nombre, pi.cantidad::text, pi.unidad,
                  i.rendimiento_pct::text as rendimiento_pct, coalesce(i.unidad_uso, s.rendimiento_unidad) as unidad_base,
                  (case when i.id is not null then i.costo_actual else coalesce(public.costo_subreceta(s.id), 0) end)::text as costo_base,
                  public.costo_componente(pi.insumo_id, pi.subreceta_id, pi.cantidad, pi.unidad)::text as subtotal
             from producto_items pi left join insumos i on i.id = pi.insumo_id left join subrecetas s on s.id = pi.subreceta_id
            where pi.producto_id = $1 and pi.activo order by pi.orden, pi.creado_en`,
          [id],
        ),
        c.q<DatosFicha["combo"][number]>(
          `select cc.id, pr.nombre, cc.cantidad::text, round(cc.cantidad * public.costo_producto(pr.id), 6)::text as subtotal
             from combo_componentes cc join productos pr on pr.id = cc.producto_id where cc.combo_id = $1 and cc.activo order by cc.orden, cc.creado_en`,
          [id],
        ),
        c.q<DatosFicha["empaques"][number]>(
          `select pe.canal_id, pe.insumo_id, i.nombre, pe.cantidad::text, i.unidad_uso as unidad,
                  public.costo_componente(pe.insumo_id, null, pe.cantidad, i.unidad_uso)::text as subtotal
             from producto_empaques pe join insumos i on i.id = pe.insumo_id
            where pe.producto_id = $1 and pe.activo order by i.nombre`,
          [id],
        ),
        c.q<DatosFicha["opcionesEmpaque"][number]>(
          `select id, nombre, unidad_uso as unidad, costo_actual::text as costo
             from insumos where restaurante_id = $1 and activo and (public.normalizar(categoria) like 'empaque%' or public.normalizar(categoria) like 'descartable%')
            order by nombre`,
          [rid],
        ),
        c.q<DatosFicha["canales"][number]>(
          `select ch.id, ch.codigo, ch.comision_pct::text, ch.comision_fija::text, coalesce(mp.comision_pct, 0)::text as medio_pct, coalesce(mp.nombre, '') as medio
             from canales ch left join medios_pago mp on mp.id = ch.medio_pago_referencia_id where ch.restaurante_id = $1 and ch.activo order by ch.orden`,
          [rid],
        ),
        c.q<{ min: string; ok: string }>("select margen_neto_min_pct as min, margen_neto_ok_pct as ok from umbrales where restaurante_id = $1", [rid]),
      ]);
      return { p, ingredientes, combo, empaques, opciones, canales, umbral: { min: Number(umb?.min ?? 25), ok: Number(umb?.ok ?? 40) } };
    }),
    costeoReal(ctx.operador.userId, ctx.restaurante.id),
  ]);
  if (!datos) notFound();

  const filas = todas.filter((f) => f.producto_id === id);
  const grupos = agruparCanales(filas);
  const pedido = typeof sp.canal === "string" ? sp.canal : "";
  const inicial = grupos.find((g) => g.canales.some((c) => c.canal_codigo === pedido))?.clave ?? grupos[0]?.clave ?? "";

  return (
    <div>
      <Encabezado
        titulo={datos.p.nombre}
        proposito="Aquí ves {clave}: lo que pagas en insumos, empaques, impuestos y comisiones en cada canal. Prueba otro precio abajo sin cambiar el real."
        clave="a dónde se va cada sol que cobras"
        volver={{ href: "/carta", texto: "Volver a la carta" }}
        acciones={
          <>
            {puede(rol, "marcar_agotado") && <InterruptorAgotado productoId={id} agotado={datos.p.agotado} nombre={datos.p.nombre} />}
            <a href={`/receta/plato/${id}`} target="_blank" rel="noopener" className={claseBoton("secundario")}>
              <Printer aria-hidden size={17} strokeWidth={1.75} /> Ficha para cocina
            </a>
            {editar && (
              <BotonEnlace href={`/carta/${id}/editar`} variante="secundario">
                <Pencil aria-hidden size={17} strokeWidth={1.75} /> Editar receta y precios
              </BotonEnlace>
            )}
          </>
        }
      />
      <div className="mb-6 flex flex-wrap gap-2">
        <Pildora>{datos.p.categoria}</Pildora>
        <Pildora tono="gris">{TIPO[datos.p.tipo] ?? datos.p.tipo}</Pildora>
      </div>
      <FichaCostos
        productoId={id}
        editar={editar}
        inicial={inicial}
        grupos={grupos.map((g) => ({ clave: g.clave, nombre: g.nombre, canalIds: g.canales.map((c) => c.canal_id), codigos: g.canales.map((c) => c.canal_codigo), fila: g.fila }))}
        datos={{ ingredientes: datos.ingredientes, combo: datos.combo, empaques: datos.empaques, opcionesEmpaque: datos.opciones, canales: datos.canales, umbral: datos.umbral }}
      />
    </div>
  );
}
