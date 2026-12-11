import { redirect } from "next/navigation";
import { consultar, requerirOperador } from "@/lib/auth/contexto";
import { pestanasMostrador } from "@/lib/mostrador/pestanas";
import { inicioPara } from "@/lib/navegacion";
import type { ResumenTurno } from "@/lib/mostrador/caja";
import { Encabezado } from "@/components/ui";
import { Pestanas } from "@/components/pestanas";
import { PanelCaja, type VentaTurno } from "./panel";

export const metadata = { title: "Mostrador · Caja" };

export default async function Pagina() {
  const { operador } = await requerirOperador();
  const pestanas = pestanasMostrador(operador.rol);
  if (!pestanas.some((p) => p.id === "caja")) redirect(inicioPara(operador.rol));
  const datos = await consultar(async (c, ctx) => {
    const rid = ctx.restaurante.id;
    const [[abierto], [ultimo], motivos] = await Promise.all([
      c.q<{ id: string }>("select id from turnos_caja where restaurante_id = $1 and estado = 'abierto'", [rid]),
      c.q<{ id: string; cerrado_en: string }>("select id, cerrado_en from turnos_caja where restaurante_id = $1 and estado = 'cerrado' order by cerrado_en desc limit 1", [rid]),
      c.q<{ texto: string }>("select texto from motivos where restaurante_id = $1 and activo and tipo = 'anulacion' order by orden, texto", [rid]),
    ]);
    if (!abierto) return { resumen: null, ventas: [] as VentaTurno[], ultimo: ultimo ?? null, motivos: motivos.map((m) => m.texto) };
    const [[{ resumen_turno: resumen }], ventas] = await Promise.all([
      c.q<{ resumen_turno: ResumenTurno }>("select resumen_turno($1)", [abierto.id]),
      c.q<VentaTurno>(
        `select p.id, p.numero, p.estado, p.total, ch.nombre as canal, m.numero as mesa, coalesce(p.cobrado_en, p.anulado_en) as en,
                (select string_agg(mp.nombre, ' + ' order by pg.creado_en) from pagos pg join medios_pago mp on mp.id = pg.medio_pago_id where pg.pedido_id = p.id) as medios,
                p.anulado_motivo
           from pedidos p join canales ch on ch.id = p.canal_id left join mesas m on m.id = p.mesa_id
          where p.turno_id = $1 order by p.cobrado_en desc nulls last`,
        [abierto.id],
      ),
    ]);
    return { resumen, ventas, ultimo: ultimo ?? null, motivos: motivos.map((m) => m.texto) };
  });
  return (
    <div>
      <Encabezado titulo="Mostrador" proposito="Aquí abres y cierras {clave}. Ej.: al cerrar cuentas el efectivo y el sistema te dice si sobra o falta." clave="la caja del día" />
      <Pestanas items={pestanas} activa="caja" etiqueta="Secciones del mostrador" />
      <PanelCaja {...datos} esAdmin={operador.rol === "admin"} />
    </div>
  );
}