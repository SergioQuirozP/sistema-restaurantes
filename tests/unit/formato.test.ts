import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { crearBDPrueba, type BDPrueba } from "./ayuda/bd";
import { aUnidadGrande, cantidadLegible, costoPorUnidadGrande, exacto, lineaReceta, pct, sol, unidadGrande } from "@/lib/formato";
import { RESTAURANTE_DEMO } from "@/lib/datos/usuarios-ejemplo";

describe("Números claros: un solo formato para todo", () => {
  it("dinero con 2 decimales y separador de miles", () => {
    expect(sol(1240.5)).toBe("S/ 1,240.50");
    expect(sol("0.505")).toBe("S/ 0.51");
    expect(sol(-3.2)).toBe("−S/ 3.20");
    expect(sol(null)).toBe("—");
  });

  it("costo en la unidad grande natural", () => {
    expect(costoPorUnidadGrande("0.002797", "g")).toBe("S/ 2.80 por kg");
    expect(costoPorUnidadGrande("0.007119", "ml")).toBe("S/ 7.12 por litro");
    expect(costoPorUnidadGrande("2.2", "und")).toBe("S/ 2.20 por unidad");
    expect(costoPorUnidadGrande("2.8", "kg")).toBe("S/ 2.80 por kg");
    expect(costoPorUnidadGrande("7.12", "l")).toBe("S/ 7.12 por litro");
    expect(unidadGrande("g")).toBe("kg");
  });

  it("si por kg o por litro sale menos de S/ 0.10, muestra hasta 3 decimales", () => {
    expect(costoPorUnidadGrande("0.0000456", "g")).toBe("S/ 0.046 por kg");
    expect(costoPorUnidadGrande("0.00009", "ml")).toBe("S/ 0.090 por litro");
    expect(costoPorUnidadGrande("0", "g")).toBe("S/ 0.00 por kg");
  });

  it("cantidades en la unidad más legible", () => {
    expect(cantidadLegible(10000, "ml")).toBe("10 litros");
    expect(cantidadLegible(2000, "g")).toBe("2 kg");
    expect(cantidadLegible("0.250", "kg")).toBe("250 g");
    expect(cantidadLegible("1.5", "kg")).toBe("1.5 kg");
    expect(cantidadLegible(1, "l")).toBe("1 litro");
    expect(cantidadLegible(20, "l")).toBe("20 litros");
    expect(cantidadLegible(3, "und")).toBe("3 unidades");
    expect(cantidadLegible(1, "und")).toBe("1 unidad");
    expect(cantidadLegible("50.000", "g")).toBe("50 g");
  });

  it("línea de receta: cantidad, nombre y costo", () => {
    expect(lineaReceta("50", "g", "crema de ají", "0.5125")).toBe("50 g de crema de ají · S/ 0.51");
  });

  it("porcentajes con 1 decimal", () => {
    expect(pct(35)).toBe("35.0 %");
    expect(pct("28.456")).toBe("28.5 %");
  });

  it("el valor exacto (tooltip) conserva 6 decimales", () => {
    expect(exacto("0.007119", "ml")).toBe("S/ 0.007119 por ml");
    expect(exacto("2.20000")).toBe("S/ 2.2");
  });
});

describe("Mostrar más claro no cambia ningún cálculo", () => {
  let bd: BDPrueba;
  beforeAll(async () => {
    bd = await crearBDPrueba();
  });
  afterAll(async () => {
    await bd.motor.cerrar();
  });

  it("el costo por kg/litro mostrado es el costo guardado × 1000, redondeado al céntimo", async () => {
    const insumos = await bd.como("admin", (c) =>
      c.q<{ costo_actual: string; unidad_uso: string }>("select costo_actual, unidad_uso from insumos where restaurante_id = $1", [RESTAURANTE_DEMO]),
    );
    expect(insumos.length).toBeGreaterThan(10);
    for (const i of insumos) {
      const grande = aUnidadGrande(i.costo_actual, i.unidad_uso);
      const factor = i.unidad_uso === "g" || i.unidad_uso === "ml" ? 1000 : i.unidad_uso === "oz" ? 1000 / 28.349523 : 1;
      expect(Math.abs(grande - Number(i.costo_actual) * factor)).toBeLessThan(1e-9);
      const texto = costoPorUnidadGrande(i.costo_actual, i.unidad_uso);
      const decimales = grande !== 0 && grande < 0.1 ? 3 : 2;
      expect(texto.startsWith(`S/ ${grande.toLocaleString("en-US", { minimumFractionDigits: decimales, maximumFractionDigits: decimales })} por `)).toBe(true);
    }
  });

  it("la función costeo() rápida da lo mismo que la vista v_costeo, al céntimo y más", async () => {
    const [rapido, vista] = await bd.como("admin", (c) =>
      Promise.all([
        c.q<Record<string, string | null>>("select producto_id, canal_id, precio, precio_neto, costo, margen, margen_pct, food_cost_pct from public.costeo($1) order by 1, 2", [RESTAURANTE_DEMO]),
        c.q<Record<string, string | null>>("select producto_id, canal_id, precio, precio_neto, costo, margen, margen_pct, food_cost_pct from v_costeo where restaurante_id = $1 order by 1, 2", [RESTAURANTE_DEMO]),
      ]),
    );
    expect(rapido.length).toBe(vista.length);
    expect(rapido.length).toBeGreaterThan(50);
    expect(rapido).toEqual(vista);
  });

  it("resumen_inicio: antes de vender, lo que te queda por plato es precio sin impuestos − insumos − comisiones", async () => {
    const [r] = await bd.como("admin", (c) =>
      c.q<{ r: { hay_ventas: boolean; platos: { producto: string; ganancia: number; mejor_canal: string; canales: { canal: string; precio_neto: number; costo: number; comision: number; ganancia: number }[] }[]; alertas: { productos: number } } }>(
        "select public.resumen_inicio($1, current_date, current_date) as r",
        [RESTAURANTE_DEMO],
      ),
    );
    expect(r.r.hay_ventas).toBe(false);
    expect(r.r.platos.length).toBeGreaterThan(10);
    expect(r.r.alertas.productos).toBeGreaterThan(10);
    for (const p of r.r.platos) {
      expect(p.ganancia).toBe(Math.max(...p.canales.map((x) => x.ganancia)));
      expect(p.canales[0].canal).toBe(p.mejor_canal);
      for (const x of p.canales) expect(Math.abs(x.precio_neto - x.costo - x.comision - x.ganancia)).toBeLessThan(0.000002);
    }
    const ordenado = r.r.platos.map((p) => p.ganancia);
    expect(ordenado).toEqual([...ordenado].sort((a, b) => b - a));
  });

  it("resumen_inicio no muestra plata a quien no ve el costeo", async () => {
    const [r] = await bd.como("mozo1", (c) => c.q<{ r: { platos: unknown[] } }>("select public.resumen_inicio($1, current_date, current_date) as r", [RESTAURANTE_DEMO]));
    expect(r.r.platos).toHaveLength(0);
  });

  it("costeo() no entrega nada a quien no es admin ni soporte", async () => {
    const filas = await bd.como("mozo1", (c) => c.q("select * from public.costeo($1)", [RESTAURANTE_DEMO]));
    expect(filas).toHaveLength(0);
  });
});
