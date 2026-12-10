import Link from "next/link";
import { redirect } from "next/navigation";
import { consultar, requerirOperador } from "@/lib/auth/contexto";
import { puedeVerCosteo } from "@/lib/auth/permisos";
import { pct, pctCorto, sol } from "@/lib/formato";
import { BotonEnlace, Campo, DatoEjemplo, Encabezado, Selector, Semaforo, Tarjeta, Vacio, claseBoton, cx } from "@/components/ui";

export const metadata = { title: "Costeo" };

interface FilaCosteo {
  producto_id: string;
  producto: string;
  categoria_id: string;
  categoria: string;
  canal_id: string;
  canal: string;
  precio: string | null;
  precio_neto: string | null;
  costo: string;
  margen: string | null;
  margen_pct: string | null;
  food_cost_pct: string | null;
  food_cost_max_pct: string;
  sobre_umbral: boolean;
  es_ejemplo: boolean;
  tasa_total_pct: string;
}

const COLUMNAS = [
  { id: "producto", texto: "Producto", num: false },
  { id: "canal", texto: "Canal", num: false },
  { id: "precio", texto: "Precio", num: true },
  { id: "costo", texto: "Costo", num: true },
  { id: "margen", texto: "Ganas", num: true },
  { id: "margen_pct", texto: "Margen", num: true },
  { id: "food_cost", texto: "Food cost", num: true },
] as const;
type Orden = (typeof COLUMNAS)[number]["id"];

function valorOrden(f: FilaCosteo, o: Orden): number | string {
  switch (o) {
    case "producto":
      return f.producto.toLowerCase();
    case "canal":
      return f.canal.toLowerCase();
    case "precio":
      return f.precio === null ? -Infinity : Number(f.precio);
    case "costo":
      return Number(f.costo);
    case "margen":
      return f.margen === null ? -Infinity : Number(f.margen);
    case "margen_pct":
      return f.margen_pct === null ? -Infinity : Number(f.margen_pct);
    case "food_cost":
      return f.food_cost_pct === null ? -Infinity : Number(f.food_cost_pct);
  }
}

