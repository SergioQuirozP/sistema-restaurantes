import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { comoUsuario, type Consultor } from "@/lib/db/motor";
import { crearLibro } from "@/lib/excel/escribir";
import { leerLibro } from "@/lib/excel/leer";
import { leerNumero, textoError, validarLibro } from "@/lib/excel/validar";
import { leerCatalogo, procesarArchivo, type ResultadoImportacion } from "@/lib/excel/importar";
import { datosExportacion } from "@/lib/excel/exportar";
import { CON_ERRORES, CORRECTA } from "@/scripts/fixtures";
import { crearBDPrueba, type BDPrueba } from "./ayuda/bd";

let bd: BDPrueba;
const R1 = "11111111-1111-4111-8111-111111111111";

beforeAll(async () => {
  bd = await crearBDPrueba();
}, 180_000);
afterAll(async () => {
  await bd?.motor.cerrar?.();
});

const ab = (b: Buffer) => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;

function correrComo(clave: string) {
  return <T,>(fn: (c: Consultor, rid: string) => Promise<T>) =>
    comoUsuario(bd.motor, { userId: bd.cred[clave].userId, motivo: "Importación de Excel: prueba", origenCosto: "importacion" }, (c) => fn(c, R1));
}
const contar = (tabla: string) => bd.sistema((c) => c.q<{ n: number }>(`select count(*)::int as n from ${tabla} where restaurante_id = $1`, [R1])).then((f) => f[0].n);
const cambios = (r: ResultadoImportacion) => (r.ok ? Object.values(r.resumen).reduce((s, x) => s + x.creados + x.actualizados, 0) : -1);

describe("números del Excel", () => {
  it("entiende comas, puntos, soles y porcentajes", () => {
    expect(leerNumero("1,250.50")).toBe(1250.5);
    expect(leerNumero("45,5")).toBe(45.5);
    expect(leerNumero("1,000")).toBe(1000);
    expect(leerNumero("S/ 18.90")).toBe(18.9);
    expect(leerNumero("80 %")).toBe(80);
    expect(leerNumero("uno")).toBeNull();
  });
});

describe("archivo con errores", () => {
  it("muestra todos los errores juntos, en español y con hoja y fila", async () => {
    const { libro } = await leerLibro(await crearLibro(CON_ERRORES));
    const catalogo = await bd.como("admin", (c) => leerCatalogo(c, R1));
    const { errores } = validarLibro(libro, catalogo);
    const textos = errores.map(textoError);
    expect(textos).toContain("Hoja Recetas, fila 14: la unidad 'kgs' no existe; usa kg");
    expect(textos).toContain('Hoja Insumos, fila 3: falta "Nombre".');
    expect(textos.some((t) => t.startsWith("Hoja Insumos, fila 4:") && t.includes("no puede ser menor que 0"))).toBe(true);
    expect(textos.some((t) => t.startsWith("Hoja Insumos, fila 5:") && t.includes("Rendimiento"))).toBe(true);
    expect(textos.some((t) => t.startsWith("Hoja Insumos, fila 6:") && t.includes("debe ser un número"))).toBe(true);
    expect(textos.some((t) => t.startsWith("Hoja Insumos, fila 7:") && t.includes("Sí o No"))).toBe(true);
    expect(textos.some((t) => t.startsWith("Hoja Productos, fila 3:") && t.includes("ya está en la fila 2"))).toBe(true);
    expect(textos.some((t) => t.startsWith("Hoja Productos, fila 4:") && t.includes('estación "Horno" no existe'))).toBe(true);
    expect(textos.some((t) => t.startsWith("Hoja Productos, fila 5:") && t.includes("Tipo"))).toBe(true);
    expect(textos.some((t) => t.startsWith("Hoja Recetas, fila 4:") && t.includes('"Ensalada de la casa" no existe'))).toBe(true);
    expect(textos.some((t) => t.startsWith("Hoja Recetas, fila 15:") && t.includes("solo los combos"))).toBe(true);
    expect(textos.some((t) => t.startsWith("Hoja Precios por canal, fila 3:") && t.includes('canal "Glovo" no existe'))).toBe(true);
    expect(textos.some((t) => t.startsWith("Hoja Mesas, fila 3:"))).toBe(true);
    expect(new Set(errores.map((e) => `${e.hoja}|${e.fila}`)).size).toBeGreaterThanOrEqual(8);
  });

  it("no guarda nada si hay errores", async () => {
    const antes = await contar("insumos");
    const bit = await contar("bitacora");
    const r = await procesarArchivo(correrComo("admin"), ab(await crearLibro(CON_ERRORES)), true);
    expect(r.ok).toBe(false);
    expect(await contar("insumos")).toBe(antes);
    expect(await contar("bitacora")).toBe(bit);
  });

  it("un archivo que no es Excel da un mensaje claro", async () => {
    const r = await procesarArchivo(correrComo("admin"), ab(Buffer.from("hola")), false);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errores[0].mensaje).toMatch(/No pudimos abrir el archivo/);
  });
});

