import Link from "next/link";
import { redirect } from "next/navigation";
import { Plus } from "lucide-react";
import { consultar, requerirOperador } from "@/lib/auth/contexto";
import { puede, puedeVerInsumos } from "@/lib/auth/permisos";
import { cantidad, sol, solUnitario } from "@/lib/formato";
import { BotonEnlace, Campo, DatoEjemplo, Encabezado, Entrada, Pildora, Selector, Vacio, claseBoton, cx } from "@/components/ui";

export const metadata = { title: "Insumos" };

interface FilaInsumo {
  id: string;
  nombre: string;
  categoria: string;
  unidad_compra: string;
  cantidad_compra: string;
  precio_compra: string;
  unidad_uso: string;
  costo_actual: string;
  rendimiento_pct: string;
  stock_minimo: string;
  proveedor: string | null;
  activo: boolean;
  es_ejemplo: boolean;
}

export default async function Insumos({ searchParams }: PageProps<"/insumos">) {
  const ctx = await requerirOperador();
  if (!puedeVerInsumos(ctx.operador.rol)) redirect("/inicio");
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim().slice(0, 80) : "";
  const cat = typeof sp.categoria === "string" ? sp.categoria : "";
  const inactivos = sp.inactivos === "1";
  const puedeEditar = puede(ctx.operador.rol, "cambiar_carta");

  const { filas, categorias } = await consultar(async (c, x) => {
    const p: unknown[] = [x.restaurante.id];
    const cond = ["i.restaurante_id = $1"];
    if (!inactivos) cond.push("i.activo");
    if (q) {
      p.push(`%${q}%`);
      cond.push(`(i.nombre ilike $${p.length} or i.nombre_normalizado like normalizar($${p.length}))`);
    }
    if (cat) {
      p.push(cat);
      cond.push(`i.categoria = $${p.length}`);
    }
    const [filas, categorias] = await Promise.all([
      c.q<FilaInsumo>(
        `select i.id, i.nombre, i.categoria, i.unidad_compra, i.cantidad_compra, i.precio_compra, i.unidad_uso, i.costo_actual,
                i.rendimiento_pct, i.stock_minimo, pr.nombre as proveedor, i.activo, i.es_ejemplo
           from insumos i left join proveedores pr on pr.id = i.proveedor_id
          where ${cond.join(" and ")} order by i.categoria, i.nombre`,
        p,
      ),
      c.q<{ categoria: string }>("select distinct categoria from insumos where restaurante_id = $1 and activo order by 1", [x.restaurante.id]),
    ]);
    return { filas, categorias };
  });

  const grupos = new Map<string, FilaInsumo[]>();
  for (const f of filas) grupos.set(f.categoria, [...(grupos.get(f.categoria) ?? []), f]);

  return (
    <div>
      <Encabezado
        titulo="Insumos"
        proposito="Aquí registras {clave}: precio, rendimiento y cuánto cuesta cada gramo que usas. Ej.: un saco de papa de 25 kg a S/ 45.00 con 80 % de rendimiento."
        clave="todo lo que compras"
        acciones={
          puedeEditar ? (
            <BotonEnlace href="/insumos/nuevo">
              <Plus aria-hidden size={18} strokeWidth={2} /> Agregar insumo
            </BotonEnlace>
          ) : undefined
        }
      />

      <form method="get" action="/insumos" className="vidrio mb-6 grid gap-4 rounded-[var(--radius-tarjeta)] p-4 sm:grid-cols-2 sm:p-5 lg:grid-cols-[2fr_1fr_auto] lg:items-end">
        <Campo etiqueta="Buscar" htmlFor="f-q">
          <Entrada id="f-q" name="q" type="search" defaultValue={q} placeholder="Ej.: pollo" />
        </Campo>
        <Campo etiqueta="Categoría" htmlFor="f-cat">
          <Selector id="f-cat" name="categoria" defaultValue={cat}>
            <option value="">Todas</option>
            {categorias.map((c) => (
              <option key={c.categoria} value={c.categoria}>
                {c.categoria}
              </option>
            ))}
          </Selector>
        </Campo>
        <div className="flex flex-wrap items-center gap-3 sm:col-span-2 lg:col-span-1">
          <label className="flex min-h-12 cursor-pointer items-center gap-2 rounded-full bg-white/70 px-4 font-semibold">
            <input type="checkbox" name="inactivos" value="1" defaultChecked={inactivos} className="size-5 accent-[var(--color-luvio)]" />
            Ver desactivados
          </label>
          <button type="submit" className={claseBoton("principal")}>
            Buscar
          </button>
        </div>
      </form>

      <p className="mb-3 px-1 text-[15px] text-tinta-2">
        <span className="num font-semibold text-tinta">{filas.length}</span> {filas.length === 1 ? "insumo" : "insumos"}
      </p>

      {filas.length === 0 ? (
        <Vacio
          titulo={q || cat ? "No encontramos insumos con esa búsqueda" : "Todavía no tienes insumos"}
          texto={q || cat ? "Prueba con otra palabra o categoría." : "Agrégalos uno por uno o súbelos todos juntos con la plantilla de Excel."}
          accion={puedeEditar && !q && !cat ? <BotonEnlace href="/importar" variante="secundario">Importar desde Excel</BotonEnlace> : undefined}
        />
      ) : (
        <div className="flex flex-col gap-7">
          {[...grupos.entries()].map(([g, lista]) => (
            <section key={g}>
              <h2 className="mb-3 px-1 text-[20px] font-bold">{g}</h2>
              <ul className="grid gap-2 lg:grid-cols-2">
                {lista.map((f) => (
                  <li key={f.id}>
                    <Link href={`/insumos/${f.id}`} className={cx("vidrio presionable flex h-full flex-col gap-2 rounded-[22px] px-4 py-3 hover:bg-white sm:px-5", !f.activo && "opacity-60")}>
                      <div className="flex items-start justify-between gap-3">
                        <p className="min-w-0 font-semibold [overflow-wrap:anywhere]">{f.nombre}</p>
                        <p className="num shrink-0 text-right font-semibold">
                          {solUnitario(f.costo_actual)}
                          <span className="font-normal text-tinta-2"> / {f.unidad_uso}</span>
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[14px] text-tinta-2">
                        <span className="num">
                          Compras {sol(f.precio_compra)} por {cantidad(f.cantidad_compra)} {f.unidad_compra}
                        </span>
                        <span className="num">Rinde {Number(f.rendimiento_pct).toLocaleString("es-PE")} %</span>
                        {Number(f.stock_minimo) > 0 && (
                          <span className="num">
                            Mínimo {cantidad(f.stock_minimo)} {f.unidad_uso}
                          </span>
                        )}
                        {f.proveedor && <span className="[overflow-wrap:anywhere]">{f.proveedor}</span>}
                        {!f.activo && <Pildora tono="gris">Desactivado</Pildora>}
                        <DatoEjemplo si={f.es_ejemplo} />
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
