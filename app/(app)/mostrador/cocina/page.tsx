import { redirect } from "next/navigation";
import { consultar, requerirOperador } from "@/lib/auth/contexto";
import { pestanasMostrador } from "@/lib/mostrador/pestanas";
import { inicioPara } from "@/lib/navegacion";
import { Encabezado } from "@/components/ui";
import { Pestanas } from "@/components/pestanas";
import { TableroCocina, type ComandaVista } from "./tablero";

export const metadata = { title: "Mostrador · Cocina" };

export default async function Pagina({ searchParams }: PageProps<"/mostrador/cocina">) {
  const { operador } = await requerirOperador();
  const pestanas = pestanasMostrador(operador.rol);
  if (!pestanas.some((p) => p.id === "cocina")) redirect(inicioPara(operador.rol));
  const sp = await searchParams;
  const estacion = typeof sp.estacion === "string" && /^[0-9a-f-]{36}$/i.test(sp.estacion) ? sp.estacion : null;
  const { estaciones, comandas, umbral } = await consultar(async (c, ctx) => {
    const rid = ctx.restaurante.id;
    const [estaciones, filas, items, [u]] = await Promise.all([
      c.q<{ id: string; nombre: string }>("select id, nombre from estaciones where restaurante_id = $1 and activo order by orden, nombre", [rid]),
      c.q<{ id: string; estado: ComandaVista["estado"]; creado_en: string; listo_en: string | null; estacion_id: string | null; estacion: string | null; numero: number; canal: string; mesa: string | null; nota: string | null }>(
        `select k.id, k.estado, k.creado_en, k.listo_en, k.estacion_id, e.nombre as estacion, p.numero, ch.nombre as canal, m.numero as mesa, p.nota
           from comandas k join pedidos p on p.id = k.pedido_id join canales ch on ch.id = p.canal_id
           left join mesas m on m.id = p.mesa_id left join estaciones e on e.id = k.estacion_id
          where k.restaurante_id = $1 and p.estado <> 'anulado'
            and (k.estado <> 'listo' or k.listo_en > now() - interval '15 minutes')
          order by k.creado_en`,
        [rid],
      ),
      c.q<{ comanda_id: string; nombre: string; cantidad: number; modificadores: { nombre: string }[]; nota: string | null; estado: string }>(
        `select i.comanda_id, i.nombre, i.cantidad, i.modificadores, i.nota, i.estado
           from pedido_items i join comandas k on k.id = i.comanda_id
          where k.restaurante_id = $1 and (k.estado <> 'listo' or k.listo_en > now() - interval '15 minutes') order by i.creado_en`,
        [rid],
      ),
      c.q<{ ambar: number; rojo: number }>("select cocina_alerta_ambar_min as ambar, cocina_alerta_rojo_min as rojo from umbrales where restaurante_id = $1", [rid]),
    ]);
    const porComanda = new Map<string, ComandaVista["items"]>();
    for (const i of items) {
      const l = porComanda.get(i.comanda_id) ?? [];
      l.push({ nombre: i.nombre, cantidad: i.cantidad, extras: (i.modificadores ?? []).map((m) => m.nombre), nota: i.nota, anulado: i.estado === "anulado" });
      porComanda.set(i.comanda_id, l);
    }
    return {
      estaciones,
      comandas: filas.map((f) => ({ ...f, items: porComanda.get(f.id) ?? [] })),
      umbral: { ambar: u?.ambar ?? 15, rojo: u?.rojo ?? 25 },
    };
  });
  return (
    <div>
      <Encabezado titulo="Mostrador" proposito="Aquí cocina ve {clave}, con el tiempo que lleva cada uno. Ej.: un pedido que pasa los 25 minutos se pinta rojo." clave="los pedidos por preparar" />
      <Pestanas items={pestanas} activa="cocina" etiqueta="Secciones del mostrador" />
      <TableroCocina comandas={comandas} estaciones={estaciones} estacion={estacion} umbral={umbral} puedeCambiar={operador.rol === "admin" || operador.rol === "cocina"} />
    </div>
  );
}