import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { crearBDPrueba, type BDPrueba } from "./ayuda/bd";
import { RESTAURANTE_DEMO } from "@/lib/datos/usuarios-ejemplo";

const R = RESTAURANTE_DEMO;
const leer = "select meta_ventas_mes::text as v, meta_ganancia_mes::text as g, meta_pedidos_mes as p from umbrales where restaurante_id = $1";
const cambiar = "update umbrales set meta_ventas_mes = $2 where restaurante_id = $1 returning id";

describe("Metas del mes", () => {
  let bd: BDPrueba;
  beforeAll(async () => {
    bd = await crearBDPrueba();
  }, 120_000);
  afterAll(async () => {
    await bd.motor.cerrar();
  });

  it("el local demo trae metas de ejemplo", async () => {
    const [m] = await bd.como("admin", (c) => c.q<{ v: string; g: string; p: number }>(leer, [R]));
    expect(Number(m.v)).toBe(30000);
    expect(Number(m.g)).toBe(9000);
    expect(m.p).toBe(1000);
  });

  it("solo el admin cambia las metas; el cajero no puede", async () => {
    const admin = await bd.como("admin", (c) => c.q(cambiar, [R, 45000]));
    expect(admin).toHaveLength(1);
    const cajero = await bd.como("cajero", (c) => c.q(cambiar, [R, 1]));
    expect(cajero).toHaveLength(0);
    const [m] = await bd.como("admin", (c) => c.q<{ v: string }>(leer, [R]));
    expect(Number(m.v)).toBe(45000);
  });

  it("no acepta metas en cero o negativas", async () => {
    await expect(bd.como("admin", (c) => c.q(cambiar, [R, 0]))).rejects.toThrow();
  });
});
