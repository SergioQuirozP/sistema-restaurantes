import { redirect } from "next/navigation";
import { consultar, requerirOperador } from "@/lib/auth/contexto";
import { pestanasMostrador } from "@/lib/mostrador/pestanas";
import { inicioPara } from "@/lib/navegacion";
import { textoCierre, type ResumenTurno } from "@/lib/mostrador/caja";
import { Encabezado } from "@/components/ui";
import { Pestanas } from "@/components/pestanas";
import { PanelCaja, type PlatoTurno, type VentaTurno } from "./panel";

export const metadata = { title: "Mostrador · Caja" };

export default async function Pagina() {
  const { operador, restaurante } = await requerirOperador();
  const esAdmin = operador.rol === "admin";
  const pestanas = pestanasMostrador(operador.rol);
  if (!pestanas.some((p) => p.id === "caja")) redirect(inicioPara(operador.rol));
  const datos = await consultar(async (c, ctx) => {
    const rid = ctx.restaurante.id;
    const [[abierto], [ultimo], motivos] = await Promise.all([
      c.q<{ id: string }>("select id from turnos_caja where restaurante_id = $1 and estado = 'abierto'", [rid]),
      c.q<{ id: string; cerrado_en: string }>("select id, cerrado_en from turnos_caja where restaurante_id = $1 and estado = 'cerrado' order by cerrado_en desc limit 1", [rid]),
      c.q<{ texto: string }>("select texto from motivos where restaurante_id = $1 and activo and tipo = 'anulacion' order by orden, texto", [rid]),
    ]);
    // Texto para WhatsApp: ventas por medio, diferencia, ganancia (solo admin) y anulaciones.
    const texto = async (turno: string) => {
      const [[{ resumen_turno: r }], [x]] = await Promise.all([
        c.q<{ resumen_turno: ResumenTurno }>("select resumen_turno($1)", [turno]),
        c.q<{ ganancia: string | null; anulados: string }>(
          `select (select sum(i.snap_ganancia) from pedido_items i join pedidos p on p.id = i.pedido_id
                    where p.turno_id = $1 and p.estado = 'cobrado' and i.estado = 'activo') as ganancia,
                  (select coalesce(sum(total), 0) from pedidos where turno_id = $1 and estado = 'anulado') as anulados`,
          [turno],
        ),
      ]);
      return { resumen: r, texto: r ? textoCierre({ local: ctx.restaurante.nombre, resumen: r, ganancia: esAdmin ? Number(x.ganancia ?? 0) : null, anuladosMonto: Number(x.anulados) }) : null };
    };
    if (!abierto) {
      const [t, [{ avance }]] = await Promise.all([
        ultimo ? texto(ultimo.id).then((x) => x.texto) : Promise.resolve(null),
        c.q<{ avance: Record<string, { total: number; listas: number; rehacer: number }> }>("select avance_tareas($1) as avance", [rid]),
      ]);
      return { apertura: avance?.apertura ?? null, resumen: null, ventas: [] as VentaTurno[], platosTurno: [] as PlatoTurno[], ultimo: ultimo ? { ...ultimo, texto: t } : null, motivos: motivos.map((m) => m.texto), textoTurno: null };
    }
    const [{ resumen, texto: textoTurno }, ventas] = await Promise.all([
      texto(abierto.id),
      c.q<VentaTurno>(
        `select p.id, p.numero, p.estado, p.total, ch.nombre as canal, m.numero as mesa, coalesce(p.cobrado_en, p.anulado_en) as en,
                (select string_agg(mp.nombre, ' + ' order by pg.creado_en) from pagos pg join medios_pago mp on mp.id = pg.medio_pago_id where pg.pedido_id = p.id) as medios,
                p.anulado_motivo,
                (select string_agg(i.cantidad || '× ' || i.nombre, ', ' order by i.creado_en) from pedido_items i where i.pedido_id = p.id and i.estado = 'activo') as platos
           from pedidos p join canales ch on ch.id = p.canal_id left join mesas m on m.id = p.mesa_id
          where p.turno_id = $1 order by p.cobrado_en desc nulls last`,
        [abierto.id],
      ),
    ]);
    // Mesas que pidieron la cuenta: la caja las ve primero.
    const cuentas = await c.q<{ id: string; numero: number; mesa: string; total: string; desde: string }>(
      `select p.id, p.numero, m.numero as mesa, p.total, p.cuenta_pedida_en as desde
         from pedidos p join mesas m on m.id = p.mesa_id
        where p.restaurante_id = $1 and p.estado = 'abierto' and p.cuenta_pedida_en is not null order by p.cuenta_pedida_en`,
      [rid],
    );
    // Recuento de lo consumido en el turno, plato por plato.
    const platosTurno = await c.q<PlatoTurno>(
      `select i.producto_id, max(i.nombre) as nombre, sum(i.cantidad)::int as cantidad, sum(i.subtotal) as total
         from pedido_items i join pedidos p on p.id = i.pedido_id
        where p.turno_id = $1 and p.estado = 'cobrado' and i.estado = 'activo'
        group by i.producto_id order by sum(i.cantidad) desc, max(i.nombre)`,
      [abierto.id],
    );
    return { cuentas, resumen, ventas, platosTurno, ultimo: ultimo ? { ...ultimo, texto: null } : null, motivos: motivos.map((m) => m.texto), textoTurno };
  });
  return (
    <div>
      <Encabezado titulo="Mostrador" proposito="Aquí abres y cierras {clave}. Ej.: al cerrar cuentas el efectivo y el sistema te dice si sobra o falta." clave="la caja del día" />
      <Pestanas items={pestanas} activa="caja" etiqueta="Secciones del mostrador" />
      <PanelCaja {...datos} esAdmin={esAdmin} />
    </div>
  );
}