export default async function Costeo({ searchParams }: PageProps<"/costeo">) {
  const ctx = await requerirOperador();
  if (!puedeVerCosteo(ctx.operador.rol)) redirect("/inicio");
  const sp = await searchParams;
  const cat = typeof sp.categoria === "string" ? sp.categoria : "";
  const canal = typeof sp.canal === "string" ? sp.canal : "";
  const orden: Orden = (COLUMNAS.find((c) => c.id === sp.orden)?.id ?? "producto") as Orden;
  const dir = sp.dir === "desc" ? "desc" : "asc";
  const soloRojo = sp.rojo === "1";

  const todas = await consultar((c, x) => c.q<FilaCosteo>("select * from v_costeo where restaurante_id = $1", [x.restaurante.id]));
  const categorias = [...new Map(todas.map((f) => [f.categoria_id, f.categoria])).entries()];
  const canales = [...new Map(todas.map((f) => [f.canal_id, f.canal])).entries()];
  const umbral = todas[0]?.food_cost_max_pct ?? "35";

  let filas = todas.filter((f) => (!cat || f.categoria_id === cat) && (!canal || f.canal_id === canal) && (!soloRojo || f.sobre_umbral));
  filas = [...filas].sort((a, b) => {
    const va = valorOrden(a, orden);
    const vb = valorOrden(b, orden);
    const r = typeof va === "string" ? va.localeCompare(String(vb), "es") : (va as number) - (vb as number);
    return dir === "asc" ? r : -r;
  });

  // KPIs sobre lo filtrado (sin el filtro "solo rojo", para no sesgar el promedio).
  const base = todas.filter((f) => (!cat || f.categoria_id === cat) && (!canal || f.canal_id === canal));
  const conPrecio = base.filter((f) => f.food_cost_pct !== null);
  const promedio = conPrecio.length ? conPrecio.reduce((s, f) => s + Number(f.food_cost_pct), 0) / conPrecio.length : null;
  const enRojo = new Set(base.filter((f) => f.sobre_umbral).map((f) => f.producto_id)).size;
  const productos = new Set(base.map((f) => f.producto_id)).size;
  const porMargen = conPrecio.filter((f) => f.margen_pct !== null).sort((a, b) => Number(b.margen_pct) - Number(a.margen_pct));
  const mejor = porMargen[0];
  const peor = porMargen[porMargen.length - 1];
  const sinPrecio = base.filter((f) => f.precio === null).length;

  const enlace = (extra: Record<string, string>) => {
    const u = new URLSearchParams();
    const todo = { categoria: cat, canal, orden, dir, rojo: soloRojo ? "1" : "", ...extra };
    for (const [k, v] of Object.entries(todo)) if (v) u.set(k, v);
    return `/costeo?${u.toString()}`;
  };

  return (
    <div>
      <Encabezado
        titulo="Costeo"
        proposito="Aquí ves {clave} en cada canal, ya sin impuestos ni comisiones. Ej.: una hamburguesa a S/ 18.90 en Rappi puede dejarte menos que a S/ 15.00 en salón."
        clave="cuánto ganas por plato"
        acciones={<BotonEnlace href="/importar" variante="secundario">Exportar carta y costeo</BotonEnlace>}
      />

      <section aria-label="Resumen" className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Indicador titulo="Food cost promedio" valor={promedio === null ? "—" : pctCorto(promedio)} nota={`Tu límite: ${pct(umbral, 0)}`} tono={promedio !== null && promedio > Number(umbral) ? "mal" : "normal"} />
        <Indicador
          titulo="Platos sobre el límite"
          valor={`${enRojo}`}
          nota={`de ${productos} platos`}
          tono={enRojo > 0 ? "mal" : "bien"}
          href={enRojo > 0 ? enlace({ rojo: "1", orden: "food_cost", dir: "desc" }) : undefined}
        />
        <Indicador titulo="Mejor margen" valor={mejor ? pctCorto(mejor.margen_pct!) : "—"} nota={mejor ? `${mejor.producto} · ${mejor.canal}` : ""} />
        <Indicador titulo="Peor margen" valor={peor ? pctCorto(peor.margen_pct!) : "—"} nota={peor ? `${peor.producto} · ${peor.canal}` : ""} tono={peor && Number(peor.margen_pct) < 0 ? "mal" : "normal"} />
      </section>

      <Tarjeta className="mb-5 !p-4 sm:!p-5">
        <form method="get" action="/costeo" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_auto] lg:items-end">
          <input type="hidden" name="orden" value={orden} />
          <input type="hidden" name="dir" value={dir} />
          <Campo etiqueta="Categoría" htmlFor="f-cat">
            <Selector id="f-cat" name="categoria" defaultValue={cat}>
              <option value="">Todas</option>
              {categorias.map(([id, n]) => (
                <option key={id} value={id}>
                  {n}
                </option>
              ))}
            </Selector>
          </Campo>
          <Campo etiqueta="Canal" htmlFor="f-canal">
            <Selector id="f-canal" name="canal" defaultValue={canal}>
              <option value="">Todos</option>
              {canales.map(([id, n]) => (
                <option key={id} value={id}>
                  {n}
                </option>
              ))}
            </Selector>
          </Campo>
          <div className="flex flex-wrap items-center gap-3 sm:col-span-2 lg:col-span-1">
            <label className="flex min-h-12 cursor-pointer items-center gap-2 rounded-full bg-white/70 px-4 font-semibold">
              <input type="checkbox" name="rojo" value="1" defaultChecked={soloRojo} className="size-5 accent-[var(--color-luvio)]" />
              Solo en rojo
            </label>
            <button type="submit" className={claseBoton("principal")}>
              Filtrar
            </button>
          </div>
        </form>
      </Tarjeta>

      {sinPrecio > 0 && (
        <p className="mb-4 px-1 text-[15px] text-tinta-2">
          {sinPrecio} {sinPrecio === 1 ? "combinación no tiene" : "combinaciones no tienen"} precio en ese canal. Aparecen como &quot;Sin precio&quot;.
        </p>
      )}

      {filas.length === 0 ? (
        <Vacio titulo="No hay platos con esos filtros" texto="Prueba con otra categoría o canal." accion={<BotonEnlace href="/costeo" variante="secundario">Quitar filtros</BotonEnlace>} />
      ) : (
        <>
        <ul className="flex flex-col gap-2 md:hidden">
          {filas.map((f) => (
            <li key={`m-${f.producto_id}-${f.canal_id}`}>
              <Link href={`/costeo/${f.producto_id}`} className="vidrio presionable block rounded-[22px] px-4 py-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-semibold [overflow-wrap:anywhere]">{f.producto}</p>
                    <p className="text-[14px] text-tinta-2">{f.canal}</p>
                  </div>
                  <Semaforo valor={f.food_cost_pct} umbral={f.food_cost_max_pct} />
                </div>
                <dl className="num mt-2 grid grid-cols-3 gap-2 text-[14px]">
                  <div>
                    <dt className="text-tinta-2">Precio</dt>
                    <dd className="font-semibold">{f.precio === null ? "Sin precio" : sol(f.precio)}</dd>
                  </div>
                  <div>
                    <dt className="text-tinta-2">Costo</dt>
                    <dd className="font-semibold">{sol(f.costo)}</dd>
                  </div>
                  <div>
                    <dt className="text-tinta-2">Ganas</dt>
                    <dd className={cx("font-semibold", f.margen !== null && Number(f.margen) < 0 && "text-mal")}>{f.margen === null ? "—" : sol(f.margen)}</dd>
                  </div>
                </dl>
              </Link>
            </li>
          ))}
        </ul>
        <div className="vidrio hidden overflow-hidden rounded-[var(--radius-tarjeta)] md:block">
          <div className="max-h-[70vh] overflow-auto">
            <table className="tabla w-full min-w-[860px]">
              <thead className="sticky top-0 z-10">
                <tr>
                  {COLUMNAS.map((c) => {
                    const activa = orden === c.id;
                    const siguiente = activa && dir === "asc" ? "desc" : activa ? "asc" : c.num ? "desc" : "asc";
                    return (
                      <th key={c.id} scope="col" aria-sort={activa ? (dir === "asc" ? "ascending" : "descending") : "none"} className={cx(c.num && "text-right", c.id === "producto" && "sticky left-0 z-20")}>
                        <Link href={enlace({ orden: c.id, dir: siguiente })} scroll={false} className={cx("inline-flex min-h-10 items-center gap-1 hover:text-luvio", activa && "text-luvio")}>
                          {c.texto}
                          <span aria-hidden className="text-[12px]">
                            {activa ? (dir === "asc" ? "▲" : "▼") : ""}
                          </span>
                        </Link>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                {filas.map((f) => (
                  <tr key={`${f.producto_id}-${f.canal_id}`}>
                    <th scope="row" className="sticky left-0 z-[1] max-w-[280px] bg-white/95">
                      <Link href={`/costeo/${f.producto_id}`} className="font-semibold [overflow-wrap:anywhere] hover:text-luvio">
                        {f.producto}
                      </Link>
                      <span className="mt-0.5 flex flex-wrap items-center gap-2 text-[13px] font-normal text-tinta-2">
                        {f.categoria}
                        <DatoEjemplo si={f.es_ejemplo} />
                      </span>
                    </th>
                    <td>{f.canal}</td>
                    <td className="num text-right">{f.precio === null ? <span className="text-tinta-3">Sin precio</span> : sol(f.precio)}</td>
                    <td className="num text-right">{sol(f.costo)}</td>
                    <td className={cx("num text-right font-semibold", f.margen !== null && Number(f.margen) < 0 && "text-mal")}>{f.margen === null ? "—" : sol(f.margen)}</td>
                    <td className="num text-right">{f.margen_pct === null ? "—" : pctCorto(f.margen_pct)}</td>
                    <td className="text-right">
                      <Semaforo valor={f.food_cost_pct} umbral={f.food_cost_max_pct} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        </>
      )}
      <p className="mt-4 px-1 text-[15px] text-tinta-2">
        Margen = precio sin IGV ni IPM − costo de la receta − comisión del canal − comisión del medio de pago. Food cost = costo ÷ precio sin impuestos. Verde: dentro de tu límite;
        ámbar: a 5 puntos o menos; rojo: lo pasa.
      </p>
    </div>
  );
}

function Indicador({ titulo, valor, nota, tono = "normal", href }: { titulo: string; valor: string; nota: string; tono?: "normal" | "bien" | "mal"; href?: string }) {
  const cuerpo = (
    <>
      <p className="text-[15px] font-semibold text-tinta-2">{titulo}</p>
      <p className={cx("num mt-1 font-[family-name:var(--font-titulo)] text-[30px] leading-[1.05] font-bold tracking-[-0.03em] whitespace-normal sm:text-[36px] xl:text-[40px]", tono === "mal" ? "text-mal" : tono === "bien" ? "text-bien" : "text-tinta")}>
        {valor}
      </p>
      <p className="mt-2 text-[14px] leading-snug text-tinta-2 [overflow-wrap:anywhere]">{nota}</p>
    </>
  );
  const clase = "vidrio flex flex-col rounded-[24px] p-4 sm:p-5";
  return href ? (
    <Link href={href} className={cx(clase, "presionable hover:bg-white")}>
      {cuerpo}
      <span className="mt-2 text-[14px] font-semibold text-luvio">Ver cuáles →</span>
    </Link>
  ) : (
    <div className={clase}>{cuerpo}</div>
  );
}
