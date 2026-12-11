import { redirect } from "next/navigation";
import { consultar, requerirOperador } from "@/lib/auth/contexto";
import { puedeVerCalendario } from "@/lib/navegacion";
import { esFecha, hoyLima, rangoVista, sumarDias, type Evento } from "@/lib/calendario";
import { Encabezado } from "@/components/ui";
import { VistaCalendario } from "./calendario";

export const metadata = { title: "Calendario" };

export default async function Calendario({ searchParams }: PageProps<"/calendario">) {
  const ctx = await requerirOperador();
  if (!puedeVerCalendario(ctx.operador.rol)) redirect("/inicio");
  const sp = await searchParams;
  const vista = sp.vista === "semana" ? "semana" : "mes";
  const hoy = hoyLima();
  const fecha = esFecha(sp.fecha) ? sp.fecha : hoy;
  const { desde, hasta } = rangoVista(vista, fecha);
  // La agenda de la derecha mira siempre desde hoy, aunque estés viendo otro mes.
  const finAgenda = hasta > hoy ? hasta : hoy;
  const inicioRango = desde < hoy ? desde : hoy;

  const [eventos, proveedores] = await consultar((c, x) =>
    Promise.all([
      c.q<Evento>(
        `select e.id, e.titulo, e.tipo,
                to_char(e.inicio at time zone 'America/Lima', 'YYYY-MM-DD') as fecha,
                case when e.todo_el_dia then '' else to_char(e.inicio at time zone 'America/Lima', 'HH24:MI') end as hora,
                case when e.fin is null or e.todo_el_dia then '' else to_char(e.fin at time zone 'America/Lima', 'HH24:MI') end as hora_fin,
                e.todo_el_dia, e.proveedor_id, p.nombre as proveedor, e.lugar, e.notas, e.es_ejemplo
           from eventos e
           left join proveedores p on p.id = e.proveedor_id
          where e.restaurante_id = $1 and e.activo
            and e.inicio >= ($2::date::timestamp at time zone 'America/Lima')
            and e.inicio < (($3::date + 1)::timestamp at time zone 'America/Lima')
          order by e.inicio, e.titulo`,
        [x.restaurante.id, inicioRango, sumarDias(finAgenda, 14)],
      ),
      c.q<{ id: string; nombre: string }>("select id, nombre from proveedores where restaurante_id = $1 and activo order by nombre", [x.restaurante.id]),
    ]),
  );

  return (
    <div>
      <Encabezado
        titulo="Calendario"
        proposito="Aquí agendas {clave}. Ej.: la entrega de pollo del martes a las 10 a. m."
        clave="reuniones, compras, juntas con proveedores y entregas de insumos"
      />
      <VistaCalendario vista={vista} fecha={fecha} hoy={hoy} desde={desde} hasta={hasta} eventos={eventos} proveedores={proveedores} />
    </div>
  );
}
