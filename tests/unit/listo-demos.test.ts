import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { crearBDPrueba, type BDPrueba } from "./ayuda/bd";
import { RESTAURANTE_DEMO } from "@/lib/datos/usuarios-ejemplo";

const R = RESTAURANTE_DEMO;

describe("Listo para demos", () => {
  let bd: BDPrueba;
  beforeAll(async () => {
    bd = await crearBDPrueba();
  }, 120_000);
  afterAll(async () => {
    await bd.motor.cerrar();
  });

  it("solo el admin puede simular el día", async () => {
    await expect(bd.como("cajero", (c) => c.q("select simular_dia($1)", [R]))).rejects.toThrow(/admin/);
  });

  it("simular día deja caja abierta, 28 ventas, 3 mesas ocupadas y 2 comandas en cocina", async () => {
    const [{ r }] = await bd.como("admin", (c) => c.q<{ r: { pedidos: number; mesas: number; ventas: string } }>("select simular_dia($1) as r", [R]));
    expect(r.pedidos).toBe(28);
    expect(r.mesas).toBe(3);
    expect(Number(r.ventas)).toBeGreaterThan(0);

    const [estado] = await bd.como("admin", (c) =>
      c.q<{ turno: string; cobrados: number; mesas: number; canales: number; medios: number; activas: { estado: string; estacion_id: string }[] }>(
        `select (select monto_inicial::text from turnos_caja where restaurante_id = $1 and estado = 'abierto') as turno,
                (select count(*)::int from pedidos where restaurante_id = $1 and estado = 'cobrado' and turno_id is not null) as cobrados,
                (select count(*)::int from pedidos where restaurante_id = $1 and estado = 'abierto' and mesa_id is not null) as mesas,
                (select count(distinct canal_codigo)::int from pedidos where restaurante_id = $1 and estado = 'cobrado') as canales,
                (select count(distinct medio_codigo)::int from pagos where restaurante_id = $1) as medios,
                (select jsonb_agg(jsonb_build_object('estado', estado, 'estacion_id', estacion_id)) from comandas where restaurante_id = $1 and estado <> 'listo') as activas`,
        [R],
      ),
    );
    expect(Number(estado.turno)).toBe(150);
    expect(estado.cobrados).toBe(28);
    expect(estado.mesas).toBe(3);
    expect(estado.canales).toBe(6);
    expect(estado.medios).toBeGreaterThanOrEqual(4);
    expect(estado.activas.map((a) => a.estado).sort()).toEqual(["pendiente", "preparacion"]);
    expect(estado.activas[0].estacion_id).not.toBe(estado.activas[1].estacion_id);

    // Inicio lee las ventas reales del día.
    const [{ v }] = await bd.como("admin", (c) =>
      c.q<{ v: { pedidos: number; ingresos: string; ganancia: string } }>("select resumen_ventas($1, dia_operacion_actual($1), dia_operacion_actual($1)) as v", [R]),
    );
    expect(v.pedidos).toBe(28);
    expect(Number(v.ganancia)).toBeGreaterThan(0);
  });

  it("simular otra vez no duplica nada", async () => {
    await bd.como("admin", (c) => c.q("select simular_dia($1)", [R]));
    const [n] = await bd.como("admin", (c) =>
      c.q<{ cobrados: number; turnos: number }>(
        "select (select count(*)::int from pedidos where restaurante_id = $1 and estado = 'cobrado' and turno_id is not null) as cobrados, (select count(*)::int from turnos_caja where restaurante_id = $1) as turnos",
        [R],
      ),
    );
    expect(n).toEqual({ cobrados: 28, turnos: 1 });
    // Y 4 semanas de historial (sin caja) para el análisis del negocio, sin duplicarse.
    const [{ hist }] = await bd.como("admin", (c) =>
      c.q<{ hist: number }>("select count(*)::int as hist from pedidos where restaurante_id = $1 and estado = 'cobrado' and turno_id is null", [R]),
    );
    expect(hist).toBeGreaterThan(600);
    expect(hist).toBeLessThan(1200);
  });

  it("cobra con factura y valida el RUC", async () => {
    const pedido = await bd.como("admin", async (c) => {
      const [canal] = await c.q<{ id: string }>("select id from canales where restaurante_id = $1 and codigo = 'mostrador'", [R]);
      const [prod] = await c.q<{ id: string }>(
        `select p.id from productos p where p.restaurante_id = $1 and p.tipo = 'bebida' and not p.agotado and public.precio_vigente(p.id, $2, current_date) is not null limit 1`,
        [R, canal.id],
      );
      const [{ r }] = await c.q<{ r: { id: string } }>("select crear_pedido($1, $2) as r", [R, canal.id]);
      await c.q("select agregar_item($1, $2)", [r.id, prod.id]);
      const [{ total }] = await c.q<{ total: string }>("select total from pedidos where id = $1", [r.id]);
      return { id: r.id, total: Number(total) };
    });
    const pagos = JSON.stringify([{ medio: "yape", monto: pedido.total, codigo: "123456" }]);
    await expect(
      bd.como("cajero", (c) => c.q("select cobrar_con_comprobante($1, $2::jsonb, $3::jsonb)", [pedido.id, pagos, JSON.stringify({ tipo: "factura", doc: "123", nombre: "Mi Empresa SAC" })])),
    ).rejects.toThrow(/RUC/);
    await bd.como("cajero", (c) =>
      c.q("select cobrar_con_comprobante($1, $2::jsonb, $3::jsonb)", [pedido.id, pagos, JSON.stringify({ tipo: "factura", doc: "20601234567", nombre: "Mi Empresa SAC" })]),
    );
    const [p] = await bd.como("admin", (c) =>
      c.q<{ estado: string; comprobante_tipo: string; cliente_doc: string; cliente_nombre: string }>("select estado, comprobante_tipo, cliente_doc, cliente_nombre from pedidos where id = $1", [pedido.id]),
    );
    expect(p).toEqual({ estado: "cobrado", comprobante_tipo: "factura", cliente_doc: "20601234567", cliente_nombre: "Mi Empresa SAC" });
  });

  it("registrar compra suma stock y, si subió el precio, cambia el costo y avisa qué platos toca", async () => {
    const [ins] = await bd.como("admin", (c) =>
      c.q<{ id: string; stock_actual: string; factor_conversion: string; precio_compra: string; cantidad_compra: string; costo_actual: string }>(
        `select i.id, i.stock_actual, i.factor_conversion, i.precio_compra, i.cantidad_compra, i.costo_actual from insumos i
          where i.restaurante_id = $1 and exists (select 1 from producto_items pi where pi.insumo_id = i.id) order by i.nombre limit 1`,
        [R],
      ),
    );
    // Compra 2 unidades de compra pagando el doble del precio de hoy.
    const precio = (Number(ins.precio_compra) / Number(ins.cantidad_compra)) * 2 * 2;
    const [{ r }] = await bd.como("admin", (c) =>
      c.q<{ r: { stock: string; subio: boolean; platos: string[] } }>("select registrar_compra($1, $2, null, 2, $3, true) as r", [R, ins.id, precio.toFixed(2)]),
    );
    expect(Number(r.stock)).toBeCloseTo(Number(ins.stock_actual) + 2 * Number(ins.factor_conversion), 2);
    expect(r.subio).toBe(true);
    expect(r.platos.length).toBeGreaterThan(0);
    await expect(bd.como("cajero", (c) => c.q("select registrar_compra($1, $2, null, 1, 10, false)", [R, ins.id]))).rejects.toThrow(/admin/);
  });

  it("en los datos de ejemplo el Salón deja más que Delivery propio", async () => {
    const filas = await bd.como("admin", (c) =>
      c.q<{ producto_id: string; canal_codigo: string; ganancia: string | null }>("select producto_id, canal_codigo, ganancia from costeo_real($1, current_date)", [R]),
    );
    const por = new Map<string, Record<string, number>>();
    for (const f of filas) if (f.ganancia != null) por.set(f.producto_id, { ...(por.get(f.producto_id) ?? {}), [f.canal_codigo]: Number(f.ganancia) });
    const ambos = [...por.values()].filter((g) => g.salon != null && g.delivery_propio != null);
    expect(ambos.length).toBeGreaterThan(5);
    expect(ambos.filter((g) => g.salon > g.delivery_propio).length / ambos.length).toBeGreaterThan(0.8);
  });

  it("borrar la simulación deja la caja sin turnos de ejemplo", async () => {
    await bd.como("admin", (c) => c.q("select borrar_simulacion($1)", [R]));
    const [n] = await bd.como("admin", (c) =>
      c.q<{ t: number; p: number }>("select (select count(*)::int from turnos_caja where restaurante_id = $1 and es_ejemplo) as t, (select count(*)::int from pedidos where restaurante_id = $1 and es_ejemplo) as p", [R]),
    );
    expect(n).toEqual({ t: 0, p: 0 });
  });
});
