import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { crearBDPrueba, fallaCon, type BDPrueba } from "./ayuda/bd";
import { RESTAURANTE_DEMO } from "@/lib/datos/usuarios-ejemplo";

const R = RESTAURANTE_DEMO;

describe("Mostrador: caja, pedidos, cocina y costo congelado", () => {
  let bd: BDPrueba;
  let canal: Record<string, string>;
  let plato: { id: string; nombre: string };
  let mesa: string;
  let mods: string[];

  beforeAll(async () => {
    bd = await crearBDPrueba();
    const datos = await bd.como("admin", async (c) => {
      const canales = await c.q<{ id: string; codigo: string }>("select id, codigo from canales where restaurante_id = $1", [R]);
      const [p] = await c.q<{ id: string; nombre: string }>("select id, nombre from productos where restaurante_id = $1 and nombre = 'Hamburguesa clásica'", [R]);
      const [m] = await c.q<{ id: string }>("select id from mesas where restaurante_id = $1 and activo order by numero limit 1", [R]);
      // Un extra por cada grupo obligatorio (ej.: término de la carne)
      const [{ ids }] = await c.q<{ ids: string[] }>(
        `select coalesce(array_agg(x.id), '{}') as ids from (
           select (select m.id from modificadores m where m.grupo_id = g.id and m.activo order by m.precio_extra, m.orden limit 1) as id
           from producto_modificadores pm join grupos_modificadores g on g.id = pm.grupo_id
           where pm.producto_id = $1 and pm.activo and g.activo and g.minimo > 0) x`,
        [p.id],
      );
      return { canales, p, m, ids };
    });
    canal = Object.fromEntries(datos.canales.map((x) => [x.codigo, x.id]));
    plato = datos.p;
    mesa = datos.m.id;
    mods = datos.ids;
  }, 120_000);
  afterAll(async () => {
    await bd.motor.cerrar();
  });

  it("no se cobra sin caja abierta, y el mozo no abre caja", async () => {
    expect(await fallaCon(bd.como("mozo1", (c) => c.q("select abrir_turno($1, 100)", [R])))).toMatch(/admin o el cajero/);
    const ped = await bd.como("cajero", async (c) => {
      const [{ crear_pedido: p }] = await c.q<{ crear_pedido: { id: string } }>("select crear_pedido($1, $2)", [R, canal.mostrador ?? canal.salon]);
      await c.q("select agregar_item($1, $2, 1, $3)", [p.id, plato.id, mods]);
      return p.id;
    });
    expect(await fallaCon(bd.como("cajero", (c) => c.q(`select cobrar_pedido($1, '[{"medio":"efectivo","monto":14}]')`, [ped])))).toMatch(/abre la caja/);
    await bd.como("cajero", (c) => c.q("select anular_pedido($1, 'Prueba sin caja')", [ped]));
  });

  it("flujo completo: abrir caja, salón y Rappi, cocina, cobrar con vuelto y mixto, cerrar", async () => {
    await bd.como("cajero", (c) => c.q("select abrir_turno($1, 150)", [R]));
    expect(await fallaCon(bd.como("cajero", (c) => c.q("select abrir_turno($1, 10)", [R])))).toMatch(/ya está abierta/);

    // Mesa (mozo) con extra y nota → cocina
    const salon = await bd.como("mozo1", async (c) => {
      const [{ crear_pedido: p }] = await c.q<{ crear_pedido: { id: string; numero: number } }>("select crear_pedido($1, $2, $3)", [R, canal.salon, mesa]);
      await c.q("select agregar_item($1, $2, 2, $3, 'sin cebolla')", [p.id, plato.id, mods]);
      const [{ enviar_cocina: n }] = await c.q<{ enviar_cocina: number }>("select enviar_cocina($1)", [p.id]);
      expect(n).toBeGreaterThan(0);
      // Abrir la misma mesa devuelve el mismo pedido
      const [{ crear_pedido: otra }] = await c.q<{ crear_pedido: { id: string; existente: boolean } }>("select crear_pedido($1, $2, $3)", [R, canal.salon, mesa]);
      expect(otra).toMatchObject({ id: p.id, existente: true });
      return p;
    });

    // Cocina marca listo; el mozo no puede
    const comandas = await bd.como("cocina", (c) => c.q<{ id: string }>("select id from comandas where pedido_id = $1", [salon.id]));
    expect(await fallaCon(bd.como("mozo1", (c) => c.q("select cambiar_estado_comanda($1, 'listo')", [comandas[0].id])))).toMatch(/cocina o el admin/);
    await bd.como("cocina", async (c) => {
      for (const k of comandas) {
        await c.q("select cambiar_estado_comanda($1, 'preparacion')", [k.id]);
        await c.q("select cambiar_estado_comanda($1, 'listo')", [k.id]);
      }
    });

    // Cobro en efectivo con vuelto
    const [{ total }] = await bd.como("cajero", (c) => c.q<{ total: string }>("select total from pedidos where id = $1", [salon.id]));
    expect(await fallaCon(bd.como("cajero", (c) => c.q(`select cobrar_pedido($1, '[{"medio":"efectivo","monto":1}]')`, [salon.id])))).toMatch(/suman/);
    const [{ cobrar_pedido: r1 }] = await bd.como("cajero", (c) =>
      c.q<{ cobrar_pedido: { vuelto: number } }>(`select cobrar_pedido($1, jsonb_build_array(jsonb_build_object('medio','efectivo','monto',$2::numeric,'recibido',100)))`, [salon.id, total]),
    );
    expect(Number(r1.vuelto)).toBeCloseTo(100 - Number(total), 2);

    // Rappi: precio de Rappi, pago mixto, costo congelado con empaque y comisión
    const rappi = await bd.como("cajero", async (c) => {
      const [{ crear_pedido: p }] = await c.q<{ crear_pedido: { id: string } }>("select crear_pedido($1, $2)", [R, canal.rappi]);
      await c.q("select agregar_item($1, $2, 1, $3)", [p.id, plato.id, mods]);
      const [{ total: t }] = await c.q<{ total: string }>("select total from pedidos where id = $1", [p.id]);
      const mitad = Math.round(Number(t) * 50) / 100;
      await c.q(
        `select cobrar_pedido($1, jsonb_build_array(jsonb_build_object('medio','yape','monto',$2::numeric,'codigo','123456'), jsonb_build_object('medio','tarjeta','monto',$3::numeric,'codigo','999')))`,
        [p.id, mitad, (Number(t) - mitad).toFixed(2)],
      );
      return { id: p.id, total: Number(t) };
    });
    const [real] = await bd.como("admin", (c) =>
      c.q<{ precio: string; ganancia: string; costo_empaque: string }>("select precio, ganancia, costo_empaque from costeo_real($1) where producto_id = $2 and canal_codigo = 'rappi'", [R, plato.id]),
    );
    expect(rappi.total).toBeCloseTo(Number(real.precio), 2);
    const [snap] = await bd.como("admin", (c) =>
      c.q<{ snap_ganancia: string; snap_costo_empaque: string }>("select snap_ganancia, snap_costo_empaque from pedido_items where pedido_id = $1", [rappi.id]),
    );
    expect(Number(snap.snap_costo_empaque)).toBeCloseTo(Number(real.costo_empaque), 4);
    // Con un medio sin comisión, la ganancia congelada coincide con la ficha.
    expect(Math.abs(Number(snap.snap_ganancia) - Number(real.ganancia))).toBeLessThan(0.5);

    // Si mañana sube el insumo, la venta no cambia
    await bd.como("admin", (c) => c.q("update insumos set precio_compra = precio_compra * 3 where restaurante_id = $1 and nombre = 'Carne molida especial'", [R]));
    const [snap2] = await bd.como("admin", (c) => c.q<{ snap_ganancia: string }>("select snap_ganancia from pedido_items where pedido_id = $1", [rappi.id]));
    expect(snap2.snap_ganancia).toBe(snap.snap_ganancia);

    // Caja chica y cierre
    await bd.como("cajero", (c) => c.q("select movimiento_caja($1, 'egreso', 20, 'Compra de gas')", [R]));
    const [{ cerrar_turno: cierre }] = await bd.como("cajero", (c) =>
      c.q<{ cerrar_turno: { medios: { codigo: string; esperado: string; contado: string | null }[]; ventas: string } }>(
        `select cerrar_turno($1, '{"efectivo": 150}')`,
        [R],
      ),
    );
    const efe = cierre.medios.find((m) => m.codigo === "efectivo")!;
    expect(Number(efe.esperado)).toBeCloseTo(150 - 20 + Number(total), 2);
    expect(Number(cierre.ventas)).toBeCloseTo(Number(total) + rappi.total, 2);

    // Inicio con datos reales
    const [{ resumen_ventas: rv }] = await bd.como("admin", (c) =>
      c.q<{ resumen_ventas: { pedidos: number; platos: number; ingresos: string; top: { nombre: string }[]; caja: unknown } }>(
        "select resumen_ventas($1, current_date - 2, current_date + 1)",
        [R],
      ),
    );
    expect(rv.pedidos).toBe(2);
    expect(Number(rv.platos)).toBe(3);
    expect(rv.top[0].nombre).toBe(plato.nombre);
    expect(rv.caja).toBeNull();
    const [{ resumen_ventas: nada }] = await bd.como("cajero", (c) => c.q<{ resumen_ventas: unknown }>("select resumen_ventas($1, current_date - 2, current_date + 1)", [R]));
    expect(nada).toBeNull();
  });

  it("agotado bloquea; anular exige motivo y, después de cobrar, PIN de admin; todo queda en bitácora", async () => {
    await bd.como("cajero", (c) => c.q("select abrir_turno($1, 0)", [R]));
    await bd.como("admin", (c) => c.q("update productos set agotado = true where id = $1", [plato.id]));
    const p = await bd.como("cajero", async (c) => {
      const [{ crear_pedido: x }] = await c.q<{ crear_pedido: { id: string } }>("select crear_pedido($1, $2)", [R, canal.salon]);
      return x.id;
    });
    expect(await fallaCon(bd.como("cajero", (c) => c.q("select agregar_item($1, $2, 1, $3)", [p, plato.id, mods])))).toMatch(/agotado/);
    await bd.como("admin", (c) => c.q("update productos set agotado = false where id = $1", [plato.id]));
    await bd.como("cajero", (c) => c.q("select agregar_item($1, $2, 1, $3)", [p, plato.id, mods]));
    const [{ total }] = await bd.como("cajero", (c) => c.q<{ total: string }>("select total from pedidos where id = $1", [p]));
    await bd.como("cajero", (c) => c.q(`select cobrar_pedido($1, jsonb_build_array(jsonb_build_object('medio','efectivo','monto',$2::numeric)))`, [p, total]));

    expect(await fallaCon(bd.como("cajero", (c) => c.q("select anular_pedido($1, '')", [p])))).toMatch(/motivo/);
    expect(await fallaCon(bd.como("cajero", (c) => c.q("select anular_pedido($1, 'Cliente se fue')", [p])))).toMatch(/PIN de un admin/);
    expect(await fallaCon(bd.como("cajero", (c) => c.q("select anular_pedido($1, 'Cliente se fue', '0000')", [p])))).toMatch(/no es de un admin/);
    const [{ estado }] = await bd.como("cajero", (c) => c.q<{ estado: string }>("select estado from pedidos where id = $1", [p]));
    expect(estado).toBe("cobrado");
    await bd.como("admin", (c) => c.q("select anular_pedido($1, 'Cliente se fue')", [p]));
    const log = await bd.como("admin", (c) =>
      c.q<{ accion: string; despues: { motivo?: string } }>("select accion, despues from bitacora where restaurante_id = $1 and accion in ('anular_pedido', 'abrir_caja', 'cerrar_caja', 'movimiento_caja') order by creado_en", [R]),
    );
    expect(log.map((l) => l.accion)).toEqual(expect.arrayContaining(["abrir_caja", "cerrar_caja", "movimiento_caja", "anular_pedido"]));
    expect(log.find((l) => l.accion === "anular_pedido" && l.despues.motivo === "Cliente se fue")).toBeTruthy();
  });
});
