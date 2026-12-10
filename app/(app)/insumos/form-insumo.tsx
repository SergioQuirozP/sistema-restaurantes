"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { guardarInsumo, type InsumoForm } from "@/app/acciones/carta";
import { costoUso, factorUnidad, type Unidad } from "@/lib/calculos/costeo";
import { Aviso, Boton, Campo, Entrada, Selector, cx } from "@/components/ui";
import { cantidadLegible, costoPorUnidadGrande, exacto, sol } from "@/lib/formato";
import { ConExacto } from "@/components/numero";

const NOMBRE_UNIDAD: Record<string, string> = { g: "g (gramos)", kg: "kg (kilos)", oz: "oz (onzas)", ml: "ml (mililitros)", l: "litros", und: "unidades" };

export function FormInsumo({
  id,
  inicial,
  unidades,
  proveedores,
  categorias,
  credito,
  puedeEditar,
}: {
  id: string | null;
  inicial: InsumoForm;
  unidades: Unidad[];
  proveedores: { id: string; nombre: string }[];
  categorias: string[];
  credito: { usa: boolean; igv: string };
  puedeEditar: boolean;
}) {
  const [f, setF] = useState(inicial);
  const [motivo, setMotivo] = useState("");
  const [mensaje, setMensaje] = useState<{ tono: "bien" | "mal"; texto: string } | null>(null);
  const [pendiente, iniciar] = useTransition();
  const router = useRouter();
  const mapa = useMemo(() => new Map(unidades.map((u) => [u.codigo, u])), [unidades]);
  const automatico = factorUnidad(mapa, f.unidad_compra, f.unidad_uso);
  const factor = automatico ? automatico.toString() : f.factor_conversion;
  const cambiado = JSON.stringify(f) !== JSON.stringify(inicial);

  let vista: string | null = null;
  try {
    const n = (s: string) => Number(String(s).replace(",", "."));
    if (n(f.cantidad_compra) > 0 && n(factor) > 0 && n(f.rendimiento_pct) > 0 && n(f.precio_compra) >= 0) {
      vista = costoUso({
        precio: n(f.precio_compra),
        cantidad: n(f.cantidad_compra),
        factor: n(factor),
        rendimientoPct: n(f.rendimiento_pct),
        precioIncluyeIgv: f.precio_incluye_igv,
        usaCreditoFiscal: credito.usa,
        igvComprasPct: credito.igv,
      }).toString();
    }
  } catch {
    vista = null;
  }

  const set = (k: keyof InsumoForm) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setF((x) => ({ ...x, [k]: e.target.type === "checkbox" ? (e.target as HTMLInputElement).checked : e.target.value }));

  function guardar(e: React.FormEvent) {
    e.preventDefault();
    iniciar(async () => {
      const r = await guardarInsumo(id, { ...f, factor_conversion: factor }, motivo);
      if (!r.ok) return setMensaje({ tono: "mal", texto: r.error });
      setMensaje({ tono: "bien", texto: r.mensaje ?? "Guardado." });
      setMotivo("");
      if (!id && r.datos) router.push(`/insumos/${r.datos.id}`);
      else router.refresh();
    });
  }

  const dis = !puedeEditar;
  return (
    <form onSubmit={guardar} className="flex flex-col gap-6">
      <div className="grid gap-5 md:grid-cols-2">
        <Campo etiqueta="Nombre" htmlFor="i-nombre" ayuda="Como lo compras. Ej.: Papa amarilla">
          <Entrada id="i-nombre" value={f.nombre} onChange={set("nombre")} maxLength={120} disabled={dis} required />
        </Campo>
        <Campo etiqueta="Categoría" htmlFor="i-cat" ayuda="Para ordenar la lista. Ej.: Verduras, Carnes, Empaques">
          <Entrada id="i-cat" value={f.categoria} onChange={set("categoria")} list="categorias-insumo" maxLength={60} disabled={dis} required />
          <datalist id="categorias-insumo">
            {categorias.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </Campo>
      </div>

      <fieldset className="rounded-[24px] bg-cielo/60 p-4 sm:p-5">
        <legend className="px-2 text-[18px] font-bold">Cómo lo compras</legend>
        <div className="mt-2 grid gap-5 md:grid-cols-3">
          <Campo etiqueta="Precio que pagas" htmlFor="i-precio" ayuda="Lo que dice la boleta o factura. Ej.: S/ 45.00">
            <div className="relative">
              <span className="pointer-events-none absolute top-1/2 left-5 -translate-y-1/2 font-semibold text-tinta-2">S/</span>
              <Entrada id="i-precio" inputMode="decimal" className="num pl-12" value={f.precio_compra} onChange={set("precio_compra")} disabled={dis} required />
            </div>
          </Campo>
          <Campo etiqueta="Por esta cantidad" htmlFor="i-cant" ayuda="Ej.: un saco de 25">
            <Entrada id="i-cant" inputMode="decimal" className="num" value={f.cantidad_compra} onChange={set("cantidad_compra")} disabled={dis} required />
          </Campo>
          <Campo etiqueta="En esta unidad" htmlFor="i-ucompra" ayuda="Ej.: kg (kilo) o und (unidad)">
            <Selector id="i-ucompra" value={f.unidad_compra} onChange={set("unidad_compra")} disabled={dis}>
              {unidades.map((u) => (
                <option key={u.codigo} value={u.codigo}>
                  {NOMBRE_UNIDAD[u.codigo] ?? u.codigo}
                </option>
              ))}
            </Selector>
          </Campo>
        </div>
        {Number(f.cantidad_compra) > 0 && Number(f.precio_compra) >= 0 && f.precio_compra !== "" && (
          <p className="num mt-3 px-1 text-[15px] text-tinta-2" aria-live="polite">
            Lo compras a <strong className="text-tinta">{sol(f.precio_compra)} por {cantidadLegible(f.cantidad_compra, f.unidad_compra)}</strong>
          </p>
        )}
        <label className={cx("mt-4 flex min-h-12 cursor-pointer items-start gap-3 rounded-[20px] bg-white/70 px-4 py-3", dis && "opacity-60")}>
          <input type="checkbox" checked={f.precio_incluye_igv} onChange={set("precio_incluye_igv")} disabled={dis} className="mt-0.5 size-6 shrink-0 accent-[var(--color-luvio)]" />
          <span>
            <span className="block font-semibold">El precio incluye IGV</span>
            <span className="block text-[15px] text-tinta-2">
              {credito.usa ? `Como usas crédito fiscal, le quitamos el IGV (${credito.igv} %) para calcular tu costo.` : "Como no usas crédito fiscal, el IGV es parte de tu costo."}
            </span>
          </span>
        </label>
      </fieldset>

      <fieldset className="rounded-[24px] bg-cielo/60 p-4 sm:p-5">
        <legend className="px-2 text-[18px] font-bold">Cómo lo usas en las recetas</legend>
        <div className="mt-2 grid gap-5 md:grid-cols-3">
          <Campo etiqueta="Unidad de uso" htmlFor="i-uuso" ayuda="La que pones en las recetas. Ej.: g (gramos)">
            <Selector id="i-uuso" value={f.unidad_uso} onChange={set("unidad_uso")} disabled={dis}>
              {unidades.map((u) => (
                <option key={u.codigo} value={u.codigo}>
                  {NOMBRE_UNIDAD[u.codigo] ?? u.codigo}
                </option>
              ))}
            </Selector>
          </Campo>
          <Campo
            etiqueta={`Cuántos ${f.unidad_uso} trae 1 ${f.unidad_compra}`}
            htmlFor="i-factor"
            ayuda={automatico ? "Se calcula solo porque las unidades son del mismo tipo." : "Ej.: 1 und de pollo pesa 1,800 g → pon 1800"}
          >
            <Entrada id="i-factor" inputMode="decimal" className="num" value={factor} onChange={set("factor_conversion")} disabled={dis || !!automatico} required />
          </Campo>
          <Campo etiqueta="Rendimiento" htmlFor="i-rend" ayuda="Lo que aprovechas después de pelar o limpiar. Ej.: papa 80 %">
            <div className="relative">
              <Entrada id="i-rend" inputMode="decimal" className="num pr-11" value={f.rendimiento_pct} onChange={set("rendimiento_pct")} disabled={dis} required />
              <span className="pointer-events-none absolute top-1/2 right-5 -translate-y-1/2 font-semibold text-tinta-2">%</span>
            </div>
          </Campo>
        </div>
        <p className="mt-5 rounded-[20px] bg-white/80 px-5 py-4 text-[17px]" aria-live="polite">
          Después de limpiar, te cuesta{" "}
          <span className="num resaltado font-bold">{vista === null ? "—" : <ConExacto exacto={exacto(vista, f.unidad_uso)}>{costoPorUnidadGrande(vista, f.unidad_uso)}</ConExacto>}</span>
        </p>
      </fieldset>

      <div className="grid gap-5 md:grid-cols-3">
        <Campo etiqueta="Stock mínimo" htmlFor="i-min" ayuda={`En ${f.unidad_uso}. Avisa cuando quede menos. Ej.: 5000`}>
          <Entrada id="i-min" inputMode="decimal" className="num" value={f.stock_minimo} onChange={set("stock_minimo")} disabled={dis} />
        </Campo>
        <Campo etiqueta="Proveedor (opcional)" htmlFor="i-prov" ayuda="A quién se lo compras normalmente.">
          <Selector id="i-prov" value={f.proveedor_id} onChange={set("proveedor_id")} disabled={dis}>
            <option value="">Ninguno</option>
            {proveedores.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nombre}
              </option>
            ))}
          </Selector>
        </Campo>
        <label className={cx("flex min-h-12 cursor-pointer items-start gap-3 self-end rounded-[20px] bg-white/70 px-4 py-3", dis && "opacity-60")}>
          <input type="checkbox" checked={f.perecible} onChange={set("perecible")} disabled={dis} className="mt-0.5 size-6 shrink-0 accent-[var(--color-luvio)]" />
          <span>
            <span className="block font-semibold">Se malogra rápido</span>
            <span className="block text-[15px] text-tinta-2">Ej.: carnes, verduras de hoja.</span>
          </span>
        </label>
      </div>

      {puedeEditar && id && cambiado && (
        <Campo etiqueta="Motivo del cambio" htmlFor="i-motivo" ayuda="Queda en la bitácora. Ej.: El proveedor subió el precio del saco">
          <Entrada id="i-motivo" value={motivo} onChange={(e) => setMotivo(e.target.value)} maxLength={200} required />
        </Campo>
      )}
      {mensaje && <Aviso tono={mensaje.tono}>{mensaje.texto}</Aviso>}
      {puedeEditar && (
        <div className="flex flex-wrap gap-3">
          <Boton type="submit" disabled={pendiente || (!!id && !cambiado)}>
            {pendiente ? "Guardando…" : id ? "Guardar cambios" : "Agregar insumo"}
          </Boton>
          {id && cambiado && (
            <Boton variante="fantasma" onClick={() => setF(inicial)}>
              Deshacer
            </Boton>
          )}
        </div>
      )}
    </form>
  );
}
