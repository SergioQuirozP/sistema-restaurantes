import { beforeAll, afterAll, describe, expect, it } from "vitest";
import { crearBDPrueba, fallaCon, type BDPrueba } from "./ayuda/bd";
import { RESTAURANTE_DEMO, RESTAURANTE_DEMO_2 } from "@/lib/datos/usuarios-ejemplo";

let bd: BDPrueba;
beforeAll(async () => {
  bd = await crearBDPrueba();
});
afterAll(async () => {
  await bd.motor.cerrar();
});

describe("Bloque A · aislamiento entre restaurantes", () => {
  it("el admin del restaurante 2 no lee nada del restaurante 1", async () => {
    const tablas = ["restaurantes", "usuarios_restaurante", "canales", "insumos", "productos", "producto_precios", "bitacora", "mesas", "tasas_impuesto", "gastos_fijos"];
    for (const t of tablas) {
      const col = t === "restaurantes" ? "id" : "restaurante_id";
      const filas = await bd.como("admin2", (c) => c.q<{ n: string }>(`select count(*) as n from ${t} where ${col} = $1`, [RESTAURANTE_DEMO]));
      expect(Number(filas[0].n), `tabla ${t}`).toBe(0);
    }
    const costeo = await bd.como("admin2", (c) => c.q("select * from v_costeo where restaurante_id = $1", [RESTAURANTE_DEMO]));
    expect(costeo).toHaveLength(0);
  });

  it("el admin del restaurante 2 no puede escribir en el restaurante 1", async () => {
    const msg = await fallaCon(
      bd.como("admin2", (c) =>
        c.q("insert into categorias_carta (restaurante_id, nombre) values ($1, 'Intrusa')", [RESTAURANTE_DEMO]),
      ),
    );
    expect(msg).toMatch(/row-level security/i);
    const editadas = await bd.como("admin2", (c) =>
      c.q("update productos set nombre = 'Hackeado' where restaurante_id = $1 returning id", [RESTAURANTE_DEMO]),
    );
    expect(editadas).toHaveLength(0);
  });

  it("no se puede referenciar un insumo de otro restaurante (llaves compuestas)", async () => {
    const [insumo] = await bd.sistema((c) => c.q<{ id: string }>("select id from insumos where restaurante_id = $1 limit 1", [RESTAURANTE_DEMO]));
    await bd.sistema((c) => c.q("insert into categorias_carta (restaurante_id, nombre) values ($1, 'Cafés')", [RESTAURANTE_DEMO_2]));
    const msg = await fallaCon(
      bd.como("admin2", async (c) => {
        const [cat] = await c.q<{ id: string }>("select id from categorias_carta where restaurante_id = $1", [RESTAURANTE_DEMO_2]);
        const [p] = await c.q<{ id: string }>(
          "insert into productos (restaurante_id, nombre, categoria_id) values ($1, 'Café', $2) returning id",
          [RESTAURANTE_DEMO_2, cat.id],
        );
        await c.q("insert into producto_items (restaurante_id, producto_id, insumo_id, cantidad, unidad) values ($1, $2, $3, 10, 'g')", [
          RESTAURANTE_DEMO_2,
          p.id,
          insumo.id,
        ]);
      }),
    );
    expect(msg).toMatch(/foreign key|llave|violates/i);
  });

  it("soporte de Luvio ve los dos restaurantes", async () => {
    const filas = await bd.como("soporte", (c) => c.q<{ id: string }>("select id from restaurantes order by nombre"));
    expect(filas.map((f) => f.id).sort()).toEqual([RESTAURANTE_DEMO, RESTAURANTE_DEMO_2].sort());
  });
});

