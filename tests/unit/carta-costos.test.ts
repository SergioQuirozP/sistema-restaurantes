import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { crearBDPrueba, fallaCon, type BDPrueba } from "./ayuda/bd";
import { RESTAURANTE_DEMO } from "@/lib/datos/usuarios-ejemplo";

interface FilaReal {
  producto_id: string;
  producto: string;
  canal_codigo: string;
  precio: string | null;
  precio_neto: string | null;
  impuesto: string | null;
  costo_receta: string;
  costo_empaque: string;
  comision_canal: string;
  comision_medio: string;
  ganancia: string | null;
  margen_pct: string | null;
  semaforo: string;
}

describe("Carta y Costos: costeo real con empaques", () => {
  let bd: BDPrueba;
  beforeAll(async () => {
    bd = await crearBDPrueba();
  }, 120_000);
  afterAll(async () => {
    await bd.motor.cerrar();
  });

  it("los impuestos y la receta no cambian: costeo_real parte de costeo()", async () => {
    const [real, base] = await bd.como("admin", (c) =>
      Promise.all([
        c.q<FilaReal>("select * from costeo_real($1)", [RESTAURANTE_DEMO]),
        c.q<{ producto_id: string; canal_codigo: string; precio_neto: string; costo: string; margen: string }>("select * from costeo($1)", [RESTAURANTE_DEMO]),
      ]),
    );
    expect(real.length).toBe(base.length);
    const mapa = new Map(base.map((b) => [`${b.producto_id}|${b.canal_codigo}`, b]));
    for (const r of real) {
      const b = mapa.get(`${r.producto_id}|${r.canal_codigo}`)!;
      expect(r.precio_neto).toBe(b.precio_neto);
      expect(r.costo_receta).toBe(b.costo);
      if (r.precio !== null) {
        // ganancia real = margen de siempre − empaques del canal
        expect(Number(r.ganancia)).toBeCloseTo(Number(b.margen) - Number(r.costo_empaque), 6);
        expect(Number(r.impuesto)).toBeCloseTo(Number(r.precio) - Number(r.precio_neto), 6);
      }
    }
  });

  it("en Salón no hay empaques; en Rappi sí, y bajan la ganancia", async () => {
    const filas = await bd.como("admin", (c) =>
      c.q<FilaReal>("select * from costeo_real($1) where producto = 'Hamburguesa clásica'", [RESTAURANTE_DEMO]),
    );
    const salon = filas.find((f) => f.canal_codigo === "salon")!;
    const rappi = filas.find((f) => f.canal_codigo === "rappi")!;
    expect(Number(salon.costo_empaque)).toBe(0);
    expect(Number(rappi.costo_empaque)).toBeGreaterThan(0);
    // caja + bolsa + 2 servilletas, sin el IGV de compra (crédito fiscal 18 %)
    expect(Number(rappi.costo_empaque)).toBeCloseTo((0.38 + 0.22 + 2 * 0.018) / 1.18, 4);
  });

  it("el semáforo mira la ganancia real, no el food cost", async () => {
    const filas = await bd.como("admin", (c) => c.q<FilaReal>("select * from costeo_real($1)", [RESTAURANTE_DEMO]));
    for (const f of filas) {
      if (f.precio === null) {
        expect(f.semaforo).toBe("sin_precio");
        continue;
      }
      const m = Number(f.margen_pct);
      if (Number(f.ganancia) <= 0 || m < 25) expect(f.semaforo).toBe("rojo");
      else if (m < 40) expect(f.semaforo).toBe("ambar");
      else expect(f.semaforo).toBe("verde");
    }
  });

  it("solo admin y soporte ven el costeo real", async () => {
    for (const rol of ["cajero", "mozo1", "cocina"]) {
      const filas = await bd.como(rol, (c) => c.q("select * from costeo_real($1)", [RESTAURANTE_DEMO]));
      expect(filas.length).toBe(0);
    }
  });

  it("la bitácora nombra el plato y el ingrediente de una receta", async () => {
    const [fila] = await bd.como("admin", (c) =>
      c.q<{ ctx: Record<string, string> }>(
        "select contexto_bitacora('producto_items', pi.id) as ctx from producto_items pi join productos p on p.id = pi.producto_id where p.nombre = 'Hamburguesa clásica' limit 1",
      ),
    );
    expect(fila.ctx.producto).toBe("Hamburguesa clásica");
    expect(typeof fila.ctx.componente).toBe("string");
  });

  it("si un insumo sube más que el umbral, avisa con los platos que lo usan", async () => {
    const [vacio] = await bd.como("admin", (c) => c.q<{ a: unknown[] }>("select alertas_subida_insumos($1) as a", [RESTAURANTE_DEMO]));
    expect(vacio.a).toEqual([]);
    await bd.como("admin", (c) => c.q("update insumos set precio_compra = precio_compra * 3 where restaurante_id = $1 and nombre = 'Pan de hamburguesa'", [RESTAURANTE_DEMO]));
    const [r] = await bd.como("admin", (c) =>
      c.q<{ a: { insumo: string; subida_pct: string; platos: { producto: string; rojo: boolean }[] }[] }>("select alertas_subida_insumos($1) as a", [RESTAURANTE_DEMO]),
    );
    expect(r.a.length).toBe(1);
    expect(r.a[0].insumo).toBe("Pan de hamburguesa");
    expect(Number(r.a[0].subida_pct)).toBeCloseTo(200, 0);
    expect(r.a[0].platos.some((p) => p.producto === "Hamburguesa clásica")).toBe(true);
    const [cajero] = await bd.como("cajero", (c) => c.q<{ a: unknown[] }>("select alertas_subida_insumos($1) as a", [RESTAURANTE_DEMO]));
    expect(cajero.a).toEqual([]);
  });

  it("borrar datos de ejemplo: solo el admin, y deja el local listo para empezar", async () => {
    expect(await fallaCon(bd.como("cajero", (c) => c.q("select borrar_datos_ejemplo($1)", [RESTAURANTE_DEMO])))).toMatch(/Solo el admin/);
    const [antes] = await bd.como("admin", (c) => c.q<{ hay: boolean }>("select hay_datos_ejemplo($1) as hay", [RESTAURANTE_DEMO]));
    expect(antes.hay).toBe(true);
    await bd.como("admin", (c) => c.q("select borrar_datos_ejemplo($1)", [RESTAURANTE_DEMO]));
    const [despues] = await bd.como("admin", (c) =>
      c.q<{ hay: boolean; platos: string; canales: string; personas: string }>(
        `select hay_datos_ejemplo($1) as hay,
                (select count(*) from productos where restaurante_id = $1) as platos,
                (select count(*) from canales where restaurante_id = $1) as canales,
                (select count(*) from usuarios_restaurante where restaurante_id = $1) as personas`,
        [RESTAURANTE_DEMO],
      ),
    );
    expect(despues.hay).toBe(false);
    expect(Number(despues.platos)).toBe(0);
    expect(Number(despues.canales)).toBeGreaterThan(0);
    expect(Number(despues.personas)).toBeGreaterThan(0);
  });
});
