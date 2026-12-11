import { redirect } from "next/navigation";
import { consultar, requerirOperador } from "@/lib/auth/contexto";
import { obtenerMotor } from "@/lib/db/servidor";
import { comoSistema } from "@/lib/db/motor";
import { puede, ROLES, type Rol } from "@/lib/auth/permisos";
import { TABLAS } from "@/lib/config/tablas";
import { CAMPOS_RESTAURANTE, CAMPOS_UMBRALES } from "@/lib/config/campos";
import { Encabezado, Seccion, cx } from "@/components/ui";
import { Pestanas } from "@/components/pestanas";
import { PESTANAS_CONFIG, PROPOSITO_CONFIG } from "@/lib/config/pestanas";
import { sol } from "@/lib/formato";
import { EditorTabla, type FilaConfig } from "@/components/editor-tabla";
import { NOMBRE_ROL_TITULO } from "@/components/nombres";
import { FormUnico } from "./form-unico";
import { EditorMesas, type Mesa, type Zona } from "./mesas";
import { Usuarios, type PersonaFila } from "./usuarios";

export const metadata = { title: "Configuración" };

const SECCIONES = PESTANAS_CONFIG.filter((p) => p.id !== "bitacora").map((p) => ({ id: p.id }));
type IdSeccion = "local" | "canales" | "mesas" | "gastos" | "equipo";

type Fila = Record<string, string | number | boolean | null>;

async function filas(tabla: string): Promise<FilaConfig[]> {
  const def = TABLAS[tabla];
  return consultar((c, ctx) => c.q<FilaConfig>(`select * from ${def.tabla} where restaurante_id = $1 order by activo desc, ${def.orden}`, [ctx.restaurante.id]));
}

type Cliente = { q<T>(texto: string, params?: unknown[]): Promise<T[]> };
/** Igual que filas() pero dentro de una transacción ya abierta (todas las lecturas en un solo viaje). */
function filasEn(c: Cliente, rid: string, tabla: string): Promise<FilaConfig[]> {
  const def = TABLAS[tabla];
  return c.q<FilaConfig>(`select * from ${def.tabla} where restaurante_id = $1 order by activo desc, ${def.orden}`, [rid]);
}
function opcionesEn(c: Cliente, rid: string, tabla: "medios_pago" | "insumos") {
  return c.q<{ valor: string; texto: string }>(`select id as valor, nombre as texto from ${tabla} where restaurante_id = $1 and activo order by nombre`, [rid]);
}

async function opciones(tabla: "medios_pago" | "insumos") {
  const r = await consultar((c, ctx) =>
    c.q<{ valor: string; texto: string }>(`select id as valor, nombre as texto from ${tabla} where restaurante_id = $1 and activo order by nombre`, [ctx.restaurante.id]),
  );
  return r;
}

const NIVEL_TEXTO: Record<string, { texto: string; clase: string }> = {
  si: { texto: "Sí", clase: "bg-bien-suave text-bien" },
  no: { texto: "No", clase: "bg-[#eef1f5] text-tinta-3" },
  con_motivo: { texto: "Con motivo", clase: "bg-atento-suave text-atento" },
  con_pin_admin: { texto: "Con PIN del admin", clase: "bg-atento-suave text-atento" },
  parcial: { texto: "Parcial", clase: "bg-luvio-suave text-luvio-hondo" },
};

