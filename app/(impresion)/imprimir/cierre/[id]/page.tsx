import { notFound } from "next/navigation";
import { consultar } from "@/lib/auth/contexto";
import { sol, fecha, hora } from "@/lib/formato";
import type { ResumenTurno } from "@/lib/mostrador/caja";

export const metadata = { title: "Cierre de caja" };

/** Resumen imprimible del cierre de caja (80 mm). El día de operación respeta la hora de cierre del local. */
export default async function Cierre({ params }: PageProps<"/imprimir/cierre/[id]">) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const d = await consultar(async (c, ctx) => {
    const [{ resumen_turno: r }] = await c.q<{ resumen_turno: ResumenTurno | null }>("select resumen_turno($1)", [id]);
    if (!r) return null;
    const [[rest], [t], canales] = await Promise.all([
      c.q<{ nombre: string; hora_cierre_dia: string }>("select nombre, hora_cierre_dia from restaurantes where id = $1", [ctx.restaurante.id]),
      c.q<{ cuadre: { diferencia?: Record<string, number> } | null; notas: string | null }>("select cuadre, notas from turnos_caja where id = $1", [id]),
      c.q<{ canal: string; pedidos: number; total: string }>(
        "select ch.nombre as canal, count(*)::int as pedidos, sum(p.total) as total from pedidos p join canales ch on ch.id = p.canal_id where p.turno_id = $1 and p.estado = 'cobrado' group by ch.nombre order by 3 desc",
        [id],
      ),
    ]);
    return { r, rest, t, canales };
  });
  if (!d) notFound();
  const { r, rest, t, canales } = d;
  const dif = t.cuadre?.diferencia ?? {};
  return (
    <article>
      <p className="text-center text-[15px] font-bold uppercase">{rest.nombre}</p>
      <p className="text-center font-bold">CIERRE DE CAJA</p>
      <p>Día: {fecha(r.dia_operacion)} (cierra a las {rest.hora_cierre_dia.slice(0, 5)})</p>
      <p>Abrió: {r.abierto_por} · {hora(r.abierto_en)}</p>
      {r.cerrado_en && <p>Cerró: {r.cerrado_por} · {fecha(r.cerrado_en)} {hora(r.cerrado_en)}</p>}
      <hr />
      <table>
        <tbody>
          <tr><td>Pedidos cobrados</td><td className="text-right">{r.pedidos}</td></tr>
          <tr><td>Pedidos anulados</td><td className="text-right">{r.anulados}</td></tr>
          <tr className="font-bold"><td>Total vendido</td><td className="text-right">{sol(r.ventas)}</td></tr>
        </tbody>
      </table>
      <hr />
      <p className="font-bold">Por canal</p>
      <table>
        <tbody>
          {canales.map((x) => (
            <tr key={x.canal}><td>{x.canal} ({x.pedidos})</td><td className="text-right">{sol(x.total)}</td></tr>
          ))}
        </tbody>
      </table>
      <hr />
      <p className="font-bold">Efectivo</p>
      <table>
        <tbody>
          <tr><td>Monto inicial</td><td className="text-right">{sol(r.monto_inicial)}</td></tr>
          <tr><td>+ Ventas en efectivo</td><td className="text-right">{sol(r.medios.find((m) => m.codigo === "efectivo")?.ventas ?? 0)}</td></tr>
          <tr><td>+ Ingresos caja chica</td><td className="text-right">{sol(r.ingresos)}</td></tr>
          <tr><td>− Egresos caja chica</td><td className="text-right">{sol(r.egresos)}</td></tr>
        </tbody>
      </table>
      <hr />
      <p className="font-bold">Cuadre por medio de pago</p>
      <table>
        <tbody>
          <tr className="font-bold"><td>Medio</td><td className="text-right">Esperado</td><td className="text-right">Contado</td><td className="text-right">Dif.</td></tr>
          {r.medios.map((m) => (
            <tr key={m.codigo}>
              <td>{m.nombre}</td>
              <td className="text-right">{Number(m.esperado).toFixed(2)}</td>
              <td className="text-right">{m.contado != null ? Number(m.contado).toFixed(2) : "—"}</td>
              <td className="text-right">{dif[m.codigo] != null ? Number(dif[m.codigo]).toFixed(2) : "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {r.movimientos.length > 0 && (
        <>
          <hr />
          <p className="font-bold">Caja chica</p>
          {r.movimientos.map((m, i) => (
            <p key={i}>{hora(m.en)} {m.tipo === "egreso" ? "−" : "+"}{sol(m.monto)} {m.motivo}</p>
          ))}
        </>
      )}
      {t.notas && (
        <>
          <hr />
          <p>Notas: {t.notas}</p>
        </>
      )}
      <hr />
      <p className="mt-6 text-center">______________________</p>
      <p className="text-center">Firma del cajero</p>
    </article>
  );
}