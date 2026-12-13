import { describe, expect, it } from "vitest";
import { clasificarCarta, estadoResultados, mapaCalor, normalizarResultados, textoHora, vecesPorDia } from "@/lib/analisis";

describe("estado de resultados y punto de equilibrio", () => {
  const r = normalizarResultados({ ventas: "10000", impuestos: "1000", insumos: "3000", empaques: "200", comisiones: "800", ganancia: "5000", pedidos: 300, dias_con_venta: 10 });
  const gastos = [{ categoria: "alquiler", descripcion: null, monto: 3000 }, { categoria: "planilla", descripcion: null, monto: 9000 }];
  const e = estadoResultados(r, gastos, 10, 30);

  it("descuenta los gastos fijos solo por los días que van del mes", () => {
    expect(e.gastosMes).toBe(12000);
    expect(e.gastosAlDia).toBe(4000);
    expect(e.resultado).toBe(1000);
  });
  it("calcula cuánto hay que vender para no perder", () => {
    expect(e.margenContribucion).toBe(0.5);
    expect(e.equilibrioMes).toBe(24000);
    expect(e.equilibrioDia).toBe(800);
    expect(e.ventaPromedioDia).toBe(1000);
    expect(e.proyeccionResultado).toBe(3000);
  });
  it("sin ganancia en los platos no hay punto de equilibrio", () => {
    const sin = estadoResultados({ ...r, ganancia: -10 }, gastos, 10, 30);
    expect(sin.equilibrioMes).toBeNull();
    expect(estadoResultados(normalizarResultados(null), gastos, 10, 30).margenContribucion).toBeNull();
  });
});

describe("ventas por día y hora", () => {
  it("cuenta cada día de la semana en 4 semanas", () => {
    expect(vecesPorDia("2026-11-15", "2026-12-12").slice(1)).toEqual([4, 4, 4, 4, 4, 4, 4]);
  });
  it("promedia por día y encuentra la mejor hora y el día más flojo", () => {
    const m = mapaCalor(
      [
        { dow: 6, hora: 20, ventas: 1200, pedidos: 30 },
        { dow: 2, hora: 13, ventas: 200, pedidos: 8 },
        { dow: 5, hora: 13, ventas: 400, pedidos: 10 },
      ],
      "2026-11-15",
      "2026-12-12",
    );
    expect(m.horas).toEqual([13, 14, 15, 16, 17, 18, 19, 20]);
    expect(m.mejor).toEqual({ dia: "Sábado", hora: 20, promedio: 300 });
    expect(m.peorDia?.dia).toBe("Martes");
    expect(textoHora(20)).toBe("8 p. m.");
    expect(textoHora(12)).toBe("12 p. m.");
  });
});

describe("ingeniería de menú", () => {
  it("separa estrellas, caballitos, joyas y platos para revisar", () => {
    const p = (id: string, cantidad: number, ganancia: number) => ({ producto_id: id, nombre: id, categoria: "x", cantidad, ingresos: 0, ganancia });
    const c = clasificarCarta([p("estrella", 100, 1000), p("caballito", 100, 200), p("joya", 10, 150), p("revisar", 5, 10), p("nuevo", 0, 0)], new Map([["nuevo", 2]]));
    const g = Object.fromEntries(c.platos.map((x) => [x.producto_id, x.grupo]));
    expect(g).toEqual({ estrella: "estrella", caballito: "caballito", joya: "joya", revisar: "revisar", nuevo: "revisar" });
    expect(c.platos.find((x) => x.producto_id === "nuevo")?.sinVentas).toBe(true);
    expect(c.umbralPopularidad).toBeCloseTo(30.1, 1);
  });
});