describe("archivo correcto", () => {
  let archivo: ArrayBuffer;
  beforeAll(async () => {
    archivo = ab(await crearLibro(CORRECTA));
  });

  it("la vista previa muestra costo y food cost, pero no guarda", async () => {
    const antes = await contar("productos");
    const r = await procesarArchivo(correrComo("admin"), archivo, false);
    expect(r.ok, JSON.stringify(r)).toBe(true);
    if (!r.ok) return;
    expect(r.guardado).toBe(false);
    const cuarto = r.vista.find((v) => v.producto === "Pollo a la brasa 1/4")!;
    expect(cuarto.nuevo).toBe(true);
    expect(cuarto.costo).toBeGreaterThan(0);
    expect(cuarto.food_cost_max).not.toBeNull();
    expect(await contar("productos")).toBe(antes);
  });

  it("al confirmar guarda todo, con la receta y el costo correctos", async () => {
    const r = await procesarArchivo(correrComo("admin"), archivo, true);
    expect(r.ok, JSON.stringify(r)).toBe(true);
    const [p] = await bd.como("admin", (c) =>
      c.q<{ costo: string; precio: string }>("select costo, precio from v_costeo where restaurante_id = $1 and producto = 'Pollo a la brasa 1/4' and canal = 'Salón'", [R1]),
    );
    // Pollo: 18.50 / 1.18 / 1800 g / 72 % × 450 g = 5.443741
    // Macerado: (panca 4.067797 + vinagre 1.423729 + comino 0.966102 + ajo 1.284567) / 1000 g × 25 g = 0.193555
    // Papa: 4.50 / 1.18 / 1000 g / 78 % × 250 g = 1.222295
    // Ensalada: (lechuga 2.594258 + tomate 0.659134) / 500 g × 60 g = 0.390407
    // Envase: 27.50 / 1.18 / 50 = 0.466102   → total 7.716100
    expect(Number(p.costo)).toBeCloseTo(7.7161, 2);
    expect(Number(p.precio)).toBe(17);
    const [combo] = await bd.como("admin", (c) => c.q<{ n: number }>("select count(*)::int as n from combo_componentes cc join productos p on p.id = cc.combo_id where p.nombre = 'Combo brasa y chicha' and cc.activo"));
    expect(combo.n).toBe(2);
    const [hist] = await bd.sistema((c) => c.q<{ origen: string }>("select h.origen from historial_costos h join insumos i on i.id = h.insumo_id where i.nombre = 'Pollo para brasa' order by h.fecha desc limit 1"));
    expect(hist.origen).toBe("importacion");
  });

  it("reimportar el mismo archivo no duplica ni registra cambios", async () => {
    const ins = await contar("insumos");
    const pro = await contar("productos");
    const bit = await contar("bitacora");
    const r = await procesarArchivo(correrComo("admin"), archivo, true);
    expect(r.ok).toBe(true);
    expect(cambios(r)).toBe(0);
    expect(await contar("insumos")).toBe(ins);
    expect(await contar("productos")).toBe(pro);
    expect(await contar("bitacora")).toBe(bit);
  });

  it("un cambio de precio al reimportar queda en la bitácora", async () => {
    const otro = { ...CORRECTA, "Precios por canal": (CORRECTA["Precios por canal"] ?? []).map((f) => (f[0] === "Pollo a la brasa 1/4" && f[1] === "Salón" ? [f[0], f[1], 18] : f)) };
    const r = await procesarArchivo(correrComo("admin"), ab(await crearLibro(otro)), true);
    expect(r.ok && r.resumen.Precios.actualizados).toBe(1);
    const [b] = await bd.sistema((c) => c.q<{ motivo: string }>("select motivo from bitacora where restaurante_id = $1 and tabla = 'producto_precios' order by creado_en desc limit 1", [R1]));
    expect(b.motivo).toMatch(/Importación de Excel/);
  });
});

describe("exportar", () => {
  it("exportar y volver a importar no cambia nada", async () => {
    const datos = await bd.como("admin", (c) => datosExportacion(c, R1));
    expect((datos.Insumos ?? []).length).toBeGreaterThan(30);
    const bit = await contar("bitacora");
    const r = await procesarArchivo(correrComo("admin"), ab(await crearLibro(datos)), true);
    expect(r.ok, JSON.stringify(r)).toBe(true);
    expect(cambios(r), JSON.stringify(r.ok && r.resumen)).toBe(0);
    expect(await contar("bitacora")).toBe(bit);
  });

  it("el cajero no puede importar", async () => {
    const r = await procesarArchivo(correrComo("cajero"), ab(await crearLibro(CORRECTA)), true);
    expect(r.ok).toBe(false);
  });
});
