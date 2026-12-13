import { redirect } from "next/navigation";
import { consultar, requerirOperador } from "@/lib/auth/contexto";
import { puede } from "@/lib/auth/permisos";
import { describir, NOMBRE_TABLA, type FilaBitacora } from "@/lib/bitacora/describir";
import { hora } from "@/lib/formato";
import { BotonEnlace, Campo, Encabezado, Entrada, Pildora, Selector, Tarjeta, Vacio, claseBoton } from "@/components/ui";
import { NOMBRE_ROL_TITULO } from "@/components/nombres";
import type { Rol } from "@/lib/auth/permisos";
import { Pestanas } from "@/components/pestanas";
import { PESTANAS_CONFIG, PROPOSITO_CONFIG } from "@/lib/config/pestanas";

export const metadata = { title: "Configuración · Bitácora" };

const POR_PAGINA = 40;

const ACCIONES: { valor: string; texto: string }[] = [
  { valor: "crear", texto: "Creó" },
  { valor: "editar", texto: "Editó" },
  { valor: "desactivar", texto: "Desactivó" },
  { valor: "reactivar", texto: "Reactivó" },
  { valor: "cambio_precio", texto: "Cambió un precio" },
  { valor: "crear_precio", texto: "Puso un precio nuevo" },
  { valor: "autorizacion_admin", texto: "Autorización del admin" },
  { valor: "autorizacion_rechazada", texto: "Autorización rechazada" },
  { valor: "cambiar_pin", texto: "Cambió un PIN" },
  { valor: "pin_bloqueado", texto: "PIN bloqueado" },
  { valor: "borrar_ejemplos", texto: "Borró datos de ejemplo" },
  { valor: "registrar_compra", texto: "Registró una compra" },
  { valor: "pagar_compra", texto: "Pagó a un proveedor" },
  { valor: "revisar_tarea", texto: "Revisó una tarea del equipo" },
  { valor: "simular_dia", texto: "Simuló un día" },
];

interface Fila extends FilaBitacora {
  id: string;
  usuario_nombre: string;
  rol: Rol | null;
  motivo: string | null;
  dispositivo: string | null;
  es_ejemplo: boolean;
  creado_en: string;
}

function texto(v: string | string[] | undefined) {
  return typeof v === "string" ? v.trim() : "";
}

