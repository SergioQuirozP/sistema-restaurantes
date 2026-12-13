"use client";

import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ShoppingBasket } from "lucide-react";
import { registrarCompra, type ResultadoCompra } from "@/app/acciones/carta";
import { Hoja } from "@/components/hoja";
import { Aviso, Boton, Campo, Entrada, Selector, cx } from "@/components/ui";
import { cantidadLegible, costoPorUnidadGrande, sol } from "@/lib/formato";

export interface InsumoCompra {
  id: string;
  nombre: string;
  unidad_compra: string;
  unidad_uso: string;
  precio_compra: string;
  cantidad_compra: string;
  proveedor_id: string | null;
}

/** Botón "+ Registrar compra" y su formulario. Suma al stock y, si el precio cambió, actualiza el costo. */
export function RegistrarCompra({ insumos, proveedores }: { insumos: InsumoCompra[]; proveedores: { id: string; nombre: string }[] }) {
  const [abierto, setAbierto] = useState(false);
  const [resultado, setResultado] = useState<ResultadoCompra | null>(null);
  return (
    <>
      <Boton variante="secundario" onClick={() => setAbierto(true)}>
        <ShoppingBasket aria-hidden size={18} strokeWidth={1.75} /> Registrar compra
      </Boton>
      {abierto && (
        <FormCompra
          insumos={insumos}
          proveedores={proveedores}
          onCerrar={() => setAbierto(false)}
          onListo={(r) => {
            setAbierto(false);
            setResultado(r);
          }}
        />
      )}
      {resultado && <AvisoCompra r={resultado} onCerrar={() => setResultado(null)} />}
    </>
  );
}

function AvisoCompra({ r, onCerrar }: { r: ResultadoCompra; onCerrar: () => void }) {
  const cambio = r.subio || r.bajo;
  return (
    <div className="fixed inset-x-3 bottom-3 z-40 mx-auto max-w-xl sm:bottom-6" role="status">
      <div className="rounded-[24px] bg-white p-4 shadow-[0_24px_60px_-20px_rgba(11,31,58,.45)] sm:p-5">
        <Aviso tono={r.subio ? "atento" : "bien"}>
          <span className="flex flex-col gap-1.5">
            <span className="font-semibold">
              Compra registrada: {r.insumo}. Stock ahora: {cantidadLegible(r.stock, r.unidad_uso)}.
            </span>
            {cambio ? (
              <span>
                El costo {r.subio ? "subió" : "bajó"} de {costoPorUnidadGrande(r.costo_antes, r.unidad_uso)} a{" "}
                <strong>{costoPorUnidadGrande(r.costo_despues, r.unidad_uso)}</strong>.
                {r.platos.length > 0 && (
                  <>
                    {" "}
                    Platos afectados ({r.platos.length}): {r.platos.slice(0, 6).join(", ")}
                    {r.platos.length > 6 ? "…" : "."}{" "}
                    <Link href="/carta?alertas=1" className="font-semibold underline">
                      Ver alertas en la carta
                    </Link>
                  </>
                )}
              </span>
            ) : (
              <span>El precio es el mismo de siempre: el costo no cambió.</span>
            )}
          </span>
        </Aviso>
        <div className="mt-3 flex justify-end">
          <Boton variante="fantasma" onClick={onCerrar}>
            Entendido
          </Boton>
        </div>
      </div>
    </div>
  );
}

