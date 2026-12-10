import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { crearBDPrueba, fallaCon, type BDPrueba } from "./ayuda/bd";
import { cargarDatosCosteo } from "@/lib/calculos/cargar";
import { calcularCanal, costoProducto, costoUso, dec } from "@/lib/calculos/costeo";
import { RESTAURANTE_DEMO } from "@/lib/datos/usuarios-ejemplo";
import type { Consultor } from "@/lib/db/motor";

let bd: BDPrueba;
beforeAll(async () => {
  bd = await crearBDPrueba();
});
afterAll(async () => {
  await bd.motor.cerrar();
});

interface FilaCosteo {
  producto_id: string;
  producto: string;
  canal_id: string;
  canal: string;
  tasa_total_pct: string;
  precio: string | null;
  precio_neto: string | null;
  costo: string;
  comision_canal: string | null;
  comision_medio: string | null;
  margen: string | null;
  margen_pct: string | null;
  food_cost_pct: string | null;
  food_cost_max_pct: string;
  sobre_umbral: boolean;
}

const id = async (c: Consultor, tabla: string, nombre: string) =>
  (await c.q<{ id: string }>(`select id from ${tabla} where restaurante_id = $1 and nombre = $2`, [RESTAURANTE_DEMO, nombre]))[0].id;

/** Compara cada fila de v_costeo (SQL) con el cálculo en TypeScript, al céntimo y más. */
async function compararSqlConTs(): Promise<number> {
  return bd.como("admin", async (c) => {
    const filas = await c.q<FilaCosteo>("select * from v_costeo where restaurante_id = $1", [RESTAURANTE_DEMO]);
    const datos = await cargarDatosCosteo(c, RESTAURANTE_DEMO);
    const canales = await c.q<{ id: string; comision_pct: string; comision_fija: string; medio_pct: string }>(
      `select ch.id, ch.comision_pct, ch.comision_fija, coalesce(mp.comision_pct, 0) as medio_pct
       from canales ch left join medios_pago mp on mp.id = ch.medio_pago_referencia_id where ch.restaurante_id = $1`,
      [RESTAURANTE_DEMO],
    );
    const porCanal = new Map(canales.map((x) => [x.id, x]));
    let comparadas = 0;
    for (const f of filas) {
      const costoTs = costoProducto(datos, f.producto_id);
      expect(costoTs.toFixed(6), `costo ${f.producto}`).toBe(dec(f.costo).toFixed(6));
      if (f.precio == null) continue;
      const ch = porCanal.get(f.canal_id)!;
      const r = calcularCanal({
        precio: f.precio,
        costo: costoTs,
        tasaTotalPct: f.tasa_total_pct,
        comisionCanalPct: ch.comision_pct,
        comisionCanalFija: ch.comision_fija,
        comisionMedioPct: ch.medio_pct,
        foodCostMaxPct: f.food_cost_max_pct,
      });
      const etiqueta = `${f.producto} · ${f.canal}`;
      expect(r.precioNeto.toFixed(6), `neto ${etiqueta}`).toBe(dec(f.precio_neto).toFixed(6));
      expect(r.comisionCanal.toFixed(6), `comisión canal ${etiqueta}`).toBe(dec(f.comision_canal).toFixed(6));
      expect(r.comisionMedio.toFixed(6), `comisión medio ${etiqueta}`).toBe(dec(f.comision_medio).toFixed(6));
      expect(r.margen.toFixed(6), `margen ${etiqueta}`).toBe(dec(f.margen).toFixed(6));
      expect(r.margenPct?.toFixed(2), `margen % ${etiqueta}`).toBe(dec(f.margen_pct).toFixed(2));
      expect(r.foodCostPct?.toFixed(2), `food cost ${etiqueta}`).toBe(dec(f.food_cost_pct).toFixed(2));
      expect(r.sobreUmbral, `semáforo ${etiqueta}`).toBe(f.sobre_umbral);
      comparadas++;
    }
    return comparadas;
  });
}

