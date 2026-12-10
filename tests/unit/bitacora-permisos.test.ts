import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { crearBDPrueba, type BDPrueba } from "./ayuda/bd";
import { describir } from "@/lib/bitacora/describir";
import { MATRIZ, ROLES, type Accion } from "@/lib/auth/permisos";

let bd: BDPrueba;
const R1 = "11111111-1111-4111-8111-111111111111";

beforeAll(async () => {
  bd = await crearBDPrueba();
}, 120_000);
afterAll(async () => {
  await bd?.motor.cerrar?.();
});

describe("matriz de permisos", () => {
  it("la tabla permisos_rol es idéntica a la matriz que usa la pantalla", async () => {
    const filas = await bd.como("admin", (c) => c.q<{ accion: Accion; rol: string; nivel: string }>("select accion, rol, nivel from permisos_rol"));
    expect(filas.length).toBe(Object.keys(MATRIZ).length * ROLES.length);
    for (const f of filas) {
      expect(MATRIZ[f.accion]?.[f.rol as keyof (typeof MATRIZ)[Accion]], `${f.accion} / ${f.rol}`).toBe(f.nivel);
    }
  });
});

describe("bitácora en palabras simples", () => {
  it("cambio de precio", () => {
    const d = describir({ accion: "cambio_precio", tabla: "producto_precios", antes: { precio: 18.9 }, despues: { producto: "Hamburguesa clásica", canal: "Rappi", precio: 19.9 } });
    expect(d.titulo).toBe("Precio de Hamburguesa clásica en Rappi: S/ 18.90 → S/ 19.90");
  });

  it("un solo cambio queda en una línea", () => {
    const d = describir({ accion: "editar", tabla: "canales", antes: { nombre: "Rappi", comision_pct: 30 }, despues: { nombre: "Rappi", comision_pct: 32 } });
    expect(d.titulo).toBe("Rappi: comisión 30 % → 32 %");
  });

  it("varios cambios se listan, y mover una mesa no muestra coordenadas", () => {
    const d = describir({ accion: "editar", tabla: "mesas", antes: { numero: "7", pos_x: 1, pos_y: 1, capacidad: 4 }, despues: { numero: "7", pos_x: 3, pos_y: 2, capacidad: 6 } });
    expect(d.titulo).toBe("Se editó Mesa 7");
    expect(d.cambios).toEqual(["Se movió en el plano", "Personas: 4 → 6"]);
  });

  it("al editar una tasa real, la bitácora guarda quién, el antes y el después", async () => {
    await bd.como("admin", (c) => c.q("update umbrales set food_cost_max_pct = 33 where restaurante_id = $1", [R1]), "Ajuste del dueño");
    const [f] = await bd.sistema((c) =>
      c.q<{ accion: string; tabla: string; antes: Record<string, unknown>; despues: Record<string, unknown>; usuario_nombre: string; motivo: string }>(
        "select * from bitacora where tabla = 'umbrales' and restaurante_id = $1 order by creado_en desc limit 1",
        [R1],
      ),
    );
    expect(f.usuario_nombre).toBe("Rosa Chávez");
    expect(f.motivo).toBe("Ajuste del dueño");
    expect(describir(f).titulo).toBe("Umbrales: food cost máximo 35 % → 33 %");
  });

  it("nadie puede borrar ni cambiar la bitácora", async () => {
    await expect(bd.sistema((c) => c.q("delete from bitacora where restaurante_id = $1", [R1]))).rejects.toThrow(/no se puede modificar/);
  });

  it("el cajero no puede leer la bitácora", async () => {
    const filas = await bd.como("cajero", (c) => c.q("select id from bitacora where restaurante_id = $1", [R1]));
    expect(filas).toHaveLength(0);
  });
});