function FormCompra({
  insumos,
  proveedores,
  onCerrar,
  onListo,
}: {
  insumos: InsumoCompra[];
  proveedores: { id: string; nombre: string }[];
  onCerrar: () => void;
  onListo: (r: ResultadoCompra) => void;
}) {
  const router = useRouter();
  const [proveedor, setProveedor] = useState("");
  const [insumoId, setInsumoId] = useState("");
  const [cantidad, setCantidad] = useState("");
  const [precio, setPrecio] = useState("");
  const [factura, setFactura] = useState(false);
  const [credito, setCredito] = useState(false);
  const [pagaEl, setPagaEl] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pendiente, iniciar] = useTransition();

  // Primero los insumos que se le compran a ese proveedor.
  const opciones = useMemo(() => {
    const ord = [...insumos].sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
    if (!proveedor) return { suyos: [], otros: ord };
    return { suyos: ord.filter((i) => i.proveedor_id === proveedor), otros: ord.filter((i) => i.proveedor_id !== proveedor) };
  }, [insumos, proveedor]);
  const insumo = insumos.find((i) => i.id === insumoId);
  const nCant = Number(cantidad.replace(",", "."));
  const nPrecio = Number(precio.replace(",", "."));
  const porUnidad = nCant > 0 && nPrecio > 0 ? nPrecio / nCant : null;
  const hoyPorUnidad = insumo ? Number(insumo.precio_compra) / Number(insumo.cantidad_compra) : null;

  function guardar() {
    setError(null);
    if (!insumoId) return setError("Elige el insumo que compraste.");
    if (credito && !pagaEl) return setError("Elige la fecha en que vas a pagar.");
    iniciar(async () => {
      const r = await registrarCompra({ insumoId, proveedorId: proveedor || null, cantidad, precio, conFactura: factura, pagaEl: credito ? pagaEl : null });
      if (!r.ok) return setError(r.error);
      onListo(r.datos!);
      router.refresh();
    });
  }

  return (
    <Hoja titulo="Registrar compra" descripcion="Suma lo que compraste al stock. Si el precio cambió, el costo del insumo se actualiza solo." onCerrar={onCerrar}>
      <Campo etiqueta="¿A quién le compraste?" htmlFor="c-prov">
        <Selector
          id="c-prov"
          value={proveedor}
          onChange={(e) => {
            setProveedor(e.target.value);
            setFactura(Boolean(e.target.value));
          }}
        >
          <option value="">Mercado (sin factura)</option>
          {proveedores.map((p) => (
            <option key={p.id} value={p.id}>
              {p.nombre}
            </option>
          ))}
        </Selector>
      </Campo>
      <Campo etiqueta="Insumo" htmlFor="c-ins">
        <Selector id="c-ins" value={insumoId} onChange={(e) => setInsumoId(e.target.value)}>
          <option value="">Elige el insumo…</option>
          {opciones.suyos.length > 0 && (
            <optgroup label="Se lo compras a este proveedor">
              {opciones.suyos.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.nombre}
                </option>
              ))}
            </optgroup>
          )}
          <optgroup label={opciones.suyos.length ? "Otros insumos" : "Insumos"}>
            {opciones.otros.map((i) => (
              <option key={i.id} value={i.id}>
                {i.nombre}
              </option>
            ))}
          </optgroup>
        </Selector>
      </Campo>
      <div className="grid gap-3 sm:grid-cols-2">
        <Campo etiqueta={`Cantidad${insumo ? ` (en ${insumo.unidad_compra})` : ""}`} htmlFor="c-cant" ayuda="Ej.: 5">
          <Entrada id="c-cant" inputMode="decimal" className="num" value={cantidad} onChange={(e) => setCantidad(e.target.value)} />
        </Campo>
        <Campo etiqueta="Pagaste en total (S/)" htmlFor="c-precio" ayuda="Ej.: 62.50">
          <Entrada id="c-precio" inputMode="decimal" className="num" value={precio} onChange={(e) => setPrecio(e.target.value)} />
        </Campo>
      </div>
      {insumo && (
        <p className="text-[15px] text-tinta-2">
          Hoy está a <span className="num font-semibold text-tinta">{sol(hoyPorUnidad)}</span> por {insumo.unidad_compra}
          {porUnidad !== null && (
            <>
              {" "}
              · esta compra sale a{" "}
              <span className={hoyPorUnidad !== null && porUnidad > hoyPorUnidad + 0.005 ? "num font-semibold text-mal" : "num font-semibold text-bien"}>{sol(porUnidad)}</span> por {insumo.unidad_compra}
            </>
          )}
        </p>
      )}
      <label className="flex min-h-12 cursor-pointer items-start gap-3 rounded-[18px] bg-white/70 px-4 py-3">
        <input type="checkbox" checked={factura} onChange={(e) => setFactura(e.target.checked)} className="mt-1 size-5 accent-[var(--color-luvio)]" />
        <span>
          <span className="font-semibold">Tiene factura (el precio incluye IGV)</span>
          <span className="block text-[15px] text-tinta-2">Si tu local usa crédito fiscal, con factura se descuenta el IGV (18 %). Compra de mercado sin factura: no se descuenta nada.</span>
        </span>
      </label>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 font-semibold">¿Cómo la pagas?</legend>
        <div role="radiogroup" className="grid grid-cols-2 gap-2">
          {[
            { v: false, t: "Ya la pagué" },
            { v: true, t: "La pago después" },
          ].map((o) => (
            <button
              key={o.t}
              type="button"
              role="radio"
              aria-checked={credito === o.v}
              onClick={() => setCredito(o.v)}
              className={cx("presionable min-h-12 rounded-full font-semibold", credito === o.v ? "bg-luvio text-white" : "bg-white text-tinta-2")}
            >
              {o.t}
            </button>
          ))}
        </div>
        {credito && (
          <Campo etiqueta="Fecha en que vas a pagar" htmlFor="c-paga" ayuda="Queda en Proveedores → Por pagar y como recordatorio en el Calendario.">
            <Entrada id="c-paga" type="date" value={pagaEl} onChange={(e) => setPagaEl(e.target.value)} />
          </Campo>
        )}
      </fieldset>
      {error && <Aviso tono="mal">{error}</Aviso>}
      <Boton onClick={guardar} disabled={pendiente} className="w-full">
        {pendiente ? "Guardando…" : "Guardar compra"}
      </Boton>
    </Hoja>
  );
}
