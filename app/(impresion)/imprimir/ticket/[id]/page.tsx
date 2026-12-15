import { notFound } from "next/navigation";
import { consultar } from "@/lib/auth/contexto";
import { sol, fechaYHora } from "@/lib/formato";

export const metadata = { title: "Ticket" };

/** Ticket de venta (o precuenta si aún no se cobra). Formato 80 mm. */
export default async function Ticket({ params }: PageProps<"/imprimir/ticket/[id]">) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const d = await consultar(async (c, ctx) => {
    const [p] = await c.q<{ numero: number; estado: string; total: string; canal: string; mesa: string | null; creado_en: string; cobrado_en: string | null; cobrado_por_nombre: string | null; creado_por_nombre: string; tasa: string; dia: string; comprobante_tipo: "nota_venta" | "boleta" | "factura"; cliente_doc: string | null; cliente_nombre: string | null; para_nombre: string | null }>(
      `select p.numero, p.estado, p.total, ch.nombre as canal, m.numero as mesa, p.creado_en, p.cobrado_en, p.cobrado_por_nombre, p.creado_por_nombre,
              p.comprobante_tipo, p.cliente_doc, p.cliente_nombre, p.para_nombre,
              public.tasa_total_vigente(p.restaurante_id, p.dia_operacion) as tasa, p.dia_operacion as dia
         from pedidos p join canales ch on ch.id = p.canal_id left join mesas m on m.id = p.mesa_id
        where p.id = $1 and p.restaurante_id = $2`,
      [id, ctx.restaurante.id],
    );
    if (!p) return null;
    const [items, pagos, [r]] = await Promise.all([
      c.q<{ nombre: string; cantidad: number; subtotal: string; modificadores: { nombre: string }[]; nota: string | null }>(
        "select nombre, cantidad, subtotal, modificadores, nota from pedido_items where pedido_id = $1 and estado = 'activo' order by creado_en",
        [id],
      ),
      c.q<{ medio: string; monto: string; recibido: string | null; vuelto: string }>(
        "select mp.nombre as medio, pg.monto, pg.recibido, pg.vuelto from pagos pg join medios_pago mp on mp.id = pg.medio_pago_id where pg.pedido_id = $1 order by pg.creado_en",
        [id],
      ),
      c.q<{ nombre: string; razon_social: string | null; ruc: string | null; ciudad: string | null }>("select nombre, razon_social, ruc, ciudad from restaurantes where id = $1", [ctx.restaurante.id]),
    ]);
    return { p, items, pagos, r };
  });
  if (!d) notFound();
  const { p, items, pagos, r } = d;
  const total = Number(p.total);
  const base = total / (1 + Number(p.tasa) / 100);
  const cobrado = p.estado === "cobrado";
  const TITULO = { nota_venta: "NOTA DE VENTA", boleta: "BOLETA DE VENTA", factura: "FACTURA" } as const;
  return (
    <article>
      <header className="text-center">
        <p className="text-[15px] font-bold uppercase">{r.nombre}</p>
        {r.razon_social && <p>{r.razon_social}</p>}
        {r.ruc && <p>RUC {r.ruc}</p>}
        {r.ciudad && <p>{r.ciudad}</p>}
      </header>
      <hr />
      <p className="text-center font-bold">{cobrado ? TITULO[p.comprobante_tipo] : p.estado === "anulado" ? "PEDIDO ANULADO" : "PRECUENTA"}</p>
      {cobrado && p.comprobante_tipo !== "nota_venta" && (p.cliente_doc || p.cliente_nombre) && (
        <>
          {p.cliente_nombre && <p>{p.comprobante_tipo === "factura" ? "Razón social" : "Cliente"}: {p.cliente_nombre}</p>}
          {p.cliente_doc && <p>{p.comprobante_tipo === "factura" ? "RUC" : "DNI"}: {p.cliente_doc}</p>}
        </>
      )}
      <p>Pedido N.º {p.numero} · {p.canal}{p.mesa ? ` · Mesa ${p.mesa}` : ""}</p>
      {p.para_nombre && <p className="font-bold">A nombre de: {p.para_nombre}</p>}
      <p>{fechaYHora(p.cobrado_en ?? p.creado_en)}</p>
      <p>Atendió: {p.cobrado_por_nombre ?? p.creado_por_nombre}</p>
      <hr />
      <table>
        <tbody>
          {items.map((i, k) => (
            <tr key={k}>
              <td className="align-top">
                {i.cantidad} {i.nombre}
                {i.modificadores?.length > 0 && <div className="pl-3">+ {i.modificadores.map((m) => m.nombre).join(", ")}</div>}
              </td>
              <td className="text-right align-top whitespace-nowrap">{sol(i.subtotal)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <hr />
      <table>
        <tbody>
          <tr><td>Op. gravada</td><td className="text-right">{sol(base)}</td></tr>
          <tr><td>IGV e IPM ({Number(p.tasa).toFixed(1)} %)</td><td className="text-right">{sol(total - base)}</td></tr>
          <tr className="text-[15px] font-bold"><td>TOTAL</td><td className="text-right">{sol(total)}</td></tr>
        </tbody>
      </table>
      {pagos.length > 0 && (
        <>
          <hr />
          <table>
            <tbody>
              {pagos.map((g, k) => (
                <tr key={k}><td>{g.medio}{g.recibido && Number(g.vuelto) > 0 ? ` (recibe ${sol(g.recibido)}, vuelto ${sol(g.vuelto)})` : ""}</td><td className="text-right">{sol(g.monto)}</td></tr>
              ))}
            </tbody>
          </table>
        </>
      )}
      <hr />
      <p className="text-center">{cobrado ? "¡Gracias por tu compra!" : "Este documento no es comprobante de pago."}</p>
      <p className="text-center text-[11px]">
        {cobrado && p.comprobante_tipo !== "nota_venta"
          ? "Representación interna. El comprobante electrónico se emite desde el facturador del local."
          : "Comprobante interno. Pide tu boleta o factura en caja."}
      </p>
    </article>
  );
}