export default async function Bitacora({ searchParams }: PageProps<"/bitacora">) {
  const ctx = await requerirOperador();
  if (!puede(ctx.operador.rol, "configuracion")) redirect("/inicio");
  const sp = await searchParams;
  const filtro = {
    usuario: texto(sp.usuario),
    tabla: texto(sp.tabla),
    accion: texto(sp.accion),
    desde: /^\d{4}-\d{2}-\d{2}$/.test(texto(sp.desde)) ? texto(sp.desde) : "",
    hasta: /^\d{4}-\d{2}-\d{2}$/.test(texto(sp.hasta)) ? texto(sp.hasta) : "",
  };
  const pagina = Math.max(1, Math.min(500, Number(texto(sp.pagina)) || 1));

  const { filas, usuarios, tablas } = await consultar(async (c, x) => {
    const cond = ["restaurante_id = $1"];
    const p: unknown[] = [x.restaurante.id];
    if (filtro.usuario) {
      p.push(filtro.usuario);
      cond.push(`usuario_nombre = $${p.length}`);
    }
    if (filtro.tabla && filtro.tabla in NOMBRE_TABLA) {
      p.push(filtro.tabla);
      cond.push(`tabla = $${p.length}`);
    }
    if (filtro.accion) {
      p.push(filtro.accion);
      cond.push(`accion = $${p.length}`);
    }
    if (filtro.desde) {
      p.push(filtro.desde);
      cond.push(`creado_en >= ($${p.length}::date)::timestamp at time zone 'America/Lima'`);
    }
    if (filtro.hasta) {
      p.push(filtro.hasta);
      cond.push(`creado_en < (($${p.length}::date + 1))::timestamp at time zone 'America/Lima'`);
    }
    p.push(POR_PAGINA * pagina + 1);
    const filas = await c.q<Fila>(
      `select id, accion, tabla, antes, despues, usuario_nombre, rol, motivo, dispositivo, es_ejemplo, creado_en,
              case when tabla in ('producto_items', 'subreceta_items', 'combo_componentes', 'producto_modificadores', 'producto_empaques', 'modificadores', 'mesas')
                   then public.contexto_bitacora(tabla, registro_id) end as contexto
         from bitacora where ${cond.join(" and ")} order by creado_en desc, id desc limit $${p.length}`,
      p,
    );
    const usuarios = await c.q<{ usuario_nombre: string }>(
      "select distinct usuario_nombre from bitacora where restaurante_id = $1 order by usuario_nombre",
      [x.restaurante.id],
    );
    const tablas = await c.q<{ tabla: string }>("select distinct tabla from bitacora where restaurante_id = $1 and tabla is not null order by tabla", [x.restaurante.id]);
    return { filas, usuarios, tablas };
  });

  const hayMas = filas.length > POR_PAGINA * pagina;
  const visibles = filas.slice(0, POR_PAGINA * pagina);
  const filtrando = Object.values(filtro).some(Boolean);
  const qs = (extra: Record<string, string>) => {
    const u = new URLSearchParams();
    for (const [k, v] of Object.entries({ ...filtro, ...extra })) if (v) u.set(k, v);
    return `/bitacora?${u.toString()}`;
  };

  // Agrupa por día para leer más fácil.
  const grupos = new Map<string, Fila[]>();
  for (const f of visibles) {
    const dia = new Date(f.creado_en).toLocaleDateString("es-PE", { timeZone: "America/Lima", weekday: "long", day: "numeric", month: "long", year: "numeric" });
    grupos.set(dia, [...(grupos.get(dia) ?? []), f]);
  }

  return (
    <div>
      <Encabezado titulo="Configuración" proposito={PROPOSITO_CONFIG.proposito} clave={PROPOSITO_CONFIG.clave} />
      <Pestanas items={PESTANAS_CONFIG} activa="bitacora" etiqueta="Secciones de configuración" />
      <p className="mb-5 max-w-3xl px-1 text-[17px] text-tinta-2">
        Aquí queda <strong className="font-semibold text-tinta">quién cambió qué y cuándo</strong>, con el antes y el después. Es solo de lectura: nadie la puede borrar ni deshacer.
      </p>

      <Tarjeta className="mb-6">
        <form method="get" action="/bitacora" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1fr_auto_auto] lg:items-end">
          <Campo etiqueta="Persona" htmlFor="f-usuario">
            <Selector id="f-usuario" name="usuario" defaultValue={filtro.usuario}>
              <option value="">Todas</option>
              {usuarios.map((u) => (
                <option key={u.usuario_nombre} value={u.usuario_nombre}>
                  {u.usuario_nombre}
                </option>
              ))}
            </Selector>
          </Campo>
          <Campo etiqueta="Qué se cambió" htmlFor="f-tabla">
            <Selector id="f-tabla" name="tabla" defaultValue={filtro.tabla}>
              <option value="">Todo</option>
              {tablas.map((t) => (
                <option key={t.tabla} value={t.tabla}>
                  {NOMBRE_TABLA[t.tabla] ?? t.tabla}
                </option>
              ))}
            </Selector>
          </Campo>
          <Campo etiqueta="Tipo de cambio" htmlFor="f-accion">
            <Selector id="f-accion" name="accion" defaultValue={filtro.accion}>
              <option value="">Todos</option>
              {ACCIONES.map((a) => (
                <option key={a.valor} value={a.valor}>
                  {a.texto}
                </option>
              ))}
            </Selector>
          </Campo>
          <Campo etiqueta="Desde" htmlFor="f-desde">
            <Entrada id="f-desde" type="date" name="desde" defaultValue={filtro.desde} />
          </Campo>
          <Campo etiqueta="Hasta" htmlFor="f-hasta">
            <Entrada id="f-hasta" type="date" name="hasta" defaultValue={filtro.hasta} />
          </Campo>
          <div className="flex flex-wrap gap-3 sm:col-span-2 lg:col-span-5">
            <button type="submit" className={claseBoton("principal")}>
              Filtrar
            </button>
            {filtrando && (
              <BotonEnlace href="/bitacora" variante="fantasma">
                Quitar filtros
              </BotonEnlace>
            )}
          </div>
        </form>
      </Tarjeta>

      {visibles.length === 0 ? (
        <Vacio
          titulo={filtrando ? "No hay cambios con esos filtros" : "Todavía no hay cambios"}
          texto={filtrando ? "Prueba con otras fechas o quita los filtros." : "Cuando alguien cambie un precio, una receta o la configuración, aparecerá aquí."}
        />
      ) : (
        <div className="flex flex-col gap-8">
          {[...grupos.entries()].map(([dia, lista]) => (
            <section key={dia}>
              <h2 className="mb-3 px-1 text-[20px] font-bold tracking-[-0.01em] first-letter:uppercase">{dia}</h2>
              <ol className="flex flex-col gap-2">
                {lista.map((f) => {
                  const d = describir(f);
                  return (
                    <li key={f.id} className="fila rounded-[22px] px-4 py-4 sm:px-6">
                      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
                        <div className="min-w-0">
                          <p className="font-semibold [overflow-wrap:anywhere]">{d.titulo}</p>
                          {d.cambios.length > 0 && (
                            <ul className="mt-1.5 flex flex-col gap-0.5 text-[16px] text-tinta-2">
                              {d.cambios.map((c, i) => (
                                <li key={i} className="num [overflow-wrap:anywhere]">
                                  {c}
                                </li>
                              ))}
                            </ul>
                          )}
                          {f.motivo && <p className="mt-2 text-[16px] text-tinta-2">Motivo: <span className="font-semibold text-tinta">{f.motivo}</span></p>}
                        </div>
                        <div className="flex shrink-0 flex-wrap items-center gap-2 text-[15px] text-tinta-2 sm:flex-col sm:items-end">
                          <span className="num font-semibold text-tinta">{hora(f.creado_en)}</span>
                          <span>
                            {f.usuario_nombre}
                            {f.rol ? ` · ${NOMBRE_ROL_TITULO[f.rol] ?? f.rol}` : ""}
                          </span>
                          {f.dispositivo && <Pildora tono="gris" className="text-[13px]">{f.dispositivo}</Pildora>}
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ol>
            </section>
          ))}
          {hayMas && (
            <div>
              <BotonEnlace href={qs({ pagina: String(pagina + 1) })} variante="secundario" scroll={false}>
                Ver cambios más antiguos
              </BotonEnlace>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
