import type { Metadata } from "next";
import Link from "next/link";
import { consultar, requerirOperador } from "@/lib/auth/contexto";
import { menuPara } from "@/lib/navegacion";
import { puedeVerCosteo } from "@/lib/auth/permisos";
import { pct } from "@/lib/formato";
import { Encabezado, Tarjeta } from "@/components/ui";

export const metadata: Metadata = { title: "Inicio" };

const DESCRIPCION: Record<string, string> = {
  "/costeo": "Cuánto ganas por plato en salón, PedidosYa y Rappi, y qué platos se pasan del food cost.",
  "/carta": "Tus platos, sus recetas, precios por canal, extras y combos.",
  "/insumos": "Lo que compras: precio, rendimiento y cuánto cuesta cada gramo que usas.",
  "/subrecetas": "Preparaciones base como salsas o aderezos, con su costo por porción.",
  "/proveedores": "A quién le compras cada insumo y cómo contactarlo.",
  "/importar": "Sube la plantilla de Excel para cargar o actualizar todo de una vez.",
  "/configuracion": "Locales, impuestos, canales, medios de pago, mesas, usuarios y umbrales.",
  "/bitacora": "Quién cambió qué y cuándo: precios, recetas y configuración.",
};

export default async function PaginaInicio() {
  const { operador, restaurante } = await requerirOperador();
  const items = menuPara(operador.rol).filter((i) => i.href !== "/inicio");
  const primerNombre = operador.nombre.split(" ")[0];

  let resumen: { productos: number; sobre: number; promedio: string | null; umbral: string } | null = null;
  if (puedeVerCosteo(operador.rol)) {
    const [r] = await consultar((c) =>
      c.q<{ productos: number; sobre: number; promedio: string | null; umbral: string }>(
        `select count(distinct producto_id)::int as productos,
                count(distinct producto_id) filter (where sobre_umbral)::int as sobre,
                round(avg(food_cost_pct), 1)::text as promedio,
                max(food_cost_max_pct)::text as umbral
           from v_costeo where restaurante_id = $1`,
        [restaurante.id],
      ),
    );
    resumen = r;
  }

  return (
    <>
      <Encabezado
        titulo={`Hola, ${primerNombre}`}
        proposito="Desde aquí entras a todo lo que puedes hacer como {clave} en este local. Ej.: revisar el costeo antes de cambiar un precio."
        clave={operador.rol === "soporte" ? "soporte de Luvio" : operador.rol}
      />

      {resumen && resumen.productos > 0 && (
        <Tarjeta className="entrada-2 mb-6">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
            <div className="max-w-xl">
              <h2 className="text-[26px] leading-tight font-bold tracking-[-0.02em]">
                {resumen.sobre === 0
                  ? "Toda tu carta está dentro del food cost"
                  : resumen.sobre === 1
                    ? "1 plato se pasa del food cost en algún canal"
                    : `${resumen.sobre} platos se pasan del food cost en algún canal`}
              </h2>
              <p className="mt-2 text-tinta-2">
                Tu límite es {pct(resumen.umbral, 0)} del precio sin impuestos. El promedio de la carta está en{" "}
                <strong className="num text-tinta">{pct(resumen.promedio)}</strong>.
              </p>
            </div>
            <Link
              href="/costeo?orden=food_cost&dir=desc"
              className="presionable inline-flex min-h-12 items-center justify-center rounded-full bg-luvio px-6 font-semibold text-white hover:bg-luvio-hondo"
            >
              Ver los platos en rojo
            </Link>
          </div>
        </Tarjeta>
      )}

      <ul className="entrada-3 grid gap-3 md:grid-cols-2">
        {items.map((i) => (
          <li key={i.href}>
            <Link
              href={i.href}
              className="presionable vidrio flex h-full min-h-24 flex-col justify-center gap-1 rounded-[26px] px-6 py-5 hover:bg-white"
            >
              <span className="font-[family-name:var(--font-titulo)] text-[22px] font-bold tracking-[-0.02em]">
                {i.texto} <span aria-hidden className="text-luvio">→</span>
              </span>
              <span className="text-[16px] text-tinta-2">{DESCRIPCION[i.href]}</span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
