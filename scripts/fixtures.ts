/**
 * Genera los archivos de prueba de la importación:
 *   fixtures/carta-correcta.xlsx     → se importa sin errores sobre el restaurante de ejemplo.
 *   fixtures/carta-con-errores.xlsx  → tiene 10 errores distintos, uno por tipo.
 * Uso: npm run fixtures
 */
import fs from "node:fs";
import path from "node:path";
import { crearLibro, type DatosLibro } from "../lib/excel/escribir";

const raiz = path.resolve(import.meta.dirname, "..");
const salida = path.join(raiz, "fixtures");

export const CORRECTA: DatosLibro = {
  Insumos: [
    // nombre, categoría, u. compra, cantidad, precio, IGV, u. uso, equivalencia, rendimiento, proveedor, stock mín., perecible
    ["Pollo para brasa", "Carnes y aves", "und", 1, 18.5, "Sí", "g", 1800, 72, "Avícola del Norte", 20000, "Sí"],
    ["Papa amarilla", "Verduras", "kg", 1, 4.5, "Sí", "g", null, 78, "Mercado Moshoqueque", 3000, "Sí"],
    ["Ají panca molido", "Especias", "kg", 1, 16, "Sí", "g", null, 100, "Mayorista Chiclayo", 500, "No"],
    ["Vinagre blanco", "Abarrotes", "l", 1, 4.2, "Sí", "ml", null, 100, "Mayorista Chiclayo", 1000, "No"],
    ["Comino molido", "Especias", "g", 100, 3.8, "Sí", "g", null, 100, "Mayorista Chiclayo", 50, "No"],
    ["Ajo pelado", "Verduras", "kg", 1, 12, "Sí", "g", null, 95, "Mercado Moshoqueque", 300, "Sí"],
    ["Lechuga americana", "Verduras", "und", 1, 2.5, "Sí", "g", 350, 70, "Mercado Moshoqueque", 1000, "Sí"],
    ["Tomate", "Verduras", "kg", 1, 3.5, "Sí", "g", null, 90, "Mercado Moshoqueque", 3000, "Sí"],
    ["Envase para pollo", "Empaques", "und", 50, 27.5, "Sí", "und", null, 100, "Empaques del Norte", 50, "No"],
  ],
  Subrecetas: [
    ["Macerado para pollo a la brasa", 1000, "g", "Ají panca molido", 300, "g"],
    ["Macerado para pollo a la brasa", null, null, "Vinagre blanco", 400, "ml"],
    ["Macerado para pollo a la brasa", null, null, "Comino molido", 30, "g"],
    ["Macerado para pollo a la brasa", null, null, "Ajo pelado", 120, "g"],
    ["Ensalada fresca", 500, "g", "Lechuga americana", 300, "g"],
    ["Ensalada fresca", null, null, "Tomate", 200, "g"],
  ],
  Productos: [
    ["Pollo a la brasa 1/4", "Pollo a la brasa", "plato", "Cocina caliente", "Con papas fritas y ensalada"],
    ["Pollo a la brasa 1/2", "Pollo a la brasa", "plato", "Cocina caliente", "Con papas fritas y ensalada"],
    ["Pollo a la brasa entero", "Pollo a la brasa", "plato", "Cocina caliente", "Con papas fritas familiares y ensalada"],
    ["Combo brasa y chicha", "Combos", "combo", "Cocina caliente", "1/4 de pollo con chicha morada"],
  ],
  Recetas: [
    ["Pollo a la brasa 1/4", "Pollo para brasa", 450, "g"],
    ["Pollo a la brasa 1/4", "Macerado para pollo a la brasa", 25, "g"],
    ["Pollo a la brasa 1/4", "Papa amarilla", 250, "g"],
    ["Pollo a la brasa 1/4", "Ensalada fresca", 60, "g"],
    ["Pollo a la brasa 1/4", "Envase para pollo", 1, "und"],
    ["Pollo a la brasa 1/2", "Pollo para brasa", 0.9, "kg"],
    ["Pollo a la brasa 1/2", "Macerado para pollo a la brasa", 50, "g"],
    ["Pollo a la brasa 1/2", "Papa amarilla", 400, "g"],
    ["Pollo a la brasa 1/2", "Ensalada fresca", 100, "g"],
    ["Pollo a la brasa 1/2", "Envase para pollo", 1, "und"],
    ["Pollo a la brasa entero", "Pollo para brasa", 1800, "g"],
    ["Pollo a la brasa entero", "Macerado para pollo a la brasa", 100, "g"],
    ["Pollo a la brasa entero", "Papa amarilla", 800, "g"],
    ["Pollo a la brasa entero", "Ensalada fresca", 200, "g"],
    ["Combo brasa y chicha", "Pollo a la brasa 1/4", 1, "und"],
    ["Combo brasa y chicha", "Chicha morada (vaso)", 1, "und"],
  ],
  "Precios por canal": [
    ["Pollo a la brasa 1/4", "Salón", 17],
    ["Pollo a la brasa 1/4", "Para llevar", 17],
    ["Pollo a la brasa 1/4", "Rappi", 22.9],
    ["Pollo a la brasa 1/2", "Salón", 32],
    ["Pollo a la brasa 1/2", "Rappi", 41.9],
    ["Pollo a la brasa entero", "Salón", 62],
    ["Pollo a la brasa entero", "Delivery propio", 64],
    ["Combo brasa y chicha", "Salón", 19.9],
    ["Combo brasa y chicha", "PedidosYa", 25.9],
  ],
  Modificadores: [
    ["Cremas de pollería", 0, 3, "Ají de pollería", 0, "Pollo a la brasa 1/4; Pollo a la brasa 1/2; Pollo a la brasa entero"],
    ["Cremas de pollería", null, null, "Mayonesa", 0, null],
    ["Cremas de pollería", null, null, "Ocopa", 1, null],
  ],
  Mesas: [
    ["Terraza", "T1", 4, "cuadrada"],
    ["Terraza", "T2", 4, "cuadrada"],
    ["Terraza", "T3", 6, "redonda"],
  ],
  "Gastos fijos": [
    ["alquiler", "Alquiler de la terraza", 800],
    ["servicios", "Gas para el horno de brasa", 450],
  ],
};

