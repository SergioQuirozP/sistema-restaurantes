import { redirect } from "next/navigation";
import { requerirOperador } from "@/lib/auth/contexto";
import { puede, puedeVerCosteo } from "@/lib/auth/permisos";
import { HOJAS } from "@/lib/excel/esquema";
import { Encabezado, Tarjeta, claseBoton } from "@/components/ui";
import { Importador } from "./importador";

export const metadata = { title: "Importar Excel" };

export default async function Importar() {
  const ctx = await requerirOperador();
  const editar = puede(ctx.operador.rol, "cambiar_carta");
  if (!editar && !puedeVerCosteo(ctx.operador.rol)) redirect("/inicio");
  return (
    <div>
      <Encabezado
        titulo="Importar Excel"
        proposito="Aquí cargas {clave} con la plantilla de Luvio, sin escribir producto por producto. Ej.: 40 insumos, 25 platos y sus precios en un solo archivo."
        clave="toda tu carta de una vez"
        acciones={
          <a href="/importar/exportar" className={claseBoton("secundario")} download>
            Exportar carta y costeo
          </a>
        }
      />
      <div className="grid gap-6 xl:grid-cols-[1fr_1.4fr]">
        <Tarjeta>
          <p className="num text-[40px] leading-none font-bold text-luvio/25" aria-hidden>
            01
          </p>
          <h2 className="mt-1 text-[22px] font-bold">Descarga la plantilla</h2>
          <p className="mt-1 text-tinta-2">Tiene una hoja por tema y una hoja de instrucciones. Las columnas en azul son obligatorias.</p>
          <ul className="mt-4 flex flex-wrap gap-2">
            {HOJAS.map((h) => (
              <li key={h.nombre} className="rounded-full bg-white/80 px-4 py-2 text-[15px] font-semibold">
                {h.nombre}
              </li>
            ))}
          </ul>
          {editar && (
            <a href="/importar/plantilla" className={`${claseBoton("principal")} mt-5`} download>
              Descargar plantilla
            </a>
          )}
          <p className="mt-4 text-[15px] text-tinta-2">
            ¿Ya tienes datos cargados? Usa <strong>Exportar carta y costeo</strong>: sale en el mismo formato, lo editas y lo vuelves a subir. No se duplica nada.
          </p>
        </Tarjeta>
        {editar ? (
          <Importador />
        ) : (
          <Tarjeta>
            <p className="text-tinta-2">Solo el admin puede importar. Tú puedes exportar la carta y el costeo.</p>
          </Tarjeta>
        )}
      </div>
    </div>
  );
}