describe("Bloque A · un mozo no cambia precios ni ve la configuración", () => {
  it("no puede cambiar precios llamando directo a la base", async () => {
    const [precio] = await bd.sistema((c) => c.q<{ id: string; producto_id: string; canal_id: string }>("select id, producto_id, canal_id from producto_precios where restaurante_id = $1 limit 1", [RESTAURANTE_DEMO]));
    const editadas = await bd.como("mozo1", (c) => c.q("update producto_precios set precio = 1 where id = $1 returning id", [precio.id]));
    expect(editadas).toHaveLength(0);
    const msg = await fallaCon(bd.como("mozo1", (c) => c.q("select cambiar_precio($1, $2, 1)", [precio.producto_id, precio.canal_id])));
    expect(msg).toMatch(/Solo el admin o el soporte/);
    const msg2 = await fallaCon(
      bd.como("mozo1", (c) =>
        c.q("insert into producto_precios (restaurante_id, producto_id, canal_id, precio, vigente_desde) values ($1, $2, $3, 1, '2030-01-01')", [
          RESTAURANTE_DEMO,
          precio.producto_id,
          precio.canal_id,
        ]),
      ),
    );
    expect(msg2).toMatch(/row-level security/i);
  });

  it("no puede leer impuestos, bitácora, costeo, insumos ni gastos fijos", async () => {
    for (const t of ["tasas_impuesto", "bitacora", "insumos", "gastos_fijos", "historial_costos", "producto_items"]) {
      const filas = await bd.como("mozo1", (c) => c.q<{ n: string }>(`select count(*) as n from ${t}`));
      expect(Number(filas[0].n), `tabla ${t}`).toBe(0);
    }
    const costeo = await bd.como("mozo1", (c) => c.q("select * from v_costeo"));
    expect(costeo).toHaveLength(0);
  });

  it("no puede editar la configuración (canales, umbrales, restaurante, usuarios)", async () => {
    expect(await bd.como("mozo1", (c) => c.q("update canales set comision_pct = 0 returning id"))).toHaveLength(0);
    expect(await bd.como("mozo1", (c) => c.q("update umbrales set food_cost_max_pct = 99 returning id"))).toHaveLength(0);
    expect(await bd.como("mozo1", (c) => c.q("update restaurantes set nombre = 'X' returning id"))).toHaveLength(0);
    expect(await bd.como("mozo1", (c) => c.q("update usuarios_restaurante set rol = 'admin' returning id"))).toHaveLength(0);
  });

  it("nadie puede leer el hash del PIN", async () => {
    const msg = await fallaCon(bd.como("admin", (c) => c.q("select pin_hash from usuarios_restaurante")));
    expect(msg).toMatch(/permission denied/i);
  });

  it("nadie borra con DELETE las tablas de negocio", async () => {
    const msg = await fallaCon(bd.como("admin", (c) => c.q("delete from productos")));
    expect(msg).toMatch(/permission denied/i);
  });
});

describe("Bloque A · bitácora", () => {
  it("no se puede modificar ni borrar, ni siquiera el admin ni el dueño de la base", async () => {
    expect(await fallaCon(bd.como("admin", (c) => c.q("update bitacora set accion = 'x'")))).toMatch(/permission denied/i);
    expect(await fallaCon(bd.como("admin", (c) => c.q("delete from bitacora")))).toMatch(/permission denied/i);
    expect(await fallaCon(bd.como("soporte", (c) => c.q("insert into bitacora (accion) values ('falsa')")))).toMatch(/permission denied/i);
    expect(await fallaCon(bd.sistema((c) => c.q("update bitacora set accion = 'x'")))).toMatch(/no se puede modificar/);
    expect(await fallaCon(bd.sistema((c) => c.q("delete from bitacora")))).toMatch(/no se puede modificar/);
    expect(await fallaCon(bd.sistema((c) => c.q("truncate bitacora")))).toMatch(/no se puede modificar/);
  });

  it("cada cambio de configuración queda con usuario, rol, antes, después y motivo", async () => {
    await bd.como("admin", (c) => c.q("update umbrales set food_cost_max_pct = 32 where restaurante_id = $1", [RESTAURANTE_DEMO]), "Nuevo objetivo del dueño");
    const [b] = await bd.como("admin", (c) =>
      c.q<{ usuario_nombre: string; rol: string; antes: Record<string, unknown>; despues: Record<string, unknown>; motivo: string }>(
        "select usuario_nombre, rol, antes, despues, motivo from bitacora where tabla = 'umbrales' and accion = 'editar' order by creado_en desc limit 1",
      ),
    );
    expect(b.usuario_nombre).toBe("Rosa Chávez");
    expect(b.rol).toBe("admin");
    expect(b.antes.food_cost_max_pct).toBe(35);
    expect(b.despues.food_cost_max_pct).toBe(32);
    expect(b.motivo).toBe("Nuevo objetivo del dueño");
  });
});