/** Cada fila mala lleva un error distinto. El comentario dice cuál. */
export const CON_ERRORES: DatosLibro = {
  Insumos: [
    ["Pollo para brasa", "Carnes y aves", "und", 1, 18.5, "Sí", "g", 1800, 72, "Avícola del Norte", 20000, "Sí"],
    [null, "Verduras", "kg", 1, 4.5, "Sí", "g", null, 78, null, null, null], // 1. falta el nombre
    ["Papa huayro", "Verduras", "kg", 1, -3, "Sí", "g", null, 80, null, null, null], // 2. precio negativo
    ["Camote", "Verduras", "kg", 1, 3.2, "Sí", "g", null, 120, null, null, null], // 3. rendimiento mayor que 100
    ["Choclo", "Verduras", "und", 1, "uno cincuenta", "Sí", "g", 300, 60, null, null, null], // 4. texto donde va número
    ["Limón", "Verduras", "kg", 1, 4, "Tal vez", "g", null, 45, null, null, null], // 5. Sí/No mal escrito
  ],
  Productos: [
    ["Pollo a la brasa 1/4", "Pollo a la brasa", "plato", "Cocina caliente", null],
    ["Pollo a la brasa 1/4", "Pollo a la brasa", "plato", null, null], // 6. producto repetido
    ["Mostrito", "Pollo a la brasa", "plato", "Horno", null], // 7. estación que no existe
    ["Anticucho", "Parrillas", "parrilla", null, null], // 8. tipo que no existe
  ],
  Recetas: [
    ["Pollo a la brasa 1/4", "Pollo para brasa", 450, "g"],
    ["Pollo a la brasa 1/4", "Papa amarilla", 250, "g"],
    ["Pollo a la brasa 1/4", "Ensalada de la casa", 60, "g"], // 9. ingrediente que no existe
    ["Pollo a la brasa 1/4", "Cebolla roja", 20, "g"],
    ["Pollo a la brasa 1/4", "Tomate", 20, "g"],
    ["Pollo a la brasa 1/4", "Limón", 10, "g"],
    ["Pollo a la brasa 1/4", "Sal de mesa", 2, "g"],
    ["Pollo a la brasa 1/4", "Pimienta molida", 1, "g"],
    ["Pollo a la brasa 1/4", "Comino molido", 1, "g"],
    ["Pollo a la brasa 1/4", "Ajo pelado", 3, "g"],
    ["Pollo a la brasa 1/4", "Aceite vegetal", 30, "ml"],
    ["Pollo a la brasa 1/4", "Servilletas", 2, "und"],
    ["Pollo a la brasa 1/4", "Carne molida especial", 0.05, "kgs"], // 10. fila 14: unidad 'kgs'
    ["Pollo a la brasa 1/4", "Inca Kola 500 ml", 1, "und"], // 11. producto dentro de algo que no es combo
  ],
  "Precios por canal": [
    ["Pollo a la brasa 1/4", "Salón", 17],
    ["Pollo a la brasa 1/4", "Glovo", 21], // 12. canal que no existe
  ],
  Mesas: [
    ["Terraza", "T1", 4, "cuadrada"],
    ["Terraza", "T1", 4, "triangular"], // 13. mesa repetida y forma que no existe
  ],
};

async function main() {
  fs.mkdirSync(salida, { recursive: true });
  fs.writeFileSync(path.join(salida, "carta-correcta.xlsx"), await crearLibro(CORRECTA, "Archivo de prueba correcto"));
  fs.writeFileSync(path.join(salida, "carta-con-errores.xlsx"), await crearLibro(CON_ERRORES, "Archivo de prueba con errores"));
  console.log("Listo: fixtures/carta-correcta.xlsx y fixtures/carta-con-errores.xlsx");
}

if (process.argv[1]?.includes("fixtures")) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
