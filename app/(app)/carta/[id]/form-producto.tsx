"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Plus, X } from "lucide-react";
import { guardarPrecios, guardarProducto, type ProductoForm } from "@/app/acciones/carta";
import { EditorReceta, costoLinea, type Componente, type UnidadSimple } from "@/components/editor-receta";
import { Aviso, Boton, Campo, Entrada, Selector, Tarjeta, cx } from "@/components/ui";

export interface CanalPrecio {
  canal_id: string;
  canal: string;
  precio: string;
  tasa: number; // IGV + IPM en %
  comision: number; // % del canal
}

const soles = (n: number) => `S/ ${n.toLocaleString("es-PE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export function FormProducto({
  id,
  inicial,
  categorias,
  grupos,
  productos,
  costosProducto,
  componentes,
  unidades,
  canales,
  umbral,
  puedeEditar,
}: {
  id: string | null;
  inicial: ProductoForm;
  categorias: { id: string; nombre: string }[];
  grupos: { id: string; nombre: string; detalle: string }[];
  productos: { id: string; nombre: string }[];
  costosProducto: Record<string, number>;
  componentes: Componente[];
  unidades: UnidadSimple[];
  canales: CanalPrecio[];
  umbral: number;
  puedeEditar: boolean;
}) {
  const [f, setF] = useState(inicial);
  const [motivo, setMotivo] = useState("");
  const [precios, setPrecios] = useState(canales.map((c) => ({ canal_id: c.canal_id, precio: c.precio })));
  const [motivoPrecio, setMotivoPrecio] = useState("");
  const [mensaje, setMensaje] = useState<{ tono: "bien" | "mal"; texto: string } | null>(null);
  const [mensajePrecio, setMensajePrecio] = useState<{ tono: "bien" | "mal"; texto: string } | null>(null);
  const [pendiente, iniciar] = useTransition();
  const router = useRouter();
  const cambiado = JSON.stringify(f) !== JSON.stringify(inicial);
  const preciosCambiados = precios.some((p, i) => p.precio !== canales[i].precio);
  const dis = !puedeEditar;

  const costoReceta = f.items.reduce((s, it) => s + (costoLinea(it, componentes.find((c) => c.id === it.id && c.tipo === it.tipo), unidades) ?? 0), 0);
  const costoCombo = f.combo.reduce((s, c) => s + (costosProducto[c.producto_id] ?? 0) * (Number(String(c.cantidad).replace(",", ".")) || 0), 0);
  const costo = costoReceta + (f.tipo === "combo" ? costoCombo : 0);

  function guardar(e: React.FormEvent) {
    e.preventDefault();
    iniciar(async () => {
      const r = await guardarProducto(id, f, motivo);
      if (!r.ok) return setMensaje({ tono: "mal", texto: r.error });
      setMensaje({ tono: "bien", texto: r.mensaje ?? "Guardado." });
      setMotivo("");
      if (!id && r.datos) router.push(`/carta/${r.datos.id}`);
      else router.refresh();
    });
  }

  function guardarGrilla(e: React.FormEvent) {
    e.preventDefault();
    if (!id) return;
    iniciar(async () => {
      const r = await guardarPrecios(id, precios, motivoPrecio);
      if (!r.ok) return setMensajePrecio({ tono: "mal", texto: r.error });
      setMensajePrecio({ tono: "bien", texto: r.mensaje ?? "Guardado." });
      setMotivoPrecio("");
      router.refresh();
    });
  }

  return (
    <div className="flex flex-col gap-6">
      <form onSubmit={guardar} className="flex flex-col gap-6">
        <Tarjeta>
          <p className="num text-[40px] leading-none font-bold text-luvio/25" aria-hidden>
            01
          </p>
          <h2 className="mt-1 text-[22px] font-bold">Datos del producto</h2>
          <div className="mt-4 grid gap-5 md:grid-cols-2">
            <Campo etiqueta="Nombre" htmlFor="p-nombre" ayuda="Como aparece en la carta. Ej.: 1/4 de pollo a la brasa">
              <Entrada id="p-nombre" value={f.nombre} onChange={(e) => setF({ ...f, nombre: e.target.value })} maxLength={120} disabled={dis} required />
            </Campo>
            <Campo etiqueta="Categoría" htmlFor="p-cat" ayuda="Dónde lo encuentra el mozo. Ej.: Broaster">
              <Selector id="p-cat" value={f.categoria_id} onChange={(e) => setF({ ...f, categoria_id: e.target.value })} disabled={dis} required>
                <option value="">Elige una categoría</option>
                {categorias.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nombre}
                  </option>
                ))}
              </Selector>
            </Campo>
            <Campo etiqueta="Tipo" htmlFor="p-tipo" ayuda="Combo: junta varios productos a un solo precio.">
              <Selector id="p-tipo" value={f.tipo} onChange={(e) => setF({ ...f, tipo: e.target.value as ProductoForm["tipo"] })} disabled={dis}>
                <option value="plato">Plato</option>
                <option value="bebida">Bebida</option>
                <option value="combo">Combo</option>
                <option value="menu">Menú</option>
              </Selector>
            </Campo>
            <Campo etiqueta="Descripción (opcional)" htmlFor="p-desc" ayuda="Lo que lleva, para el cliente. Ej.: con papas y ensalada">
              <Entrada id="p-desc" value={f.descripcion} onChange={(e) => setF({ ...f, descripcion: e.target.value })} maxLength={300} disabled={dis} />
            </Campo>
          </div>
        </Tarjeta>

        <Tarjeta>
          <p className="num text-[40px] leading-none font-bold text-luvio/25" aria-hidden>
            02
          </p>
          <h2 className="mt-1 text-[22px] font-bold">Receta</h2>
          <p className="mt-1 mb-4 text-tinta-2">Lo que lleva una porción. El costo se calcula mientras escribes. Ej.: 250 g de pollo, 200 g de papa, 30 g de ensalada.</p>
          <EditorReceta items={f.items} onCambio={(items) => setF({ ...f, items })} componentes={componentes} unidades={unidades} deshabilitado={dis} />

          {f.tipo === "combo" && (
            <div className="mt-6">
              <h3 className="text-[19px] font-bold">Productos del combo</h3>
              <p className="mt-1 mb-3 text-tinta-2">Su costo se suma al de la receta. Ej.: 1 hamburguesa + 1 gaseosa.</p>
              <ul className="flex flex-col gap-2">
                {f.combo.map((c, i) => (
                  <li key={i} className="grid gap-2 rounded-[22px] bg-white/80 p-3 sm:grid-cols-[minmax(0,1fr)_110px_120px_48px] sm:items-center">
                    <label className="sr-only" htmlFor={`combo-${i}`}>
                      Producto {i + 1}
                    </label>
                    <Selector
                      id={`combo-${i}`}
                      value={c.producto_id}
                      disabled={dis}
                      onChange={(e) => setF({ ...f, combo: f.combo.map((x, k) => (k === i ? { ...x, producto_id: e.target.value } : x)) })}
                    >
                      <option value="">Elige un producto</option>
                      {productos
                        .filter((p) => p.id !== id)
                        .map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.nombre}
                          </option>
                        ))}
                    </Selector>
                    <label className="sr-only" htmlFor={`combo-cant-${i}`}>
                      Cantidad
                    </label>
                    <Entrada
                      id={`combo-cant-${i}`}
                      inputMode="decimal"
                      className="num text-right"
                      value={c.cantidad}
                      disabled={dis}
                      onChange={(e) => setF({ ...f, combo: f.combo.map((x, k) => (k === i ? { ...x, cantidad: e.target.value } : x)) })}
                    />
                    <p className="num px-2 text-right font-semibold">{soles((costosProducto[c.producto_id] ?? 0) * (Number(c.cantidad) || 0))}</p>
                    {!dis && (
                      <button
                        type="button"
                        aria-label="Quitar del combo"
                        onClick={() => setF({ ...f, combo: f.combo.filter((_, k) => k !== i) })}
                        className="presionable flex size-12 items-center justify-center justify-self-end rounded-full text-tinta-2 hover:bg-mal-suave hover:text-mal"
                      >
                        <X size={20} aria-hidden />
                      </button>
                    )}
                  </li>
                ))}
              </ul>
              {!dis && (
                <Boton variante="suave" className="mt-3" onClick={() => setF({ ...f, combo: [...f.combo, { producto_id: "", cantidad: "1" }] })}>
                  <Plus aria-hidden size={18} strokeWidth={2} /> Agregar producto al combo
                </Boton>
              )}
            </div>
          )}
          <p className="mt-5 rounded-[20px] bg-cielo/70 px-5 py-4 text-[18px]" aria-live="polite">
            Costo de una porción: <span className="num resaltado font-bold">{soles(costo)}</span>
          </p>
        </Tarjeta>

        <Tarjeta>
          <p className="num text-[40px] leading-none font-bold text-luvio/25" aria-hidden>
            03
          </p>
          <h2 className="mt-1 text-[22px] font-bold">Extras y opciones</h2>
          <p className="mt-1 mb-4 text-tinta-2">Grupos que el mozo ofrece al tomar el pedido. Ej.: &quot;Término de la carne&quot; o &quot;Cremas&quot;.</p>
          {grupos.length === 0 ? (
            <p className="text-tinta-2">Todavía no hay grupos de extras. Se cargan con la plantilla de Excel (hoja Modificadores).</p>
          ) : (
            <ul className="grid gap-2 md:grid-cols-2">
              {grupos.map((g) => {
                const marcado = f.grupos.includes(g.id);
                return (
                  <li key={g.id}>
                    <label className={cx("flex min-h-12 cursor-pointer items-start gap-3 rounded-[20px] px-4 py-3", marcado ? "bg-luvio-suave" : "bg-white/70", dis && "cursor-default opacity-70")}>
                      <input
                        type="checkbox"
                        checked={marcado}
                        disabled={dis}
                        onChange={() => setF({ ...f, grupos: marcado ? f.grupos.filter((x) => x !== g.id) : [...f.grupos, g.id] })}
                        className="mt-0.5 size-6 shrink-0 accent-[var(--color-luvio)]"
                      />
                      <span className="min-w-0">
                        <span className="block font-semibold [overflow-wrap:anywhere]">{g.nombre}</span>
                        <span className="block text-[15px] text-tinta-2 [overflow-wrap:anywhere]">{g.detalle}</span>
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
          )}
        </Tarjeta>

        {puedeEditar && id && cambiado && (
          <Campo etiqueta="Motivo del cambio" htmlFor="p-motivo" ayuda="Queda en la bitácora. Ej.: Subimos la porción de papa a 220 g">
            <Entrada id="p-motivo" value={motivo} onChange={(e) => setMotivo(e.target.value)} maxLength={200} required />
          </Campo>
        )}
        {mensaje && <Aviso tono={mensaje.tono}>{mensaje.texto}</Aviso>}
        {puedeEditar && (
          <div className="flex flex-wrap gap-3">
            <Boton type="submit" disabled={pendiente || (!!id && !cambiado)}>
              {pendiente ? "Guardando…" : id ? "Guardar producto" : "Crear producto"}
            </Boton>
            {id && cambiado && (
              <Boton variante="fantasma" onClick={() => setF(inicial)}>
                Deshacer
              </Boton>
            )}
          </div>
        )}
      </form>

      {id && (
        <form onSubmit={guardarGrilla}>
          <Tarjeta>
            <p className="num text-[40px] leading-none font-bold text-luvio/25" aria-hidden>
              04
            </p>
            <h2 className="mt-1 text-[22px] font-bold">Precios por canal</h2>
            <p className="mt-1 mb-4 text-tinta-2">El precio que paga el cliente, con IGV. Mira cuánto te queda en cada canal antes de guardar. Ej.: en Rappi conviene cobrar más.</p>
            <ul className="flex flex-col gap-2">
              {canales.map((c, i) => {
                const p = Number(String(precios[i].precio).replace(",", "."));
                const valido = precios[i].precio.trim() !== "" && Number.isFinite(p) && p > 0;
                const neto = valido ? p / (1 + c.tasa / 100) : 0;
                const ganas = valido ? neto - costo - (p * c.comision) / 100 : null;
                const fc = valido && neto > 0 ? (costo / neto) * 100 : null;
                return (
                  <li key={c.canal_id} className="grid items-center gap-3 rounded-[22px] bg-white/80 p-3 sm:grid-cols-[minmax(0,1fr)_160px_minmax(0,1.2fr)]">
                    <label htmlFor={`precio-${c.canal_id}`} className="font-semibold">
                      {c.canal}
                      {c.comision > 0 && <span className="block text-[14px] font-normal text-tinta-2">Comisión {c.comision.toLocaleString("es-PE")} %</span>}
                    </label>
                    <div className="relative">
                      <span className="pointer-events-none absolute top-1/2 left-5 -translate-y-1/2 font-semibold text-tinta-2">S/</span>
                      <Entrada
                        id={`precio-${c.canal_id}`}
                        inputMode="decimal"
                        className="num pl-12 text-right"
                        placeholder="Sin precio"
                        value={precios[i].precio}
                        disabled={dis}
                        onChange={(e) => setPrecios(precios.map((x, k) => (k === i ? { ...x, precio: e.target.value } : x)))}
                      />
                    </div>
                    <p className="num flex flex-wrap items-center gap-x-4 gap-y-1 text-[15px] text-tinta-2">
                      {ganas === null ? (
                        <span>No se vende en este canal</span>
                      ) : (
                        <>
                          <span>
                            Ganas <strong className={cx("text-tinta", ganas < 0 && "text-mal")}>{soles(ganas)}</strong>
                          </span>
                          <span className={cx("font-semibold", fc !== null && fc > umbral ? "text-mal" : fc !== null && fc > umbral - 5 ? "text-atento" : "text-bien")}>
                            Food cost {fc === null ? "—" : `${fc.toFixed(1)} %`}
                            {fc !== null && fc > umbral ? " · pasa tu límite" : ""}
                          </span>
                        </>
                      )}
                    </p>
                  </li>
                );
              })}
            </ul>
            {puedeEditar && preciosCambiados && (
              <div className="mt-4">
                <Campo etiqueta="Motivo del cambio de precio" htmlFor="precio-motivo" ayuda="Queda en la bitácora. Ej.: Subió el pollo en el mercado">
                  <Entrada id="precio-motivo" value={motivoPrecio} onChange={(e) => setMotivoPrecio(e.target.value)} maxLength={200} required />
                </Campo>
              </div>
            )}
            {mensajePrecio && <div className="mt-3"><Aviso tono={mensajePrecio.tono}>{mensajePrecio.texto}</Aviso></div>}
            {puedeEditar && (
              <div className="mt-4 flex flex-wrap gap-3">
                <Boton type="submit" disabled={pendiente || !preciosCambiados}>
                  Guardar precios
                </Boton>
                {preciosCambiados && (
                  <Boton variante="fantasma" onClick={() => setPrecios(canales.map((c) => ({ canal_id: c.canal_id, precio: c.precio })))}>
                    Deshacer
                  </Boton>
                )}
              </div>
            )}
            <p className="mt-3 text-[14px] text-tinta-2">Cálculo rápido: no incluye la comisión del medio de pago. El número exacto está en Costeo.</p>
          </Tarjeta>
        </form>
      )}
    </div>
  );
}
