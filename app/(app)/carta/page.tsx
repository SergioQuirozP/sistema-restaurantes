import { FileSpreadsheet, Plus } from "lucide-react";
import { consultar, requerirOperador } from "@/lib/auth/contexto";
import { puede, puedeVerCosteo } from "@/lib/auth/permisos";
import { costeoReal, type FilaReal } from "@/lib/datos/cache";
import { filaBase, peorSemaforo } from "@/lib/carta/canales";
import { BotonEnlace, Encabezado } from "@/components/ui";
import { NuevaCategoria } from "./categoria";
import { ListaCarta, type ProductoCarta } from "./lista";

export const metadata = { title: "Carta y Costos" };

export default async function Carta({ searchParams }: PageProps<"/carta">) {
  const ctx = await requerirOperador();
  const rol = ctx.operador.rol;
  const sp = await searchParams;
  const inicial = {
    q: typeof sp.q === "string" ? sp.q.trim().slice(0, 80) : "",
    categoria: typeof sp.categoria === "string" ? sp.categoria : "",
    alertas: sp.alertas === "1",
  };
  const verCosto = puedeVerCosteo(rol);
  const editar = puede(rol, "cambiar_carta");
  const agotar = puede(rol, "marcar_agotado");

  // Dos lecturas en paralelo: la carta (para todos) y el costeo real (de la caché, solo admin).
  const [{ categorias, productos, precios }, filasCosteo] = await Promise.all([
    consultar(async (c, x) => {
      const [categorias, productos, precios] = await Promise.all([
        c.q<{ id: string; nombre: string }>("select id, nombre from categorias_carta where restaurante_id = $1 and activo order by orden, nombre", [x.restaurante.id]),
        c.q<{ id: string; nombre: string; categoria_id: string; tipo: string; agotado: boolean }>(
          "select id, nombre, categoria_id, tipo, agotado from productos where restaurante_id = $1 and activo order by orden, nombre",
          [x.restaurante.id],
        ),
        // Precio en Salón (o el primero que tenga) para quien no ve costos.
        verCosto
          ? Promise.resolve([] as { producto_id: string; precio: string }[])
          : c.q<{ producto_id: string; precio: string }>(
              `select distinct on (pp.producto_id) pp.producto_id, pp.precio
                 from producto_precios pp join canales ch on ch.id = pp.canal_id
                where pp.restaurante_id = $1 and ch.activo and pp.vigente_desde <= (now() at time zone 'America/Lima')::date
                  and (pp.vigente_hasta is null or pp.vigente_hasta >= (now() at time zone 'America/Lima')::date)
                order by pp.producto_id, (ch.codigo = 'salon') desc, ch.orden`,
              [x.restaurante.id],
            ),
      ]);
      return { categorias, productos, precios };
    }),
    verCosto ? costeoReal(ctx.operador.userId, ctx.restaurante.id) : Promise.resolve([] as FilaReal[]),
  ]);

  const porProducto = new Map<string, FilaReal[]>();
  for (const f of filasCosteo) porProducto.set(f.producto_id, [...(porProducto.get(f.producto_id) ?? []), f]);
  const precioSimple = new Map(precios.map((p) => [p.producto_id, p.precio]));

  const lista: ProductoCarta[] = productos.map((p) => {
    const filas = porProducto.get(p.id) ?? [];
    const base = filaBase(filas);
    return {
      id: p.id,
      nombre: p.nombre,
      categoria_id: p.categoria_id,
      tipo: p.tipo,
      agotado: p.agotado,
      precio: base?.precio ?? precioSimple.get(p.id) ?? null,
      canalBase: base && base.canal_codigo !== "salon" ? base.canal : null,
      costo: base ? String(Number(base.costo_receta) + Number(base.costo_empaque)) : null,
      ganancia: base?.ganancia ?? null,
      margen: base?.margen_pct ?? null,
      semaforo: base?.semaforo ?? null,
      alerta: verCosto ? filas.length === 0 || ["rojo", "ambar", "sin_precio"].includes(peorSemaforo(filas)) : false,
      canalesAlerta: filas
        .filter((f) => f !== base && (f.semaforo === "rojo" || f.semaforo === "ambar"))
        .sort((a, b) => a.canal_orden - b.canal_orden)
        .map((f) => ({ nombre: f.canal, rojo: f.semaforo === "rojo" })),
    };
  });

  return (
    <div>
      <Encabezado
        titulo="Carta y Costos"
        proposito={
          verCosto
            ? "Aquí ves {clave}, ya descontando IGV, insumos, empaques y comisiones. Toca un plato para ver su ficha de gastos por canal."
            : "Aquí están {clave} y lo que está agotado hoy. Si algo se acaba, márcalo como agotado y nadie lo podrá vender."
        }
        clave={verCosto ? "cuánto te deja cada plato" : "los platos de la carta"}
        acciones={
          editar ? (
            <>
              <BotonEnlace href="/importar" variante="secundario">
                <FileSpreadsheet aria-hidden size={18} strokeWidth={1.75} /> Importar / Exportar Excel
              </BotonEnlace>
              <BotonEnlace href="/carta/nuevo">
                <Plus aria-hidden size={18} strokeWidth={2} /> Nuevo plato
              </BotonEnlace>
            </>
          ) : undefined
        }
      />

      <ListaCarta categorias={categorias} productos={lista} inicial={inicial} permisos={{ editar, verCosto, agotar }} />

      {editar && (
        <div className="mt-10">
          <NuevaCategoria categorias={categorias} />
        </div>
      )}
    </div>
  );
}