describe("Bloque A · PIN", () => {
  it("se bloquea al quinto intento fallido por 5 minutos", async () => {
    const ur = await bd.urId("mozo2");
    for (let i = 1; i <= 4; i++) {
      const [r] = await bd.como("cajero", (c) => c.q<{ r: { ok: boolean; motivo: string; intentos_restantes: number } }>("select verificar_pin($1, '0000') as r", [ur]));
      expect(r.r.ok).toBe(false);
      expect(r.r.motivo).toBe("incorrecto");
      expect(r.r.intentos_restantes).toBe(5 - i);
    }
    const [quinto] = await bd.como("cajero", (c) => c.q<{ r: { ok: boolean; motivo: string } }>("select verificar_pin($1, '0000') as r", [ur]));
    expect(quinto.r).toMatchObject({ ok: false, motivo: "bloqueado" });
    // Aun con el PIN correcto, sigue bloqueado
    const [correcto] = await bd.como("cajero", (c) => c.q<{ r: { ok: boolean; motivo: string } }>("select verificar_pin($1, '4444') as r", [ur]));
    expect(correcto.r).toMatchObject({ ok: false, motivo: "bloqueado" });
    // Pasados 5 minutos vuelve a funcionar
    await bd.sistema((c) => c.q("update usuarios_restaurante set bloqueado_hasta = now() - interval '1 second' where id = $1", [ur]));
    const [luego] = await bd.como("cajero", (c) => c.q<{ r: { ok: boolean; nombre: string } }>("select verificar_pin($1, '4444') as r", [ur]));
    expect(luego.r).toMatchObject({ ok: true, nombre: "Jorge Puicón" });
  });

  it("un PIN correcto identifica a la persona", async () => {
    const ur = await bd.urId("admin");
    const [r] = await bd.como("cajero", (c) => c.q<{ r: { ok: boolean; rol: string } }>("select verificar_pin($1, '1111') as r", [ur]));
    expect(r.r).toMatchObject({ ok: true, rol: "admin" });
  });

  it("no se puede verificar el PIN de alguien de otro restaurante", async () => {
    const ur = await bd.urId("admin2", RESTAURANTE_DEMO_2);
    const [r] = await bd.como("cajero", (c) => c.q<{ r: { ok: boolean; motivo: string } }>("select verificar_pin($1, '1212') as r", [ur]));
    expect(r.r).toMatchObject({ ok: false, motivo: "no_encontrado" });
  });

  it("el PIN debe tener 4 dígitos y solo admin o la misma persona lo cambian", async () => {
    const ur = await bd.urId("mozo1");
    expect(await fallaCon(bd.como("admin", (c) => c.q("select establecer_pin($1, '12a4')", [ur])))).toMatch(/4 dígitos/);
    expect(await fallaCon(bd.como("cajero", (c) => c.q("select establecer_pin($1, '1234')", [ur])))).toMatch(/No tienes permiso/);
    await bd.como("mozo1", (c) => c.q("select establecer_pin($1, '3434')", [ur]));
    const [r] = await bd.como("cajero", (c) => c.q<{ r: { ok: boolean } }>("select verificar_pin($1, '3434') as r", [ur]));
    expect(r.r.ok).toBe(true);
  });
});

describe("Bloque A · autorización del admin", () => {
  it("acepta el PIN de un admin y devuelve quién autorizó", async () => {
    const [r] = await bd.como("cajero", (c) =>
      c.q<{ r: { ok: boolean; nombre: string } }>("select autorizar_admin($1, '1111', 'Descuento de prueba') as r", [RESTAURANTE_DEMO]),
    );
    expect(r.r).toMatchObject({ ok: true, nombre: "Rosa Chávez" });
    const [b] = await bd.como("admin", (c) =>
      c.q<{ despues: { autorizado_por: string; accion: string } }>("select despues from bitacora where accion = 'autorizacion_admin' order by creado_en desc limit 1"),
    );
    expect(b.despues).toMatchObject({ autorizado_por: "Rosa Chávez", accion: "Descuento de prueba" });
  });

  it("rechaza un PIN que no es de un admin (cajero, mozo, soporte)", async () => {
    for (const pin of ["2222", "3333", "9999"]) {
      const [r] = await bd.como("cajero", (c) => c.q<{ r: { ok: boolean; motivo: string } }>("select autorizar_admin($1, $2) as r", [RESTAURANTE_DEMO, pin]));
      expect(r.r.ok).toBe(false);
      expect(r.r.motivo).toBe("no_es_admin");
    }
    // un acierto reinicia el contador
    const [ok] = await bd.como("cajero", (c) => c.q<{ r: { ok: boolean } }>("select autorizar_admin($1, '1111') as r", [RESTAURANTE_DEMO]));
    expect(ok.r.ok).toBe(true);
  });

  it("rechaza el PIN del admin de otro restaurante", async () => {
    const [r] = await bd.como("cajero", (c) => c.q<{ r: { ok: boolean } }>("select autorizar_admin($1, '1212') as r", [RESTAURANTE_DEMO]));
    expect(r.r.ok).toBe(false);
  });
});
