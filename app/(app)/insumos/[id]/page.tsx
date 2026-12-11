import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { consultar, requerirOperador } from "@/lib/auth/contexto";
import { puede, puedeVerCosteo, puedeVerInsumos } from "@/lib/auth/permisos";
import { aUnidadGrande, fecha, pct, unidadGrande } from "@/lib/formato";
import { Encabezado, Pildora, Seccion } from "@/components/ui";
import { AlertasSubida } from "@/components/alerta-subida";
import type { AlertaSubida } from "@/lib/despensa";
import { GraficoLinea } from "@/components/grafico-linea";
import { FormInsumo } from "../form-insumo";
import { opcionesInsumo } from "../datos";
import { BotonActivo } from "@/components/boton-activo";

const UUID = /^[0-9a-f-]{36}$/i;
const ORIGEN: Record<string, string> = { manual: "cambio manual", importacion: "importación de Excel", compra: "compra" };

export default async function DetalleInsumo({ params }: PageProps<"/insumos/[id]">) {
  const ctx = await requerirOperador();
  if (!puedeVerInsumos(ctx.operador.rol)) redirect("/inicio");
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const puedeEditar = puede(ctx.operador.rol, "cambiar_carta");

  const datos = await consultar(async (c, x) => {
    const [i] = await c.q<Record<string, string | boolean | null>>("select * from insumos where id = $1 and restaurante_id = $2", [id, x.restaurante.id]);
    if (!i) return null;
    const historial = await c.q<{ costo_uso: string; precio_compra: string | null; fecha: string; origen: string }>(
      "select costo_uso, precio_compra, fecha, origen from historial_costos where insumo_id = $1 order by fecha",
      [id],
    );
    const usos = await c.q<{ producto_id: string; producto: string; via: string }>("select * from productos_que_usan_insumo($1) order by producto", [id]);
    const subs = await c.q<{ id: string; nombre: string }>(
      "select distinct s.id, s.nombre from subreceta_items si join subrecetas s on s.id = si.subreceta_id where si.insumo_id = $1 and si.activo and s.activo order by s.nombre",
      [id],
    );
    const op = await opcionesInsumo(c, x.restaurante.id);
    const alertas = puedeVerCosteo(x.operador.rol)
      ? ((await c.q<{ a: AlertaSubida[] }>("select public.alertas_subida_insumos($1) as a", [x.restaurante.id]))[0]?.a ?? []).filter((a) => a.insumo_id === id)
      : [];
    return { i, historial, usos, subs, op, alertas };
  });
  if (!datos) notFound();
  const { i, historial, usos, subs, op, alertas } = datos;
  const s = (k: string) => (i[k] === null || i[k] === undefined ? "" : String(Number(i[k]) || i[k]));
  const uso = String(i.unidad_uso);
  const primero = historial[0];
  const ultimo = historial[historial.length - 1];
  const cambio = primero && ultimo && Number(primero.costo_uso) > 0 ? ((Number(ultimo.costo_uso) - Number(primero.costo_uso)) / Number(primero.costo_uso)) * 100 : null;

  return (
    <div>
      <Encabezado
        titulo={String(i.nombre)}
        proposito={`Aquí ves {clave} y en qué platos se usa. Ej.: si sube su precio, sabes al toque qué platos revisar.`}
        clave={`cuánto te cuesta cada ${unidadGrande(uso)}`}
        volver={{ href: "/insumos", texto: "Volver a la despensa" }}
        acciones={puedeEditar ? <BotonActivo tabla="insumos" id={id} activo={i.activo === true} /> : undefined}
      />
      <div className="mb-6 flex flex-wrap gap-2">
        <Pildora>{String(i.categoria)}</Pildora>
        {i.activo === false && <Pildora tono="gris">Desactivado</Pildora>}
      </div>
      <AlertasSubida alertas={alertas} compacta />

      <div className="grid gap-6 xl:grid-cols-[1.25fr_1fr]">
        <Seccion titulo="Ficha del insumo" descripcion={puedeEditar ? "Si cambias el precio o el rendimiento, todas las recetas que lo usan se recalculan solas." : "Solo el admin puede cambiar estos datos."}>
          <FormInsumo
            id={id}
            inicial={{
              nombre: String(i.nombre),
              categoria: String(i.categoria),
              unidad_compra: String(i.unidad_compra),
              cantidad_compra: s("cantidad_compra"),
              precio_compra: Number(i.precio_compra).toFixed(2),
              precio_incluye_igv: i.precio_incluye_igv === true,
              unidad_uso: uso,
              factor_conversion: s("factor_conversion"),
              rendimiento_pct: s("rendimiento_pct"),
              stock_minimo: s("stock_minimo"),
              proveedor_id: i.proveedor_id ? String(i.proveedor_id) : "",
              perecible: i.perecible === true,
            }}
            {...op}
            puedeEditar={puedeEditar}
          />
        </Seccion>

        <div className="flex flex-col gap-6">
          <Seccion
            titulo="Historial de costo"
            descripcion={
              cambio === null
                ? `Costo por ${unidadGrande(uso)} en cada cambio.`
                : `Desde ${fecha(primero.fecha)} ${cambio > 0 ? "subió" : cambio < 0 ? "bajó" : "no cambió"}${cambio !== 0 ? ` ${pct(Math.abs(cambio))}` : ""}.`
            }
          >
            <GraficoLinea
              titulo={`Costo por ${unidadGrande(uso)} de ${i.nombre}`}
              puntos={historial.map((h) => ({
                fecha: new Date(h.fecha).toISOString(),
                valor: aUnidadGrande(h.costo_uso, uso),
                etiqueta: `${fecha(h.fecha)} · ${ORIGEN[h.origen] ?? h.origen}`,
              }))}
              decimales={historial.some((h) => aUnidadGrande(h.costo_uso, uso) < 0.1) ? 3 : 2}
            />
          </Seccion>

          <Seccion titulo="Dónde se usa" descripcion={usos.length ? `${usos.length} ${usos.length === 1 ? "producto lo usa" : "productos lo usan"}, directo o dentro de una sub-receta.` : "Ningún producto lo usa todavía."}>
            <ul className="flex flex-col gap-2">
              {usos.map((u) => (
                <li key={u.producto_id}>
                  <Link
                    href={`/carta/${u.producto_id}`}
                    className="presionable flex min-h-12 items-center justify-between gap-3 rounded-[18px] bg-white/75 px-4 py-2 hover:bg-white"
                  >
                    <span className="font-semibold [overflow-wrap:anywhere]">{u.producto}</span>
                    <span className="shrink-0 text-[14px] text-tinta-2">{u.via === "directo" ? "Directo" : u.via === "combo" ? "Dentro de un combo" : u.via.replace("sub-receta", "En")}</span>
                  </Link>
                </li>
              ))}
            </ul>
            {subs.length > 0 && (
              <p className="mt-3 text-[15px] text-tinta-2">
                Sub-recetas:{" "}
                {subs.map((x, k) => (
                  <span key={x.id}>
                    {k > 0 && ", "}
                    <Link href={`/subrecetas/${x.id}`} className="font-semibold text-luvio hover:text-luvio-hondo">
                      {x.nombre}
                    </Link>
                  </span>
                ))}
              </p>
            )}
          </Seccion>
        </div>
      </div>
    </div>
  );
}
