/**
 * Base local aparte con datos extremos para probar que las pantallas no se rompen:
 * nombres larguísimos o sin espacios, 300 productos, precios de S/ 0.10 y S/ 9,999.90,
 * cantidades con 3 decimales y una categoría vacía.
 * Uso: npx tsx scripts/peor-caso.ts   (crea .cache/pglite-peor y .cache/peor-caso-credenciales.txt)
 * Luego: LOCAL_DB_DIR=.cache/pglite-peor npx next dev -p 3000
 */
import fs from "node:fs";
import path from "node:path";
import { crearMotorPGlite, migrar, comoSistema } from "../lib/db/motor";
import { sembrarEjemplos, textoCredenciales } from "../lib/datos/sembrar";

const R1 = "11111111-1111-4111-8111-111111111111";
const dir = path.resolve(".cache/pglite-peor");

async function main() {
  fs.rmSync(dir, { recursive: true, force: true });
  const motor = await crearMotorPGlite(dir);
  await migrar(motor, { local: true });
  const cred = await sembrarEjemplos(motor);
  fs.writeFileSync(path.resolve(".cache/peor-caso-credenciales.txt"), textoCredenciales(cred), "utf8");

  await comoSistema(motor, async (c) => {
    const largo = "Pimiento morrón rojo importado de primera calidad seleccionado a mano para la salsa especial de la casa del chef ejecutivo".slice(0, 120);
    const sinEspacios = "Ajíamarillofrescodelmercadomayoristadechiclayosinpepasniveniasniná";
    const [ins1] = await c.q<{ id: string }>(
      `insert into insumos (restaurante_id, nombre, categoria, unidad_compra, cantidad_compra, precio_compra, unidad_uso, factor_conversion, rendimiento_pct, stock_minimo)
       values ($1, $2, 'Verduras y hortalizas frescas de temporada del mercado', 'kg', 0.125, 9999.90, 'g', 1000, 33.33, 123456.789) returning id`,
      [R1, largo],
    );
    const [ins2] = await c.q<{ id: string }>(
      `insert into insumos (restaurante_id, nombre, categoria, unidad_compra, cantidad_compra, precio_compra, unidad_uso, factor_conversion, rendimiento_pct)
       values ($1, $2, 'Verduras', 'kg', 1000, 0.10, 'g', 1000, 100) returning id`,
      [R1, sinEspacios],
    );
    // Hasta 300 insumos, para medir el scroll de la lista con carga real.
    const unidadesCompra = [
      ["kg", 1, "g", 1000],
      ["l", 1, "ml", 1000],
      ["und", 12, "und", 1],
      ["kg", 25, "g", 1000],
    ] as const;
    for (let i = 1; i <= 268; i++) {
      const [uc, cant, uu, factor] = unidadesCompra[i % unidadesCompra.length];
      await c.q(
        `insert into insumos (restaurante_id, nombre, categoria, unidad_compra, cantidad_compra, precio_compra, unidad_uso, factor_conversion, rendimiento_pct, stock_minimo)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
        [R1, `Insumo de prueba ${String(i).padStart(3, "0")}`, `Categoría de prueba ${i % 9}`, uc, cant, (3 + (i % 47) * 1.37).toFixed(2), uu, factor, 70 + (i % 30), i % 5 ? 0 : 500],
      );
    }
    const canales = await c.q<{ id: string }>("select id from canales where restaurante_id = $1 order by orden", [R1]);
    const cats = await c.q<{ id: string }>("select id from categorias_carta where restaurante_id = $1 order by orden", [R1]);
    await c.q("insert into categorias_carta (restaurante_id, nombre, orden) values ($1, 'Categoría vacía sin productos todavía', 99)", [R1]);
    const [catLarga] = await c.q<{ id: string }>(
      "insert into categorias_carta (restaurante_id, nombre, orden) values ($1, 'Platos especiales de fin de semana con nombre largo', 98) returning id",
      [R1],
    );

    const precios = [0.1, 9999.9, 18.9, 12.5, 7, 45];
    for (let i = 1; i <= 274; i++) {
      const nombre =
        i === 1 ? "Hamburguesa doble con tocino ahumado, queso cheddar madurado, huevo frito, plátano y salsa de la casa extra grande para compartir".slice(0, 120)
        : i === 2 ? "Supermegahamburguesadobletriplequesoextragrandeespecialdelacasa"
        : `Plato de prueba ${String(i).padStart(3, "0")}`;
      const [p] = await c.q<{ id: string }>("insert into productos (restaurante_id, nombre, categoria_id, tipo) values ($1, $2, $3, 'plato') returning id", [
        R1,
        nombre,
        i <= 2 ? catLarga.id : cats[i % cats.length].id,
      ]);
      await c.q("insert into producto_items (restaurante_id, producto_id, insumo_id, cantidad, unidad) values ($1, $2, $3, $4, 'g')", [
        R1,
        p.id,
        i % 2 ? ins1.id : ins2.id,
        i % 3 === 0 ? 0.125 : 125.375,
      ]);
      for (const [k, ch] of canales.entries()) {
        if (i % 7 === 0 && k > 2) continue; // algunos sin precio en ciertos canales
        await c.q("insert into producto_precios (restaurante_id, producto_id, canal_id, precio, vigente_desde) values ($1, $2, $3, $4, current_date - 1)", [
          R1,
          p.id,
          ch.id,
          precios[(i + k) % precios.length],
        ]);
      }
    }
  });
  const [{ n }] = await comoSistema(motor, (c) => c.q<{ n: number }>("select count(*)::int as n from productos where restaurante_id = $1", [R1]));
  console.log(`Listo: ${n} productos en .cache/pglite-peor`);
  await motor.cerrar();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
