import { notFound, redirect } from "next/navigation";
import { consultar, requerirOperador } from "@/lib/auth/contexto";
import { puede, puedeVerCosteo } from "@/lib/auth/permisos";
import { cargarDatosCosteo } from "@/lib/calculos/cargar";
import { costoProducto, desgloseProducto } from "@/lib/calculos/costeo";
import { cantidadLegible, exacto, pct, sol } from "@/lib/formato";
import { ConExacto } from "@/components/numero";
import { BotonEnlace, DatoEjemplo, Encabezado, Pildora, Seccion, Semaforo } from "@/components/ui";

const UUID = /^[0-9a-f-]{36}$/i;

export default async function DetalleCosteo({ params }: PageProps<"/costeo/[producto]">) {
  const ctx = await requerirOperador();
  if (!puedeVerCosteo(ctx.operador.rol)) redirect("/inicio");
  const { producto } = await params;
  if (!UUID.test(producto)) notFound();

  const datos = await consultar(async (c, x) => {
    const [p] = await c.q<{ id: string; nombre: string; tipo: string; categoria: string; es_ejemplo: boolean }>(
      "select p.id, p.nombre, p.tipo, c.nombre as categoria, p.es_ejemplo from productos p join categorias_carta c on c.id = p.categoria_id where p.id = $1 and p.restaurante_id = $2",
      [producto, x.restaurante.id],
    );
    if (!p) return null;
    const [calc, items, combo, canales] = await Promise.all([
      cargarDatosCosteo(c, x.restaurante.id),
      c.q<{ insumo_id: string | null; subreceta_id: string | null; cantidad: string; unidad: string; nombre: string }>(
      `select pi.insumo_id, pi.subreceta_id, pi.cantidad, pi.unidad, coalesce(i.nombre, s.nombre) as nombre
         from producto_items pi left join insumos i on i.id = pi.insumo_id left join subrecetas s on s.id = pi.subreceta_id
        where pi.producto_id = $1 and pi.activo`,
      [producto],
      ),
      c.q<{ producto_id: string; nombre: string; cantidad: string }>(
      "select cc.producto_id, pr.nombre, cc.cantidad from combo_componentes cc join productos pr on pr.id = cc.producto_id where cc.combo_id = $1 and cc.activo",
      [producto],
      ),
      c.q<{
      canal: string;
      precio: string | null;
      precio_neto: string | null;
      comision_canal: string;
      comision_medio: string;
      margen: string | null;
      margen_pct: string | null;
      food_cost_pct: string | null;
      food_cost_max_pct: string;
      tasa_total_pct: string;
      }>("select * from public.costeo($1) where producto_id = $2", [x.restaurante.id, producto]),
    ]);
    return { p, calc, items, combo, canales };
  });
  if (!datos) notFound();

  const { p, calc, items, combo, canales } = datos;
  const total = costoProducto(calc, p.id);
  const desglose = desgloseProducto(calc, p.id).map((d) => {
    const it = d.producto_id ? combo.find((c) => c.producto_id === d.producto_id) : items.find((i) => i.insumo_id === d.insumo_id && i.subreceta_id === d.subreceta_id);
    return {
      ...d,
      nombre: it?.nombre ?? "—",
      detalle: d.producto_id ? cantidadLegible((it as { cantidad: string })?.cantidad ?? "1", "und") : it && "unidad" in it ? cantidadLegible(it.cantidad, it.unidad) : "",
      tipo: d.producto_id ? "Producto del combo" : d.subreceta_id ? "Sub-receta" : "Insumo",
      peso: total.gt(0) ? Number(d.costo.div(total).times(100)) : 0,
    };
  });
  const pesado = desglose[0];

  return (
    <div>
      <Encabezado
        titulo={p.nombre}
        proposito="Aquí ves {clave} y cuánto te deja en cada canal. Ej.: si la carne pesa más de la mitad, ahí está tu margen."
        clave="qué ingrediente pesa más en el costo"
        volver={{ href: "/costeo", texto: "Volver al costeo" }}
        acciones={puede(ctx.operador.rol, "cambiar_carta") ? <BotonEnlace href={`/carta/${p.id}`} variante="secundario">Editar receta y precios</BotonEnlace> : undefined}
      />
      <div className="mb-6 flex flex-wrap gap-2">
        <Pildora>{p.categoria}</Pildora>
        <DatoEjemplo si={p.es_ejemplo} />
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.1fr_1fr]">
        <Seccion titulo={`Costo de la receta: ${sol(total.toString())}`} descripcion={pesado ? `Lo que más pesa es ${pesado.nombre}: ${pct(pesado.peso)} del costo.` : "Este producto todavía no tiene receta."}>
          {desglose.length === 0 ? (
            <p className="text-tinta-2">Agrega ingredientes en la Carta para calcular su costo.</p>
          ) : (
            <ol className="flex flex-col gap-3">
              {desglose.map((d, i) => (
                <li key={i} className="rounded-[20px] bg-white/75 px-4 py-3">
                  <div className="flex items-baseline justify-between gap-4">
                    <p className="min-w-0 font-semibold [overflow-wrap:anywhere]">
                      {d.detalle ? `${d.detalle} de ${d.nombre}` : d.nombre} {i === 0 && <span className="resaltado ml-1 text-[14px]">el más pesado</span>}
                    </p>
                    <p className="num shrink-0 font-semibold">
                      <ConExacto exacto={exacto(d.costo.toString())}>{sol(d.costo.toString())}</ConExacto>
                    </p>
                  </div>
                  <div className="mt-2 flex items-center gap-3">
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-cielo" aria-hidden>
                      <div className="h-full rounded-full bg-luvio" style={{ width: `${Math.max(2, d.peso)}%` }} />
                    </div>
                    <span className="num w-16 text-right text-[14px] text-tinta-2">{pct(d.peso)}</span>
                  </div>
                  <p className="mt-1 text-[14px] text-tinta-2">
                    {d.tipo}
                  </p>
                </li>
              ))}
            </ol>
          )}
        </Seccion>

        <Seccion titulo="Por canal" descripcion="Del precio que cobras se van los impuestos y las comisiones. Esto es lo que queda.">
          <ul className="flex flex-col gap-3">
            {canales.map((c) => (
              <li key={c.canal} className="rounded-[20px] bg-white/75 px-4 py-3">
                <div className="flex items-center justify-between gap-3">
                  <p className="font-semibold">{c.canal}</p>
                  <Semaforo valor={c.food_cost_pct} umbral={c.food_cost_max_pct} />
                </div>
                {c.precio === null ? (
                  <p className="mt-1 text-tinta-2">Sin precio en este canal.</p>
                ) : (
                  <dl className="num mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-[15px]">
                    <dt className="text-tinta-2">Precio</dt>
                    <dd className="text-right">{sol(c.precio)}</dd>
                    <dt className="text-tinta-2">Sin IGV ni IPM ({pct(c.tasa_total_pct)})</dt>
                    <dd className="text-right">{sol(c.precio_neto)}</dd>
                    <dt className="text-tinta-2">Costo de la receta</dt>
                    <dd className="text-right">− {sol(total.toString())}</dd>
                    {Number(c.comision_canal) > 0 && (
                      <>
                        <dt className="text-tinta-2">Comisión del canal</dt>
                        <dd className="text-right">− {sol(c.comision_canal)}</dd>
                      </>
                    )}
                    {Number(c.comision_medio) > 0 && (
                      <>
                        <dt className="text-tinta-2">Comisión del medio de pago</dt>
                        <dd className="text-right">− {sol(c.comision_medio)}</dd>
                      </>
                    )}
                    <dt className="font-semibold">Ganas</dt>
                    <dd className={`text-right font-bold ${Number(c.margen) < 0 ? "text-mal" : ""}`}>
                      {sol(c.margen)} <span className="font-normal text-tinta-2">({pct(c.margen_pct)})</span>
                    </dd>
                  </dl>
                )}
              </li>
            ))}
          </ul>
        </Seccion>
      </div>
    </div>
  );
}
