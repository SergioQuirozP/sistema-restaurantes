import { notFound } from "next/navigation";
import { consultar, requerirOperador } from "@/lib/auth/contexto";
import { puede } from "@/lib/auth/permisos";
import { cantidadLegible, fecha, hoyLima } from "@/lib/formato";
import { EditarPasos, BotonesHoja } from "./editar-pasos";

export const metadata = { title: "Ficha de receta" };

interface Linea {
  nombre: string;
  cantidad: string;
  unidad: string;
  es_sub: boolean;
}

export default async function FichaReceta({ params }: { params: Promise<{ tipo: string; id: string }> }) {
  const { tipo, id } = await params;
  if ((tipo !== "plato" && tipo !== "subreceta") || !/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { operador, restaurante } = await requerirOperador();
  const d = await consultar(async (c, ctx) => {
    const rid = ctx.restaurante.id;
    if (tipo === "plato") {
      const [p] = await c.q<{ nombre: string; categoria: string; preparacion: string | null; descripcion: string | null }>(
        "select p.nombre, c.nombre as categoria, p.preparacion, p.descripcion from productos p join categorias_carta c on c.id = p.categoria_id where p.id = $1 and p.restaurante_id = $2",
        [id, rid],
      );
      if (!p) return null;
      const lineas = await c.q<Linea>(
        `select coalesce(i.nombre, s.nombre) as nombre, pi.cantidad::text, pi.unidad, (pi.subreceta_id is not null) as es_sub
           from producto_items pi left join insumos i on i.id = pi.insumo_id left join subrecetas s on s.id = pi.subreceta_id
          where pi.producto_id = $1 and pi.activo order by pi.orden, pi.creado_en`,
        [id],
      );
      return { titulo: p.nombre, sub: p.categoria, nota: p.descripcion, preparacion: p.preparacion, lineas };
    }
    const [s] = await c.q<{ nombre: string; rendimiento_cantidad: string; rendimiento_unidad: string; vida_util_horas: number | null; preparacion: string | null }>(
      "select nombre, rendimiento_cantidad::text, rendimiento_unidad, vida_util_horas, preparacion from subrecetas where id = $1 and restaurante_id = $2",
      [id, rid],
    );
    if (!s) return null;
    const lineas = await c.q<Linea>(
      `select coalesce(i.nombre, h.nombre) as nombre, si.cantidad::text, si.unidad, (si.subreceta_hija_id is not null) as es_sub
         from subreceta_items si left join insumos i on i.id = si.insumo_id left join subrecetas h on h.id = si.subreceta_hija_id
        where si.subreceta_id = $1 and si.activo order by si.creado_en`,
      [id],
    );
    const vida = s.vida_util_horas ? (s.vida_util_horas % 24 === 0 ? `${s.vida_util_horas / 24} ${s.vida_util_horas === 24 ? "día" : "días"}` : `${s.vida_util_horas} horas`) : null;
    return {
      titulo: s.nombre,
      sub: `Preparación base · rinde ${cantidadLegible(s.rendimiento_cantidad, s.rendimiento_unidad)}`,
      nota: vida ? `Se conserva ${vida}. Rotular con fecha y hora.` : null,
      preparacion: s.preparacion,
      lineas,
    };
  });
  if (!d) notFound();
  const editable = puede(operador.rol, "cambiar_carta");
  const pasos = (d.preparacion ?? "").split(/\n+/).map((x) => x.trim()).filter(Boolean);
  return (
    <article>
      <header className="border-b-2 border-black pb-3">
        <p className="text-[13px] uppercase tracking-wide">{restaurante.nombre} · Ficha de receta</p>
        <h1 className="mt-1 text-[30px] font-bold leading-tight">{d.titulo}</h1>
        <p className="text-[16px]">{d.sub}</p>
      </header>
      <section className="mt-5">
        <h2 className="text-[18px] font-bold">Ingredientes</h2>
        {d.lineas.length === 0 ? (
          <p className="mt-2 text-[15px]">Esta receta todavía no tiene ingredientes.</p>
        ) : (
          <table className="mt-2 w-full border-collapse text-[17px]">
            <tbody>
              {d.lineas.map((l, n) => (
                <tr key={n} className="border-b border-black/20">
                  <td className="py-2 pr-3 align-top">
                    {l.nombre}
                    {l.es_sub && <span className="ml-2 text-[13px]">(preparación base: tiene su propia ficha)</span>}
                  </td>
                  <td className="w-40 py-2 text-right align-top font-bold tabular-nums">{cantidadLegible(l.cantidad, l.unidad)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
      <section className="mt-6">
        <h2 className="text-[18px] font-bold">Preparación</h2>
        {pasos.length > 0 ? (
          <ol className="mt-2 list-decimal space-y-2 pl-6 text-[17px] leading-snug">
            {pasos.map((p, n) => (
              <li key={n}>{p.replace(/^\d+[.)-]\s*/, "")}</li>
            ))}
          </ol>
        ) : (
          <div className="mt-2 space-y-6" aria-label="Espacio para escribir los pasos">
            {[0, 1, 2, 3, 4].map((n) => (
              <div key={n} className="border-b border-black/30 pt-4" />
            ))}
          </div>
        )}
      </section>
      {d.nota && <p className="mt-6 rounded-md border border-black p-3 text-[15px] font-semibold">{d.nota}</p>}
      <footer className="mt-8 flex justify-between border-t border-black/30 pt-2 text-[12px]">
        <span>Impreso el {fecha(`${hoyLima()}T12:00:00Z`)}</span>
        <span>Si cambias la receta, vuelve a imprimir esta hoja.</span>
      </footer>
      <BotonesHoja />
      {editable && <EditarPasos tipo={tipo} id={id} inicial={d.preparacion ?? ""} />}
    </article>
  );
}