describe("Bloque B · costeo", () => {
  it("ejemplo obligatorio: papa 50 kg a S/ 75 con rendimiento 80 % cuesta S/ 0.001875 por gramo", async () => {
    const [papa] = await bd.como("admin", (c) =>
      c.q<{ costo_actual: string }>("select costo_actual from insumos where restaurante_id = $1 and nombre = 'Papa blanca para freír'", [
        RESTAURANTE_DEMO,
      ]),
    );
    expect(papa.costo_actual).toBe("0.001875");
    const ts = costoUso({
      precio: 75,
      cantidad: 50,
      factor: 1000,
      rendimientoPct: 80,
      precioIncluyeIgv: false,
      usaCreditoFiscal: false,
      igvComprasPct: 18,
    });
    expect(ts.toFixed(6)).toBe("0.001875");
  });

  it("el cálculo en SQL y en TypeScript coincide en todos los productos y canales", async () => {
    const n = await compararSqlConTs();
    expect(n).toBeGreaterThan(100);
  });

  it("si cambia el costo de un insumo, cambia el costo de todo lo que lo usa (también por sub-recetas)", async () => {
    const antes = await bd.como("admin", (c) =>
      c.q<{ costo: string }>("select distinct costo from v_costeo where restaurante_id = $1 and producto = 'Broaster 1/4'", [RESTAURANTE_DEMO]),
    );
    // Ajo pelado está dentro de "Aderezo para broaster", que está dentro de "Pollo broaster marinado" (2 niveles).
    await bd.como(
      "admin",
      (c) => c.q("update insumos set precio_compra = precio_compra * 3 where restaurante_id = $1 and nombre = 'Ajo pelado'", [RESTAURANTE_DEMO]),
      "Subió el ajo en el mercado",
    );
    const despues = await bd.como("admin", (c) =>
      c.q<{ costo: string }>("select distinct costo from v_costeo where restaurante_id = $1 and producto = 'Broaster 1/4'", [RESTAURANTE_DEMO]),
    );
    expect(antes).toHaveLength(1);
    expect(despues).toHaveLength(1);
    expect(dec(despues[0].costo).gt(dec(antes[0].costo))).toBe(true);

    const historial = await bd.como("admin", (c) =>
      c.q<{ origen: string }>(
        `select h.origen from historial_costos h join insumos i on i.id = h.insumo_id
         where i.restaurante_id = $1 and i.nombre = 'Ajo pelado' order by h.fecha`,
        [RESTAURANTE_DEMO],
      ),
    );
    expect(historial.length).toBeGreaterThanOrEqual(2);
    expect(historial.at(-1)?.origen).toBe("manual");

    // Y SQL sigue igual a TypeScript después del cambio.
    await compararSqlConTs();
  });

  it("rechaza que una sub-receta se contenga a sí misma (ciclo)", async () => {
    const msg = await fallaCon(
      bd.como("admin", async (c) => {
        const aderezo = await id(c, "subrecetas", "Aderezo para broaster");
        const pollo = await id(c, "subrecetas", "Pollo broaster marinado");
        await c.q(
          "insert into subreceta_items (restaurante_id, subreceta_id, subreceta_hija_id, cantidad, unidad) values ($1, $2, $3, 1, 'und')",
          [RESTAURANTE_DEMO, aderezo, pollo],
        );
      }),
    );
    expect(msg).toMatch(/no puede contenerse a sí misma/);
  });

  it("rechaza una sub-receta dentro de sí misma directamente", async () => {
    const msg = await fallaCon(
      bd.como("admin", async (c) => {
        const salsa = await id(c, "subrecetas", "Salsa de la casa");
        const [s] = await c.q<{ rendimiento_unidad: string }>("select rendimiento_unidad from subrecetas where id = $1", [salsa]);
        await c.q(
          "insert into subreceta_items (restaurante_id, subreceta_id, subreceta_hija_id, cantidad, unidad) values ($1, $2, $2, 1, $3)",
          [RESTAURANTE_DEMO, salsa, s.rendimiento_unidad],
        );
      }),
    );
    expect(msg).toMatch(/no puede contenerse|check|subreceta/i);
  });

  it("no permite más de 3 niveles de sub-recetas", async () => {
    const msg = await fallaCon(
      bd.como("admin", async (c) => {
        const crear = async (nombre: string) =>
          (
            await c.q<{ id: string }>(
              "insert into subrecetas (restaurante_id, nombre, rendimiento_cantidad, rendimiento_unidad) values ($1, $2, 1, 'kg') returning id",
              [RESTAURANTE_DEMO, nombre],
            )
          )[0].id;
        const a = await crear("Nivel A");
        const b = await crear("Nivel B");
        const cc = await crear("Nivel C");
        const d = await crear("Nivel D");
        const meter = (padre: string, hija: string) =>
          c.q("insert into subreceta_items (restaurante_id, subreceta_id, subreceta_hija_id, cantidad, unidad) values ($1, $2, $3, 100, 'g')", [
            RESTAURANTE_DEMO,
            padre,
            hija,
          ]);
        await meter(a, b);
        await meter(b, cc);
        await meter(cc, d); // 4 niveles: A > B > C > D
      }),
    );
    expect(msg).toMatch(/máximo 3 niveles/);
  });

  it("avisa en español si la unidad no se puede convertir", async () => {
    const msg = await fallaCon(
      bd.como("admin", async (c) => {
        const salsa = await id(c, "subrecetas", "Salsa de la casa");
        const aceite = await id(c, "insumos", "Aceite vegetal");
        await c.q("insert into subreceta_items (restaurante_id, subreceta_id, insumo_id, cantidad, unidad) values ($1, $2, $3, 10, 'g')", [
          RESTAURANTE_DEMO,
          salsa,
          aceite,
        ]);
      }),
    );
    expect(msg).toBe('La unidad "g" no se puede convertir a "ml" (unidad de "Aceite vegetal").');
  });

  it("un cambio de precio queda en la bitácora con quién, antes, después y motivo", async () => {
    const { producto, canal } = await bd.como("admin", async (c) => ({
      producto: await id(c, "productos", "Hamburguesa clásica"),
      canal: (await c.q<{ id: string }>("select id from canales where restaurante_id = $1 and codigo = 'rappi'", [RESTAURANTE_DEMO]))[0].id,
    }));
    const [antes] = await bd.como("admin", (c) =>
      c.q<{ precio: string }>("select precio from producto_precios where producto_id = $1 and canal_id = $2 and vigente_hasta is null", [
        producto,
        canal,
      ]),
    );
    await bd.como("admin", (c) => c.q("select cambiar_precio($1, $2, $3)", [producto, canal, "19.90"]), "Rappi subió su comisión");

    const [vigente] = await bd.como("admin", (c) =>
      c.q<{ precio: string }>("select precio from producto_precios where producto_id = $1 and canal_id = $2 and vigente_hasta is null", [
        producto,
        canal,
      ]),
    );
    expect(vigente.precio).toBe("19.90");

    const [b] = await bd.como("admin", (c) =>
      c.q<{ usuario_nombre: string; rol: string; antes: { precio: number }; despues: { precio: number; canal: string; producto: string }; motivo: string }>(
        "select * from bitacora where restaurante_id = $1 and accion = 'cambio_precio' order by creado_en desc limit 1",
        [RESTAURANTE_DEMO],
      ),
    );
    expect(b.usuario_nombre).toBe("Rosa Chávez");
    expect(b.rol).toBe("admin");
    expect(Number(b.antes.precio)).toBe(Number(antes.precio));
    expect(Number(b.despues.precio)).toBe(19.9);
    expect(b.despues.producto).toBe("Hamburguesa clásica");
    expect(b.despues.canal).toMatch(/Rappi/);
    expect(b.motivo).toBe("Rappi subió su comisión");
  });

  it("el cajero no puede cambiar precios ni recetas", async () => {
    const msg = await fallaCon(
      bd.como("cajero", async (c) => {
        const [p] = await c.q<{ id: string }>("select id from productos where restaurante_id = $1 limit 1", [RESTAURANTE_DEMO]);
        const [ch] = await c.q<{ id: string }>("select id from canales where restaurante_id = $1 limit 1", [RESTAURANTE_DEMO]);
        await c.q("select cambiar_precio($1, $2, 1)", [p.id, ch.id]);
      }),
    );
    expect(msg).toMatch(/Solo el admin o el soporte/);
    const editadas = await bd.como("cajero", (c) =>
      c.q("update producto_items set cantidad = cantidad * 2 where restaurante_id = $1 returning id", [RESTAURANTE_DEMO]),
    );
    expect(editadas).toHaveLength(0);
  });
});
