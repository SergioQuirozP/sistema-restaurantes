import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { crearBDPrueba, type BDPrueba } from "./ayuda/bd";
import { RESTAURANTE_DEMO } from "@/lib/datos/usuarios-ejemplo";

const R = RESTAURANTE_DEMO;
type Lista = { dia: string; tareas: { id: string; area: string; registro: string | null; estado: string | null; hecho_por: string | null }[] };

describe("Tareas de apertura y cierre", () => {
  let bd: BDPrueba;
  beforeAll(async () => {
    bd = await crearBDPrueba();
  }, 120_000);
  afterAll(async () => {
    await bd.motor.cerrar();
  });

  const lista = async (rol: "admin" | "cocina", momento = "apertura") =>
    (await bd.como(rol, (c) => c.q<{ l: Lista }>("select checklist_dia($1, $2) as l", [R, momento])))[0].l;

  it("trae la lista inicial por área", async () => {
    const l = await lista("cocina");
    expect(l.tareas.length).toBeGreaterThanOrEqual(6);
    expect(new Set(l.tareas.map((t) => t.area))).toContain("banos");
  });

  it("cocina marca, el admin manda a rehacer con nota y luego aprueba", async () => {
    const t = (await lista("cocina")).tareas[0];
    await bd.como("cocina", (c) => c.q("select marcar_tarea($1, $2, true)", [R, t.id]));
    const marcada = (await lista("admin")).tareas.find((x) => x.id === t.id)!;
    expect(marcada.estado).toBe("hecha");
    expect(marcada.hecho_por).toBeTruthy();
    await expect(bd.como("cocina", (c) => c.q("select revisar_tarea($1, $2, false, 'x')", [R, marcada.registro]))).rejects.toThrow(/admin/);
    await expect(bd.como("admin", (c) => c.q("select revisar_tarea($1, $2, false, '')", [R, marcada.registro]))).rejects.toThrow(/qué falta/);
    await bd.como("admin", (c) => c.q("select revisar_tarea($1, $2, false, 'Falta secar el piso')", [R, marcada.registro]));
    expect((await lista("cocina")).tareas.find((x) => x.id === t.id)!.estado).toBe("rehacer");
    // Al volver a marcarla queda "hecha" otra vez, y el admin la aprueba.
    await bd.como("cocina", (c) => c.q("select marcar_tarea($1, $2, true)", [R, t.id]));
    const otra = (await lista("admin")).tareas.find((x) => x.id === t.id)!;
    expect(otra.estado).toBe("hecha");
    await bd.como("admin", (c) => c.q("select revisar_tarea($1, $2, true, null)", [R, otra.registro]));
    await expect(bd.como("cocina", (c) => c.q("select marcar_tarea($1, $2, false)", [R, t.id]))).rejects.toThrow(/aprobada/);
    const [{ a }] = await bd.como("admin", (c) => c.q<{ a: { apertura: { listas: number } } }>("select avance_tareas($1) as a", [R]));
    expect(a.apertura.listas).toBeGreaterThanOrEqual(1);
  });

  it("los pasos de preparación se guardan en la receta", async () => {
    const [p] = await bd.como("admin", (c) => c.q<{ id: string }>("select id from productos where restaurante_id = $1 limit 1", [R]));
    await bd.como("admin", (c) => c.q("update productos set preparacion = $1 where id = $2", ["Paso 1\nPaso 2", p.id]));
    const [{ preparacion }] = await bd.como("cocina", (c) => c.q<{ preparacion: string }>("select preparacion from productos where id = $1", [p.id]));
    expect(preparacion).toBe("Paso 1\nPaso 2");
  });
});