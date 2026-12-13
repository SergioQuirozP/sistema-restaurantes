import Link from "next/link";
import { redirect } from "next/navigation";
import { consultar, requerirOperador } from "@/lib/auth/contexto";
import { pestanasMostrador } from "@/lib/mostrador/pestanas";
import { inicioPara } from "@/lib/navegacion";
import { TABLAS } from "@/lib/config/tablas";
import { EditorTabla, type FilaConfig } from "@/components/editor-tabla";
import { Encabezado, Seccion, cx } from "@/components/ui";
import { Pestanas } from "@/components/pestanas";
import { fecha } from "@/lib/formato";
import { Checklist, type TareaDia } from "./checklist";

export const metadata = { title: "Mostrador · Tareas" };

export default async function Pagina({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { operador } = await requerirOperador();
  const pestanas = pestanasMostrador(operador.rol);
  if (!pestanas.some((p) => p.id === "tareas")) redirect(inicioPara(operador.rol));
  const sp = await searchParams;
  const momento = sp.momento === "cierre" ? "cierre" : "apertura";
  const encargado = operador.rol === "admin" || operador.rol === "soporte";
  const { lista, filas } = await consultar(async (c, ctx) => {
    const [[{ lista }], filas] = await Promise.all([
      c.q<{ lista: { dia: string; tareas: TareaDia[] } }>("select checklist_dia($1, $2) as lista", [ctx.restaurante.id, momento]),
      encargado
        ? c.q<FilaConfig>("select * from tareas where restaurante_id = $1 order by activo desc, momento, area, orden, texto", [ctx.restaurante.id])
        : Promise.resolve([] as FilaConfig[]),
    ]);
    return { lista, filas };
  });
  return (
    <div>
      <Encabezado
        titulo="Mostrador"
        proposito="Aquí el equipo marca {clave} al abrir y al cerrar, y el encargado revisa que haya quedado bien. Ej.: si los baños no quedaron limpios, se mandan a rehacer con una nota."
        clave="lo que ya está listo"
      />
      <Pestanas items={pestanas} activa="tareas" etiqueta="Secciones del mostrador" />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div role="tablist" aria-label="Momento del día" className="inline-flex rounded-full bg-white p-1 shadow-[0_0_0_1px_var(--color-cielo-2)]">
          {(["apertura", "cierre"] as const).map((m) => (
            <Link
              key={m}
              href={`/mostrador/tareas?momento=${m}`}
              role="tab"
              aria-selected={momento === m}
              className={cx("presionable inline-flex min-h-11 items-center rounded-full px-5 font-semibold", momento === m ? "bg-luvio text-white" : "text-tinta-2")}
            >
              {m === "apertura" ? "Apertura" : "Cierre"}
            </Link>
          ))}
        </div>
        <p className="text-[15px] text-tinta-2">Día de trabajo: {fecha(`${lista.dia}T12:00:00Z`)}</p>
      </div>
      <Checklist tareas={lista.tareas ?? []} momento={momento} encargado={encargado} />
      {encargado && (
        <Seccion titulo="Editar la lista" descripcion="Agrega, cambia o desactiva tareas. Lo que escribas en &quot;Cómo se hace&quot; le aparece al equipo debajo de cada tarea." className="mt-6">
          <EditorTabla def={TABLAS.tareas} filas={filas} puedeEditar />
        </Seccion>
      )}
    </div>
  );
}