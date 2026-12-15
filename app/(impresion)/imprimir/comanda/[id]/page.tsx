import { notFound } from "next/navigation";
import { consultar } from "@/lib/auth/contexto";
import { hora } from "@/lib/formato";

export const metadata = { title: "Comanda" };

/** Comanda de cocina en 80 mm: letra grande, sin precios. */
export default async function Comanda({ params }: PageProps<"/imprimir/comanda/[id]">) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const d = await consultar(async (c, ctx) => {
    const [k] = await c.q<{ numero: number; canal: string; mesa: string | null; estacion: string | null; creado_en: string; nota: string | null; para_nombre: string | null }>(
      `select p.numero, ch.nombre as canal, m.numero as mesa, e.nombre as estacion, k.creado_en, p.nota, p.para_nombre
         from comandas k join pedidos p on p.id = k.pedido_id join canales ch on ch.id = p.canal_id
         left join mesas m on m.id = p.mesa_id left join estaciones e on e.id = k.estacion_id
        where k.id = $1 and k.restaurante_id = $2`,
      [id, ctx.restaurante.id],
    );
    if (!k) return null;
    const items = await c.q<{ nombre: string; cantidad: number; modificadores: { nombre: string }[]; nota: string | null; estado: string }>(
      "select nombre, cantidad, modificadores, nota, estado from pedido_items where comanda_id = $1 order by creado_en",
      [id],
    );
    return { k, items };
  });
  if (!d) notFound();
  return (
    <article className="text-[15px]">
      <p className="text-center text-[18px] font-bold">COMANDA · N.º {d.k.numero}</p>
      <p className="text-center font-bold">{d.k.mesa ? `MESA ${d.k.mesa}` : d.k.canal.toUpperCase()}</p>
      {d.k.para_nombre && <p className="text-center text-[17px] font-bold">{d.k.para_nombre.toUpperCase()}</p>}
      <p className="text-center">{d.k.estacion ?? "Cocina"} · {hora(d.k.creado_en)}</p>
      <hr />
      {d.items.map((i, n) => (
        <div key={n} className={i.estado === "anulado" ? "line-through" : ""}>
          <p className="text-[17px] font-bold">{i.cantidad} × {i.nombre}{i.estado === "anulado" ? " (ANULADO)" : ""}</p>
          {i.modificadores?.length > 0 && <p className="pl-3">+ {i.modificadores.map((m) => m.nombre).join(", ")}</p>}
          {i.nota && <p className="pl-3 font-bold">» {i.nota}</p>}
        </div>
      ))}
      {d.k.nota && (
        <>
          <hr />
          <p className="font-bold">Nota: {d.k.nota}</p>
        </>
      )}
    </article>
  );
}