import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { crearBDPrueba, type BDPrueba } from "./ayuda/bd";
import { RESTAURANTE_DEMO } from "@/lib/datos/usuarios-ejemplo";

const R = RESTAURANTE_DEMO;

describe("Mostrador: cuenta pedida, nombre del cliente y datos de cobro", () => {
  let bd: BDPrueba;
  beforeAll(async () => {
    bd = await crearBDPrueba();
  }, 120_000);
  afterAll(async () => {
    await bd.motor.cerrar();
  });

  it("se marca que la mesa pidió la cuenta y le pone nombre a un pedido", async () => {
    const [m] = await bd.como("admin", (c) => c.q<{ id: string }>("select id from mesas where restaurante_id = $1 and activo limit 1", [R]));
    const [ch] = await bd.como("admin", (c) => c.q<{ id: string }>("select id from canales where restaurante_id = $1 and codigo = 'salon'", [R]));
    const [{ p }] = await bd.como("cajero", (c) => c.q<{ p: { id: string } }>("select crear_pedido($1, $2, $3) as p", [R, ch.id, m.id]));
    await bd.como("cajero", (c) => c.q("select pedir_cuenta($1, true)", [p.id]));
    const [{ cuenta }] = await bd.como("cajero", (c) => c.q<{ cuenta: boolean }>("select cuenta_pedida_en is not null as cuenta from pedidos where id = $1", [p.id]));
    expect(cuenta).toBe(true);
    await bd.como("cajero", (c) => c.q("select nombrar_pedido($1, 'Pepe')", [p.id]));
    const [{ n }] = await bd.como("cajero", (c) => c.q<{ n: string }>("select para_nombre as n from pedidos where id = $1", [p.id]));
    expect(n).toBe("Pepe");
    await expect(bd.como("cocina", (c) => c.q("select pedir_cuenta($1, false)", [p.id]))).rejects.toThrow(/permiso/);
  });

  it("Yape trae los datos para que el cliente pague", async () => {
    const [y] = await bd.como("cajero", (c) => c.q<{ d: string | null }>("select datos_cobro as d from medios_pago where restaurante_id = $1 and codigo = 'yape'", [R]));
    expect(y?.d ?? "").toMatch(/Yape al/);
  });
});