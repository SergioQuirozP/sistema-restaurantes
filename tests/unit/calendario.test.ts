import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { crearBDPrueba, fallaCon, type BDPrueba } from "./ayuda/bd";
import { RESTAURANTE_DEMO } from "@/lib/datos/usuarios-ejemplo";
import { diaSemana, esFecha, lunesDe, rangoVista, sumarMeses } from "@/lib/calendario";

const R = RESTAURANTE_DEMO;

describe("Calendario: fechas", () => {
  it("calcula lunes, meses y el rango del mes en semanas completas", () => {
    expect(diaSemana("2026-12-10")).toBe(3); // jueves
    expect(lunesDe("2026-12-10")).toBe("2026-12-07");
    expect(sumarMeses("2026-12-31", 1)).toBe("2027-01-01");
    expect(rangoVista("mes", "2026-12-10")).toEqual({ desde: "2026-11-30", hasta: "2027-01-03" });
    expect(rangoVista("semana", "2026-12-13")).toEqual({ desde: "2026-12-07", hasta: "2026-12-13" });
    expect(esFecha("2026-02-30")).toBe(false);
  });
});

describe("Calendario: permisos y datos de ejemplo", () => {
  let bd: BDPrueba;
  beforeAll(async () => {
    bd = await crearBDPrueba();
  }, 120_000);
  afterAll(async () => {
    await bd.motor.cerrar();
  });

  it("trae agenda de ejemplo; el cajero agenda, el mozo solo mira", async () => {
    const [{ n }] = await bd.como("admin", (c) => c.q<{ n: number }>("select count(*)::int as n from eventos where restaurante_id = $1 and es_ejemplo", [R]));
    expect(n).toBeGreaterThan(5);
    const insertar = `insert into eventos (restaurante_id, titulo, tipo, inicio) values ($1, 'Entrega de papas', 'envio', now() + interval '1 day')`;
    await bd.como("cajero", (c) => c.q(insertar, [R]));
    expect(await fallaCon(bd.como("mozo1", (c) => c.q(insertar, [R])))).toMatch(/row-level security|permiso|policy/i);
    const [{ v }] = await bd.como("mozo1", (c) => c.q<{ v: number }>("select count(*)::int as v from eventos where restaurante_id = $1", [R]));
    expect(v).toBeGreaterThan(5);
  });

  it("borrar datos de ejemplo quita solo los eventos de ejemplo", async () => {
    expect(await fallaCon(bd.como("cajero", (c) => c.q("select borrar_eventos_ejemplo($1)", [R])))).toMatch(/Solo el admin/);
    await bd.como("admin", (c) => c.q("select borrar_eventos_ejemplo($1)", [R]));
    const filas = await bd.como("admin", (c) => c.q<{ titulo: string }>("select titulo from eventos where restaurante_id = $1", [R]));
    expect(filas.map((f) => f.titulo)).toEqual(["Entrega de papas"]);
  });
});
