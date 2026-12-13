import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { crearBDPrueba, type BDPrueba } from "./ayuda/bd";
import { RESTAURANTE_DEMO } from "@/lib/datos/usuarios-ejemplo";

const R = RESTAURANTE_DEMO;

describe("Stock por venta y pagos a proveedores", () => {
  let bd: BDPrueba;
  beforeAll(async () => {
    bd = await crearBDPrueba();
  }, 120_000);
  afterAll(async () => {
    await bd.motor.cerrar();
  });

  it("al cobrar baja el stock de los insumos de la receta, y vuelve si se anula", async () => {
    // Un plato con receta: se mira su primer insumo directo.
    const [p] = await bd.como("admin", (c) =>
      c.q<{ producto_id: string; insumo_id: string; canal_id: string }>(
        `select pi.producto_id, pi.insumo_id, ch.id as canal_id
           from producto_items pi join productos pr on pr.id = pi.producto_id
           join canales ch on ch.restaurante_id = pr.restaurante_id and ch.codigo = 'mostrador'
          where pr.restaurante_id = $1 and pi.insumo_id is not null and pi.activo and pr.activo and pr.tipo = 'plato'
            and not exists (select 1 from producto_modificadores pm join grupos_modificadores g on g.id = pm.grupo_id where pm.producto_id = pr.id and pm.activo and g.minimo > 0)
          limit 1`,
        [R],
      ),
    );
    const stock = async () => Number((await bd.como("admin", (c) => c.q<{ s: string }>("select stock_actual as s from insumos where id = $1", [p.insumo_id])))[0].s);
    await bd.como("admin", (c) => c.q("update insumos set stock_actual = 1000 where id = $1", [p.insumo_id]));
    await bd.como("cajero", (c) => c.q("select abrir_turno($1, 100)", [R]));
    const [{ ped }] = await bd.como("cajero", (c) => c.q<{ ped: { id: string } }>("select crear_pedido($1, $2, null, null) as ped", [R, p.canal_id]));
    await bd.como("cajero", (c) => c.q("select agregar_item($1, $2, 2, '{}', null)", [ped.id, p.producto_id]));
    const [{ t }] = await bd.como("cajero", (c) => c.q<{ t: string }>("select total as t from pedidos where id = $1", [ped.id]));
    await bd.como("cajero", (c) => c.q("select cobrar_pedido($1, $2::jsonb)", [ped.id, JSON.stringify([{ medio: "efectivo", monto: Number(t), recibido: Number(t) }])]));
    const despues = await stock();
    expect(despues).toBeLessThan(1000);
    const [{ motivo }] = await bd.como("admin", (c) => c.q<{ motivo: string }>("select texto as motivo from motivos where restaurante_id = $1 and tipo = 'anulacion' limit 1", [R]));
    await bd.como("admin", (c) => c.q("select anular_pedido($1, $2, null)", [ped.id, motivo]));
    expect(await stock()).toBe(1000);
  });

  it("una compra al crédito queda por pagar, con recordatorio en el calendario, hasta marcarla pagada", async () => {
    const [i] = await bd.como("admin", (c) => c.q<{ id: string; proveedor_id: string }>("select id, proveedor_id from insumos where restaurante_id = $1 and proveedor_id is not null limit 1", [R]));
    const [{ hoy }] = await bd.como("admin", (c) => c.q<{ hoy: string }>("select (dia_operacion_actual($1) + 5)::text as hoy", [R]));
    const [{ res }] = await bd.como("admin", (c) => c.q<{ res: { id: string } }>("select registrar_compra($1, $2, $3, 2, 50, true, $4::date) as res", [R, i.id, i.proveedor_id, hoy]));
    const [{ pagos }] = await bd.como("admin", (c) => c.q<{ pagos: { id: string }[] }>("select pagos_pendientes($1) as pagos", [R]));
    expect(pagos.map((x) => x.id)).toContain(res.id);
    const [{ n }] = await bd.como("admin", (c) => c.q<{ n: number }>("select count(*)::int as n from eventos e join compras c on c.evento_id = e.id where c.id = $1 and e.activo", [res.id]));
    expect(n).toBe(1);
    await expect(bd.como("cajero", (c) => c.q("select marcar_compra_pagada($1, $2)", [R, res.id]))).rejects.toThrow(/admin/);
    await bd.como("admin", (c) => c.q("select marcar_compra_pagada($1, $2)", [R, res.id]));
    const [{ pagos: despues }] = await bd.como("admin", (c) => c.q<{ pagos: { id: string }[] }>("select pagos_pendientes($1) as pagos", [R]));
    expect(despues.map((x) => x.id)).not.toContain(res.id);
  });

  it("simular el día deja 2 pagos de ejemplo por pagar y no gasta el stock", async () => {
    const [{ antes }] = await bd.como("admin", (c) => c.q<{ antes: string }>("select sum(stock_actual)::text as antes from insumos where restaurante_id = $1", [R]));
    await bd.sistema((c) => c.q("update turnos_caja set estado = 'cerrado', cerrado_en = now() where restaurante_id = $1 and estado = 'abierto'", [R]));
    await bd.como("admin", (c) => c.q("select simular_dia($1)", [R]));
    const [{ despues }] = await bd.como("admin", (c) => c.q<{ despues: string }>("select sum(stock_actual)::text as despues from insumos where restaurante_id = $1", [R]));
    expect(despues).toBe(antes);
    const [{ pagos }] = await bd.como("admin", (c) => c.q<{ pagos: { paga_el: string }[] }>("select pagos_pendientes($1) as pagos", [R]));
    expect(pagos.length).toBe(2);
    await bd.como("admin", (c) => c.q("select borrar_simulacion($1)", [R]));
    const [{ pagos: sin }] = await bd.como("admin", (c) => c.q<{ pagos: unknown[] }>("select pagos_pendientes($1) as pagos", [R]));
    expect(sin.length).toBe(0);
  });
});