export default async function Configuracion({ searchParams }: PageProps<"/configuracion">) {
  const ctx = await requerirOperador();
  if (!puede(ctx.operador.rol, "configuracion")) redirect("/inicio");
  const sp = await searchParams;
  const pedida = sp.seccion === "personas" || sp.seccion === "permisos" ? "equipo" : sp.seccion === "impuestos" || sp.seccion === "umbrales" ? "local" : sp.seccion === "cocina" ? "mesas" : sp.seccion === "cargos" ? "canales" : sp.seccion;
  const seccion: IdSeccion = (SECCIONES.find((s) => s.id === pedida)?.id ?? "local") as IdSeccion;
  const editar = true;

  let contenido: React.ReactNode = null;

  if (seccion === "local") {
    // Una sola transacción para las tres lecturas: menos viajes a la base.
    const [[r], tasas, [u]] = await consultar((c, x) =>
      Promise.all([
        c.q<Fila>("select * from restaurantes where id = $1", [x.restaurante.id]),
        c.q<FilaConfig>(`select * from ${TABLAS.tasas_impuesto.tabla} where restaurante_id = $1 order by activo desc, ${TABLAS.tasas_impuesto.orden}`, [x.restaurante.id]),
        c.q<Fila>("select * from umbrales where restaurante_id = $1", [x.restaurante.id]),
      ]),
    );
    contenido = (
      <div className="flex flex-col gap-6">
        <Seccion titulo="Datos del local" descripcion="Lo básico de tu negocio. Se usa en los cálculos de impuestos y en el cierre del día.">
          <FormUnico tipo="restaurante" campos={CAMPOS_RESTAURANTE} valores={r} puedeEditar={editar} />
        </Seccion>
        <Seccion titulo={TABLAS.tasas_impuesto.titulo} descripcion={TABLAS.tasas_impuesto.descripcion}>
          <EditorTabla def={TABLAS.tasas_impuesto} filas={tasas} puedeEditar={editar} />
        </Seccion>
        <Seccion titulo="Alertas y semáforo" descripcion="Los límites que pintan un plato en verde, ámbar o rojo. Ej.: con mínimo 25 %, un plato que te deja 20 % de su precio sin impuestos sale en rojo.">
          {u ? <FormUnico tipo="umbrales" campos={CAMPOS_UMBRALES} valores={u} puedeEditar={editar} /> : <p>No hay umbrales para este local.</p>}
        </Seccion>
      </div>
    );
  } else if (seccion === "canales") {
    const [medios, insumos, filasCanales, filasMedios, filasCargos, filasMotivos] = await consultar((c, x) =>
      Promise.all([
        opcionesEn(c, x.restaurante.id, "medios_pago"),
        opcionesEn(c, x.restaurante.id, "insumos"),
        filasEn(c, x.restaurante.id, "canales"),
        filasEn(c, x.restaurante.id, "medios_pago"),
        filasEn(c, x.restaurante.id, "cargos_adicionales"),
        filasEn(c, x.restaurante.id, "motivos"),
      ]),
    );
    contenido = (
      <div className="flex flex-col gap-6">
        <Seccion titulo={TABLAS.canales.titulo} descripcion={TABLAS.canales.descripcion}>
          <EditorTabla def={TABLAS.canales} filas={filasCanales} refs={{ medio_pago_referencia_id: medios }} puedeEditar={editar} />
        </Seccion>
        <Seccion titulo={TABLAS.medios_pago.titulo} descripcion={TABLAS.medios_pago.descripcion}>
          <EditorTabla def={TABLAS.medios_pago} filas={filasMedios} puedeEditar={editar} />
        </Seccion>
        <Seccion titulo={TABLAS.cargos_adicionales.titulo} descripcion={TABLAS.cargos_adicionales.descripcion}>
          <EditorTabla def={TABLAS.cargos_adicionales} filas={filasCargos} refs={{ insumo_id: insumos }} puedeEditar={editar} />
        </Seccion>
        <Seccion titulo={TABLAS.motivos.titulo} descripcion={TABLAS.motivos.descripcion}>
          <EditorTabla def={TABLAS.motivos} filas={filasMotivos} puedeEditar={editar} />
        </Seccion>
      </div>
    );
  } else if (seccion === "mesas") {
    const [zonas, mesas, estaciones] = await consultar((c, x) => Promise.all([
      filasEn(c, x.restaurante.id, "zonas"),
      c.q<Mesa>("select id, zona_id, numero, capacidad, pos_x, pos_y, forma, activo, es_ejemplo from mesas where restaurante_id = $1 order by numero", [x.restaurante.id]),
      filasEn(c, x.restaurante.id, "estaciones"),
    ]));
    const activas: Zona[] = zonas.filter((z) => z.activo).map((z) => ({ id: z.id, nombre: String(z.nombre) }));
    contenido = (
      <div className="flex flex-col gap-6">
        <Seccion titulo="Plano de mesas" descripcion="Arrastra cada mesa a su lugar real para que el mozo la encuentre rápido. Ej.: la mesa 1 junto a la puerta.">
          <EditorMesas zonas={activas} mesas={mesas} puedeEditar={editar} />
        </Seccion>
        <Seccion titulo={TABLAS.zonas.titulo} descripcion={TABLAS.zonas.descripcion}>
          <EditorTabla def={TABLAS.zonas} filas={zonas} puedeEditar={editar} />
        </Seccion>
        <Seccion titulo={TABLAS.estaciones.titulo} descripcion={TABLAS.estaciones.descripcion}>
          <EditorTabla def={TABLAS.estaciones} filas={estaciones} puedeEditar={editar} />
        </Seccion>
      </div>
    );
  } else if (seccion === "gastos") {
    const gastos = await filas("gastos_fijos");
    const total = gastos.filter((g) => g.activo).reduce((s, g) => s + Number(g.monto_mensual ?? 0), 0);
    contenido = (
      <Seccion titulo={TABLAS.gastos_fijos.titulo} descripcion={`${TABLAS.gastos_fijos.descripcion} Hoy suman ${sol(total)} al mes.`}>
        <EditorTabla def={TABLAS.gastos_fijos} filas={gastos} puedeEditar={editar} />
      </Seccion>
    );  } else if (seccion === "equipo") {
    const personas = await consultar((c, x) =>
      c.q<Omit<PersonaFila, "correo"> & { user_id: string }>(
        "select id, user_id, nombre_visible, rol, avatar, activo, es_ejemplo, bloqueado_hasta from usuarios_restaurante where restaurante_id = $1 order by activo desc, nombre_visible",
        [x.restaurante.id],
      ),
    );
    // Los correos viven en auth.users: se leen con el sistema solo para las personas de este local.
    const motor = await obtenerMotor();
    const correos = await comoSistema(motor, (c) =>
      c.q<{ id: string; email: string }>("select id, email from auth.users where id = any($1::uuid[])", [personas.map((p) => p.user_id)]),
    );
    const mapa = new Map(correos.map((c) => [c.id, c.email]));
    const lista: PersonaFila[] = personas.map((p) => ({ ...p, correo: mapa.get(p.user_id) ?? null, bloqueado_hasta: p.bloqueado_hasta ? String(p.bloqueado_hasta) : null }));
    contenido = (
      <Seccion
        titulo="Personas del equipo"
        descripcion="Quién trabaja aquí, qué rol tiene y su PIN. Desactivar a alguien le quita el acceso al instante, pero su historia queda en la bitácora."
      >
        <Usuarios personas={lista} rolActual={ctx.operador.rol} />
      </Seccion>
    );
    const personasContenido = contenido;
    const matriz = await consultar((c) =>
      c.q<{ accion: string; descripcion: string; rol: Rol; nivel: string; detalle: string | null; orden: number }>(
        "select accion, descripcion, rol, nivel, detalle, orden from permisos_rol order by orden, rol",
      ),
    );
    const acciones = [...new Map(matriz.map((m) => [m.accion, m])).values()];
    contenido = (
      <div className="flex flex-col gap-6">
      {personasContenido}
      <Seccion
        titulo="Qué puede hacer cada rol"
        descripcion="Así decide el sistema qué ve cada persona. Lo que un rol no puede hacer ni siquiera le aparece en pantalla."
      >
        <div className="-mx-2 overflow-x-auto px-2">
          <table className="tabla min-w-[760px]">
            <thead>
              <tr>
                <th scope="col">Acción</th>
                {ROLES.map((r) => (
                  <th key={r} scope="col">
                    {NOMBRE_ROL_TITULO[r]}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {acciones.map((a) => (
                <tr key={a.accion}>
                  <th scope="row" className="font-semibold">
                    {a.descripcion}
                  </th>
                  {ROLES.map((r) => {
                    const m = matriz.find((x) => x.accion === a.accion && x.rol === r);
                    const n = NIVEL_TEXTO[m?.nivel ?? "no"];
                    return (
                      <td key={r}>
                        <span className={cx("inline-flex rounded-full px-3 py-1 text-[15px] font-semibold", n.clase)}>{n.texto}</span>
                        {m?.detalle && <span className="mt-1 block text-[14px] text-tinta-2">{m.detalle}</span>}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Seccion>
      </div>
    );
  }

  return (
    <div>
      <Encabezado titulo="Configuración" proposito={PROPOSITO_CONFIG.proposito} clave={PROPOSITO_CONFIG.clave} />
      <Pestanas items={PESTANAS_CONFIG} activa={seccion} etiqueta="Secciones de configuración" />
      <div className="entrada">{contenido}</div>
    </div>
  );
}