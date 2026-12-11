import Link from "next/link";
import { TrendingUp } from "lucide-react";
import { costoPorUnidadGrande, pct } from "@/lib/formato";
import type { AlertaSubida } from "@/lib/despensa";

/** Aviso claro cuando un insumo subió: cuánto, qué platos lo usan y cuáles quedaron en rojo. */
export function AlertasSubida({ alertas, compacta = false }: { alertas: AlertaSubida[]; compacta?: boolean }) {
  if (!alertas.length) return null;
  return (
    <section aria-label="Insumos que subieron de precio" className="mb-6 flex flex-col gap-3">
      {alertas.map((a) => {
        const rojos = a.platos.filter((p) => p.rojo);
        return (
          <div key={a.insumo_id} role="alert" className="rounded-[22px] border border-atento/30 bg-atento-suave/80 p-4 sm:p-5">
            <div className="flex items-start gap-3">
              <TrendingUp aria-hidden size={22} className="mt-0.5 shrink-0 text-atento" />
              <div className="min-w-0 flex-1">
                <p className="font-semibold [overflow-wrap:anywhere]">
                  {compacta ? "Este insumo" : <Link href={`/insumos/${a.insumo_id}`} className="underline decoration-atento/40 underline-offset-4 hover:decoration-atento">{a.insumo}</Link>} subió{" "}
                  <span className="num">{pct(a.subida_pct)}</span>: de <span className="num">{costoPorUnidadGrande(a.antes, a.unidad)}</span> a{" "}
                  <span className="num">{costoPorUnidadGrande(a.ahora, a.unidad)}</span>.
                </p>
                <p className="mt-1 text-[16px] text-tinta-2">
                  {a.platos.length === 0
                    ? "Ningún plato de la carta lo usa."
                    : rojos.length > 0
                      ? `Afecta a ${a.platos.length} ${a.platos.length === 1 ? "plato" : "platos"}; ${rojos.length} ${rojos.length === 1 ? "quedó" : "quedaron"} en rojo.`
                      : `Afecta a ${a.platos.length} ${a.platos.length === 1 ? "plato" : "platos"}; ninguno quedó en rojo.`}
                </p>
                {a.platos.length > 0 && (
                  <ul className="mt-2 flex flex-wrap gap-1.5">
                    {a.platos.slice(0, 12).map((p) => (
                      <li key={p.producto_id}>
                        <Link
                          href={`/carta/${p.producto_id}`}
                          className={
                            p.rojo
                              ? "inline-flex min-h-9 items-center gap-1.5 rounded-full bg-mal-suave px-3 text-[15px] font-semibold text-mal hover:bg-mal/15"
                              : "inline-flex min-h-9 items-center rounded-full bg-white/80 px-3 text-[15px] font-semibold text-tinta-2 hover:bg-white"
                          }
                        >
                          {p.rojo && <span aria-hidden className="size-2 rounded-full bg-mal" />}
                          {p.producto}
                          {p.rojo && <span className="sr-only"> (en rojo)</span>}
                        </Link>
                      </li>
                    ))}
                    {a.platos.length > 12 && <li className="self-center text-[15px] text-tinta-2">y {a.platos.length - 12} más</li>}
                  </ul>
                )}
              </div>
            </div>
          </div>
        );
      })}
    </section>
  );
}
