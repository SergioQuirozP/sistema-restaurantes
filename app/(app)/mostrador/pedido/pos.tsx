"use client";

import { useEffect, useId, useMemo, useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Minus, Plus, Search, Trash2, Printer, ChefHat, Ban, MessageSquareText, X, Wallet, HandCoins, ClipboardCheck, UserRound } from "lucide-react";
import { Boton, Entrada, Campo, Selector, Aviso, cx, claseBoton } from "@/components/ui";
import { Hoja } from "@/components/hoja";
import { sol } from "@/lib/formato";
import { cobrarPedido, guardarPedido, anularItem, anularPedido, cambiarCantidad, pedirCuenta, type ComprobanteForm } from "@/app/acciones/mostrador";
import { GRUPOS_CANAL, type DatosPos, type ExtraPos, type GrupoCanal, type LineaBorrador, type LineaPedido, type ProductoPos } from "@/lib/mostrador/tipos";

/** Campo con id propio: el hijo recibe el id para enlazar la etiqueta. */
export function CampoF({ etiqueta, ayuda, children }: { etiqueta: string; ayuda?: string; children: (p: { id: string }) => ReactNode }) {
  const id = useId();
  return (
    <Campo etiqueta={etiqueta} ayuda={ayuda} htmlFor={id}>
      {children({ id })}
    </Campo>
  );
}

/** Un color por categoría (en el orden de la carta) para ubicar los platos de un vistazo. */
const COLORES_CATEGORIA = ["#1f4fe0", "#e0731f", "#16a34a", "#c026d3", "#0891b2", "#dc2626", "#ca8a04", "#7c3aed", "#db2777", "#0d9488"];

function minutosDesde(iso: string, ahora: number) {
  return Math.max(0, Math.floor((ahora - new Date(iso).getTime()) / 60000));
}
function tiempo(min: number) {
  if (min < 60) return `${min} min`;
  return `${Math.floor(min / 60)} h ${min % 60} min`;
}
function useReloj(cadaMs = 30000) {
  const [ahora, setAhora] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setAhora(Date.now()), cadaMs);
    return () => clearInterval(t);
  }, [cadaMs]);
  return ahora;
}

export function Pos({ datos, grupoInicial, canalInicial, mesaInicial }: { datos: DatosPos; grupoInicial: GrupoCanal; canalInicial: string | null; mesaInicial: string | null }) {
  const router = useRouter();
  const ahora = useReloj();
  const [pendiente, iniciar] = useTransition();
  const pedido = datos.pedido;

  const grupoDePedido = pedido ? (GRUPOS_CANAL.find((g) => g.codigos.includes(pedido.canal_codigo))?.id ?? grupoInicial) : grupoInicial;
  const [grupo, setGrupo] = useState<GrupoCanal>(grupoDePedido);
  const canalesDelGrupo = useMemo(() => {
    const cods = GRUPOS_CANAL.find((g) => g.id === grupo)!.codigos;
    return datos.canales.filter((c) => cods.includes(c.codigo));
  }, [grupo, datos.canales]);
  const [canalCodigo, setCanalCodigo] = useState<string>(pedido?.canal_codigo ?? canalInicial ?? canalesDelGrupo[0]?.codigo ?? "salon");
  const canal = datos.canales.find((c) => c.codigo === (pedido?.canal_codigo ?? canalCodigo)) ?? canalesDelGrupo[0];
  const [mesaId, setMesaId] = useState<string | null>(pedido?.mesa_id ?? mesaInicial);
  const mesa = datos.mesas.find((m) => m.id === mesaId) ?? null;

  const [borrador, setBorrador] = useState<LineaBorrador[]>([]);
  const [categoria, setCategoria] = useState<string>("todas");
  const [buscar, setBuscar] = useState("");
  const [extrasDe, setExtrasDe] = useState<ProductoPos | null>(null);
  const [cobrando, setCobrando] = useState(false);
  const [anulando, setAnulando] = useState<{ tipo: "item" | "pedido"; id: string; texto: string } | null>(null);
  const [aviso, setAviso] = useState<{ tono: "bien" | "mal"; texto: string; ticket?: string } | null>(null);
  const [repaso, setRepaso] = useState<"enviar" | "cobrar" | null>(null);
  const [cliente, setCliente] = useState(pedido?.para_nombre ?? "");

  // Al cambiar de pedido (navegación) se limpia el borrador.
  const [pedidoVisto, setPedidoVisto] = useState(pedido?.id ?? null);
  if ((pedido?.id ?? null) !== pedidoVisto) {
    setPedidoVisto(pedido?.id ?? null);
    setBorrador([]);
    setCliente(pedido?.para_nombre ?? "");
    if (pedido) {
      setGrupo(grupoDePedido);
      setCanalCodigo(pedido.canal_codigo);
      setMesaId(pedido.mesa_id);
    }
  }

  const ir = (q: Record<string, string | null>) => {
    const u = new URLSearchParams();
    for (const [k, v] of Object.entries(q)) if (v) u.set(k, v);
    router.replace(`/mostrador/pedido${u.size ? `?${u}` : ""}`, { scroll: false });
  };

  function cambiarGrupo(g: GrupoCanal) {
    if (g === grupo && !pedido) return;
    setGrupo(g);
    setBorrador([]);
    setMesaId(null);
    const primero = datos.canales.find((c) => GRUPOS_CANAL.find((x) => x.id === g)!.codigos.includes(c.codigo));
    setCanalCodigo(primero?.codigo ?? "salon");
    ir({ canal: g });
  }

  const colorDe = useMemo(() => new Map(datos.categorias.map((c, i) => [c.id, COLORES_CATEGORIA[i % COLORES_CATEGORIA.length]])), [datos.categorias]);

  const productos = useMemo(() => {
    const q = buscar.trim().toLowerCase();
    return datos.productos.filter(
      (p) => canal && p.precios[canal.codigo] != null && (categoria === "todas" || p.categoria_id === categoria) && (!q || p.nombre.toLowerCase().includes(q)),
    );
  }, [datos.productos, canal, categoria, buscar]);

  function agregar(p: ProductoPos, extras: ExtraPos[] = [], nota = "") {
    if (!canal) return;
    const precio = (p.precios[canal.codigo] ?? 0) + extras.reduce((s, e) => s + e.precio_extra, 0);
    const clave = `${p.id}|${extras.map((e) => e.id).sort().join(",")}|${nota}`;
    setBorrador((b) => {
      const i = b.findIndex((l) => l.clave === clave);
      if (i >= 0) return b.map((l, k) => (k === i ? { ...l, cantidad: Math.min(999, l.cantidad + 1) } : l));
      return [...b, { clave, producto_id: p.id, nombre: p.nombre, cantidad: 1, precio_unitario: precio, modificadores: extras, nota }];
    });
  }
  function tocarProducto(p: ProductoPos) {
    if (p.agotado) return;
    if (grupo === "mesas" && !mesa && !pedido) {
      setAviso({ tono: "mal", texto: "Primero elige la mesa." });
      return;
    }
    if (p.grupos.length) setExtrasDe(p);
    else agregar(p);
  }

  const activas = pedido?.lineas.filter((l) => l.estado === "activo") ?? [];
  const totalGuardado = activas.reduce((s, l) => s + l.subtotal, 0);
  const totalBorrador = borrador.reduce((s, l) => s + l.precio_unitario * l.cantidad, 0);
  const total = Math.round((totalGuardado + totalBorrador) * 100) / 100;
  const hayAlgo = activas.length > 0 || borrador.length > 0;
  const sinEnviar = borrador.length > 0 || activas.some((l) => !l.enviado);

  const itemsParaGuardar = () =>
    borrador.map((l) => ({ producto_id: l.producto_id, cantidad: l.cantidad, modificadores: l.modificadores.map((m) => m.id), nota: l.nota || null }));

  function enviarCocina() {
    if (!canal) return;
    iniciar(async () => {
      const r = await guardarPedido({ pedidoId: pedido?.id, canalId: canal.id, mesaId: grupo === "mesas" ? mesaId : null, items: itemsParaGuardar(), enviar: true, cliente: grupo === "mesas" ? undefined : cliente });
      if (!r.ok) return setAviso({ tono: "mal", texto: r.error });
      setBorrador([]);
      setAviso({ tono: "bien", texto: r.mensaje ?? "Enviado a cocina." });
      ir({ canal: grupo, pedido: r.datos!.id });
      router.refresh();
    });
  }

  function avisarCuenta(pedir: boolean) {
    if (!pedido) return;
    iniciar(async () => {
      const r = await pedirCuenta(pedido.id, pedir);
      setAviso(r.ok ? { tono: "bien", texto: r.mensaje ?? "Listo.", ticket: pedir ? `/imprimir/ticket/${pedido.id}` : undefined } : { tono: "mal", texto: r.error });
      router.refresh();
    });
  }

  function quitarGuardada(id: string) {
    iniciar(async () => {
      const r = await cambiarCantidad(id, 0);
      if (!r.ok) setAviso({ tono: "mal", texto: r.error });
      router.refresh();
    });
  }

  const abiertosDelGrupo = datos.abiertos.filter((a) => GRUPOS_CANAL.find((g) => g.id === grupo)!.codigos.includes(a.canal_codigo) && (grupo !== "mesas" || a.mesa_id == null));

  return (
    <div className="flex flex-col gap-5">
      {/* Canal */}
      <div className="flex flex-col gap-3">
        <div role="tablist" aria-label="Tipo de pedido" className="inline-flex w-full gap-1 overflow-x-auto rounded-full bg-white/65 p-1 shadow-[inset_0_0_0_1px_rgba(11,31,58,.06)] sm:w-auto">
          {GRUPOS_CANAL.map((g) => (
            <button
              key={g.id}
              role="tab"
              aria-selected={grupo === g.id}
              onClick={() => cambiarGrupo(g.id)}
              className={cx(
                "presionable min-h-12 flex-1 rounded-full px-4 text-[16px] font-semibold whitespace-nowrap sm:flex-none sm:px-6",
                grupo === g.id ? "bg-luvio text-white" : "text-tinta-2 hover:bg-white hover:text-tinta",
              )}
            >
              {g.texto}
            </button>
          ))}
        </div>
        {grupo !== "mesas" && canalesDelGrupo.length > 1 && (
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Canal">
            {canalesDelGrupo.map((c) => {
              const fijo = Boolean(pedido) && pedido!.canal_codigo !== c.codigo;
              return (
                <button
                  key={c.id}
                  role="radio"
                  aria-checked={canal?.codigo === c.codigo}
                  disabled={fijo}
                  onClick={() => {
                    setCanalCodigo(c.codigo);
                    setBorrador([]);
                  }}
                  className={cx(
                    "presionable min-h-11 rounded-full px-4 text-[16px] font-semibold disabled:opacity-40",
                    canal?.codigo === c.codigo ? "bg-luvio text-white" : "bg-white/80 text-tinta-2 hover:text-tinta",
                  )}
                >
                  {c.nombre}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {datos.puedeCobrar && !datos.cajaAbierta && (
        <div role="alert" className="flex flex-col gap-3 rounded-[22px] border border-atento/30 bg-atento-suave px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <p className="text-tinta">
            <span className="font-bold">La caja está cerrada.</span> <span className="text-tinta-2">Ábrela antes de armar el pedido para poder cobrar.</span>
          </p>
          <Link href="/mostrador/caja" className={claseBoton("principal", "shrink-0")}>
            <Wallet className="size-5" aria-hidden /> Abrir caja ahora
          </Link>
        </div>
      )}

      {aviso && (
        <div className="flex items-start gap-3">
          <div className="flex-1">
            <Aviso tono={aviso.tono}>
              <span className="flex flex-wrap items-center gap-3">
                {aviso.texto}
                {aviso.ticket && (
                  <a href={aviso.ticket} target="_blank" rel="noopener" className="inline-flex items-center gap-1.5 font-semibold underline">
                    <Printer className="size-4" aria-hidden /> Imprimir ticket
                  </a>
                )}
              </span>
            </Aviso>
          </div>
          <button onClick={() => setAviso(null)} className="presionable grid size-11 place-items-center rounded-full text-tinta-2 hover:bg-white" aria-label="Cerrar aviso">
            <X className="size-5" />
          </button>
        </div>
      )}

      {/* Mesas */}
      {grupo === "mesas" && !pedido && !mesa && <PlanoMesas datos={datos} ahora={ahora} onElegir={(m) => (m.pedido ? ir({ canal: "mesas", pedido: m.pedido.id }) : setMesaId(m.id))} />}

      {(grupo !== "mesas" || pedido || mesa) && (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_400px] lg:items-start 2xl:grid-cols-[minmax(0,1fr)_460px]">
          {/* Carta */}
          <section aria-label="Carta" className="vidrio flex min-w-0 flex-col gap-4 rounded-[var(--radius-tarjeta)] p-4 sm:p-5">
            {abiertosDelGrupo.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[15px] font-semibold text-tinta-2">Pedidos abiertos:</span>
                {abiertosDelGrupo.map((a) => (
                  <button
                    key={a.id}
                    onClick={() => ir({ canal: grupo, pedido: a.id })}
                    className={cx(
                      "presionable min-h-10 rounded-full px-3.5 text-[15px] font-semibold",
                      pedido?.id === a.id ? "bg-luvio text-white" : "bg-white text-tinta hover:bg-luvio-suave",
                    )}
                  >
                    N.º {a.numero}{a.para_nombre ? ` · ${a.para_nombre}` : ""} · {a.canal} · {sol(a.total)}
                  </button>
                ))}
                {pedido && (
                  <button onClick={() => ir({ canal: grupo })} className="presionable min-h-10 rounded-full px-3.5 text-[15px] font-semibold text-luvio hover:bg-white">
                    + Nuevo pedido
                  </button>
                )}
              </div>
            )}
            <div className="flex flex-col gap-3 sm:flex-row">
              <label className="relative flex-1">
                <span className="sr-only">Buscar plato</span>
                <Search className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-tinta-3" aria-hidden />
                <Entrada value={buscar} onChange={(e) => setBuscar(e.target.value)} placeholder="Buscar plato. Ej.: salchipapa" className="pl-11" />
              </label>
            </div>
            <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1" role="radiogroup" aria-label="Categoría">
              {[{ id: "todas", nombre: "Todas" }, ...datos.categorias].map((c) => (
                <button
                  key={c.id}
                  role="radio"
                  aria-checked={categoria === c.id}
                  onClick={() => setCategoria(c.id)}
                  className={cx(
                    "presionable inline-flex min-h-12 shrink-0 items-center gap-2 rounded-full px-4 text-[16px] font-semibold whitespace-nowrap",
                    categoria === c.id ? "bg-luvio-suave text-luvio-hondo" : "bg-white/80 text-tinta-2 hover:text-tinta",
                  )}
                >
                  {colorDe.get(c.id) && <span aria-hidden className="size-2.5 rounded-full" style={{ background: colorDe.get(c.id) }} />}
                  {c.nombre}
                </button>
              ))}
            </div>
            {productos.length === 0 ? (
              <p className="py-10 text-center text-tinta-2">No hay platos con ese nombre en {canal?.nombre}.</p>
            ) : (
              <ul className="grid grid-cols-2 gap-3 sm:grid-cols-[repeat(auto-fill,minmax(170px,1fr))]">
                {productos.map((p) => (
                  <li key={p.id}>
                    <button
                      onClick={() => tocarProducto(p)}
                      disabled={p.agotado}
                      style={{ borderLeftColor: colorDe.get(p.categoria_id) ?? "transparent" }}
                      className={cx(
                        "presionable flex h-full min-h-28 w-full flex-col justify-between gap-2 rounded-[20px] border-l-[6px] bg-white p-4 text-left shadow-[0_1px_0_rgba(11,31,58,.04),0_8px_20px_-14px_rgba(11,31,58,.25)] hover:shadow-[0_0_0_2px_var(--color-luvio)]",
                        p.agotado && "cursor-not-allowed opacity-50 hover:shadow-none",
                      )}
                    >
                      <span className="text-[17px] leading-snug font-semibold break-words">{p.nombre}</span>
                      <span className="flex items-center justify-between gap-2">
                        <span className="tabular-nums text-[18px] font-bold whitespace-nowrap text-luvio-hondo">{sol(p.precios[canal!.codigo])}</span>
                        {p.agotado ? (
                          <span className="rounded-full bg-mal-suave px-2 py-0.5 text-[13px] font-bold text-mal">Agotado</span>
                        ) : p.grupos.length ? (
                          <span className="text-right text-[13px] leading-tight font-semibold text-tinta-3">+ extras</span>
                        ) : null}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Pedido */}
          <section id="pedido" aria-label="Pedido" className="vidrio-fuerte flex flex-col gap-4 rounded-[var(--radius-tarjeta)] p-4 sm:p-5 lg:sticky lg:top-5">
            <header className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-[22px] font-bold tracking-[-0.02em]">{pedido ? `Pedido N.º ${pedido.numero}` : "Nuevo pedido"}</h2>
                <p className="text-[16px] text-tinta-2" suppressHydrationWarning>
                  {canal?.nombre}
                  {mesa ? ` · Mesa ${mesa.numero} (${mesa.zona})` : ""}
                  {pedido ? ` · hace ${tiempo(minutosDesde(pedido.creado_en, ahora))}` : ""}
                </p>
              </div>
              {grupo === "mesas" && !pedido && mesa && (
                <button onClick={() => setMesaId(null)} className="presionable min-h-10 rounded-full px-3 text-[15px] font-semibold text-luvio hover:bg-white">
                  Cambiar mesa
                </button>
              )}
            </header>

            {grupo !== "mesas" && (
              <label className="relative">
                <span className="sr-only">A nombre de (opcional)</span>
                <UserRound className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-tinta-3" aria-hidden />
                <Entrada value={cliente} maxLength={60} onChange={(e) => setCliente(e.target.value)} placeholder="A nombre de (opcional). Ej.: Pepe" className="min-h-11 pl-11 text-[16px]" />
              </label>
            )}
            {pedido?.cuenta_pedida && (
              <p className="flex items-center gap-2 rounded-[16px] bg-atento-suave px-3 py-2 text-[15px] font-semibold text-atento">
                <HandCoins className="size-5" aria-hidden /> Esta mesa pidió la cuenta
              </p>
            )}
            {!hayAlgo ? (
              <p className="rounded-[20px] bg-white/60 px-4 py-8 text-center text-tinta-2">Toca un plato de la carta para agregarlo.</p>
            ) : (
              <ul className="flex flex-col divide-y divide-tinta/8">
                {pedido?.lineas.map((l) => (
                  <li key={l.id} className={cx("flex items-start gap-3 py-3", l.estado === "anulado" && "opacity-50")}>
                    <span className="min-w-8 pt-0.5 text-[16px] font-bold tabular-nums">{l.cantidad}×</span>
                    <div className="min-w-0 flex-1">
                      <p className={cx("font-semibold break-words", l.estado === "anulado" && "line-through")}>{l.nombre}</p>
                      {l.modificadores.length > 0 && <p className="text-[15px] text-tinta-2">{l.modificadores.map((m) => m.nombre).join(", ")}</p>}
                      {l.nota && <p className="text-[15px] text-atento">Nota: {l.nota}</p>}
                      <p className="mt-0.5 text-[14px] font-semibold text-tinta-3">
                        {l.estado === "anulado" ? "Anulado" : !l.enviado ? "Sin enviar" : l.estado_cocina === "listo" ? "Listo" : l.estado_cocina === "preparacion" ? "En preparación" : "En cocina"}
                      </p>
                    </div>
                    <span className="pt-0.5 font-semibold tabular-nums">{sol(l.subtotal)}</span>
                    {l.estado === "activo" &&
                      (l.enviado ? (
                        <button onClick={() => setAnulando({ tipo: "item", id: l.id, texto: `${l.cantidad}× ${l.nombre}` })} className="presionable grid size-10 place-items-center rounded-full text-mal hover:bg-mal-suave" aria-label={`Anular ${l.nombre}`}>
                          <Ban className="size-[18px]" />
                        </button>
                      ) : (
                        <button onClick={() => quitarGuardada(l.id)} className="presionable grid size-10 place-items-center rounded-full text-tinta-2 hover:bg-white" aria-label={`Quitar ${l.nombre}`}>
                          <Trash2 className="size-[18px]" />
                        </button>
                      ))}
                  </li>
                ))}
                {borrador.map((l) => (
                  <LineaNueva
                    key={l.clave}
                    l={l}
                    onCantidad={(n) => setBorrador((b) => (n <= 0 ? b.filter((x) => x.clave !== l.clave) : b.map((x) => (x.clave === l.clave ? { ...x, cantidad: Math.min(999, n) } : x))))}
                    onNota={(t) => setBorrador((b) => b.map((x) => (x.clave === l.clave ? { ...x, nota: t.slice(0, 120) } : x)))}
                  />
                ))}
              </ul>
            )}

            <div className="flex items-baseline justify-between border-t border-tinta/10 pt-4">
              <span className="text-[18px] font-semibold">Total</span>
              <span className="text-[30px] font-bold tracking-[-0.02em] tabular-nums">{sol(total)}</span>
            </div>

            <div className="flex flex-col gap-2.5">
              {(grupo === "mesas" || !datos.puedeCobrar) && (
                <Boton onClick={() => (borrador.length ? setRepaso("enviar") : enviarCocina())} disabled={pendiente || !sinEnviar} variante={datos.puedeCobrar ? "secundario" : "principal"} className="w-full">
                  <ChefHat className="size-5" aria-hidden /> {pendiente ? "Enviando…" : "Enviar a cocina"}
                </Boton>
              )}
              {datos.puedeCobrar && (
                <Boton
                  onClick={() => (datos.cajaAbierta ? setRepaso("cobrar") : setAviso({ tono: "mal", texto: "La caja está cerrada. Ábrela en la pestaña Caja para poder cobrar." }))}
                  disabled={pendiente || total <= 0}
                  className="w-full"
                >
                  Cobrar {sol(total)}
                </Boton>
              )}
              {grupo !== "mesas" && datos.puedeCobrar && sinEnviar && (
                <Boton onClick={() => setRepaso("enviar")} disabled={pendiente} variante="fantasma" className="w-full">
                  <ChefHat className="size-5" aria-hidden /> Enviar a cocina y cobrar después
                </Boton>
              )}
              {pedido && grupo === "mesas" && !sinEnviar && (
                <Boton onClick={() => avisarCuenta(!pedido.cuenta_pedida)} disabled={pendiente} variante={pedido.cuenta_pedida ? "fantasma" : "secundario"} className="w-full">
                  <HandCoins className="size-5" aria-hidden /> {pedido.cuenta_pedida ? "Quitar aviso de cuenta" : "Pidió la cuenta"}
                </Boton>
              )}
              {pedido && (
                <div className="flex flex-wrap gap-2">
                  <a href={`/imprimir/ticket/${pedido.id}`} target="_blank" rel="noopener" className={claseBoton("fantasma", "flex-1")}>
                    <Printer className="size-5" aria-hidden /> Precuenta
                  </a>
                  <Boton variante="fantasma" className="flex-1 text-mal hover:text-mal" onClick={() => setAnulando({ tipo: "pedido", id: pedido.id, texto: `el pedido N.º ${pedido.numero}` })}>
                    <Ban className="size-5" aria-hidden /> Anular pedido
                  </Boton>
                </div>
              )}
            </div>
          </section>
        </div>
      )}

      {/* Barra inferior en celular */}
      {hayAlgo && (
        <a href="#pedido" className="presionable fixed inset-x-3 bottom-3 z-30 flex min-h-14 items-center justify-between rounded-full bg-tinta px-6 font-semibold text-white shadow-xl lg:hidden">
          <span>Ver pedido ({activas.reduce((s, l) => s + l.cantidad, 0) + borrador.reduce((s, l) => s + l.cantidad, 0)})</span>
          <span className="tabular-nums">{sol(total)}</span>
        </a>
      )}

      {extrasDe && (
        <HojaExtras
          producto={extrasDe}
          precioBase={extrasDe.precios[canal!.codigo] ?? 0}
          onCerrar={() => setExtrasDe(null)}
          onAgregar={(ex, nota) => {
            agregar(extrasDe, ex, nota);
            setExtrasDe(null);
          }}
        />
      )}
      {repaso && canal && (
        <HojaRepaso
          accion={repaso}
          titulo={`${canal.nombre}${mesa ? ` · Mesa ${mesa.numero}` : ""}${grupo !== "mesas" && cliente.trim() ? ` · ${cliente.trim()}` : ""}`}
          guardadas={activas}
          nuevas={borrador}
          total={total}
          onCerrar={() => setRepaso(null)}
          onSeguir={() => {
            const a = repaso;
            setRepaso(null);
            if (a === "enviar") enviarCocina();
            else setCobrando(true);
          }}
        />
      )}
      {cobrando && canal && (
        <HojaCobro
          total={total}
          medios={datos.medios}
          onCerrar={() => setCobrando(false)}
          onCobrar={async (pagos, comprobante) => {
            const r = await cobrarPedido({ pedidoId: pedido?.id, canalId: canal.id, mesaId: grupo === "mesas" ? mesaId : null, items: itemsParaGuardar(), pagos, comprobante, cliente: grupo === "mesas" ? undefined : cliente });
            if (!r.ok) return r.error;
            setCobrando(false);
            setBorrador([]);
            setMesaId(null);
            setCliente("");
            setAviso({
              tono: "bien",
              texto: `Pedido N.º ${r.datos!.numero} cobrado: ${sol(r.datos!.total)}.${r.datos!.vuelto > 0 ? ` Vuelto: ${sol(r.datos!.vuelto)}.` : ""}`,
              ticket: `/imprimir/ticket/${r.datos!.id}`,
            });
            ir({ canal: grupo });
            router.refresh();
            return null;
          }}
        />
      )}
      {anulando && (
        <HojaAnular
          que={anulando.texto}
          motivos={datos.motivos}
          onCerrar={() => setAnulando(null)}
          onAnular={async (motivo, pin) => {
            const r = anulando.tipo === "item" ? await anularItem(anulando.id, motivo, pin) : await anularPedido(anulando.id, motivo, pin);
            if (!r.ok) return r.error;
            setAnulando(null);
            setAviso({ tono: "bien", texto: r.mensaje ?? "Anulado." });
            if (anulando.tipo === "pedido") ir({ canal: grupo });
            router.refresh();
            return null;
          }}
        />
      )}
    </div>
  );
}

function LineaNueva({ l, onCantidad, onNota }: { l: LineaBorrador; onCantidad: (n: number) => void; onNota: (t: string) => void }) {
  const [conNota, setConNota] = useState(Boolean(l.nota));
  return (
    <li className="flex flex-col gap-2 py-3">
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <p className="font-semibold break-words">{l.nombre}</p>
          {l.modificadores.length > 0 && <p className="text-[15px] text-tinta-2">{l.modificadores.map((m) => m.nombre).join(", ")}</p>}
          <p className="text-[14px] font-semibold text-luvio">Nuevo · {sol(l.precio_unitario)} c/u</p>
        </div>
        <div className="flex items-center gap-1">
          <button onClick={() => onCantidad(l.cantidad - 1)} className="presionable grid size-10 place-items-center rounded-full bg-white hover:bg-luvio-suave" aria-label={`Quitar uno de ${l.nombre}`}>
            <Minus className="size-4" />
          </button>
          <span className="w-8 text-center font-bold tabular-nums" aria-live="polite">
            {l.cantidad}
          </span>
          <button onClick={() => onCantidad(l.cantidad + 1)} className="presionable grid size-10 place-items-center rounded-full bg-white hover:bg-luvio-suave" aria-label={`Agregar uno de ${l.nombre}`}>
            <Plus className="size-4" />
          </button>
        </div>
      </div>
      {conNota ? (
        <Entrada value={l.nota} onChange={(e) => onNota(e.target.value)} placeholder="Nota para cocina. Ej.: sin crema, bien frito" aria-label={`Nota para ${l.nombre}`} className="min-h-11 text-[16px]" />
      ) : (
        <button onClick={() => setConNota(true)} className="presionable inline-flex min-h-9 items-center gap-1.5 self-start rounded-full px-2 text-[15px] font-semibold text-tinta-2 hover:text-tinta">
          <MessageSquareText className="size-4" aria-hidden /> Agregar nota para cocina
        </button>
      )}
    </li>
  );
}

function PlanoMesas({ datos, ahora, onElegir }: { datos: DatosPos; ahora: number; onElegir: (m: DatosPos["mesas"][number]) => void }) {
  const zonas = [...new Set(datos.mesas.map((m) => m.zona))];
  if (!datos.mesas.length) return <Aviso tono="atento">No hay mesas. El admin las crea en Configuración → Mesas y estaciones.</Aviso>;
  return (
    <div className="flex flex-col gap-6">
      <ul className="flex flex-wrap gap-x-5 gap-y-2 text-[15px] text-tinta-2" aria-label="Qué significa cada color">
        <li className="flex items-center gap-2"><span aria-hidden className="size-3.5 rounded-full border border-cielo-2 bg-white" /> Libre</li>
        <li className="flex items-center gap-2"><span aria-hidden className="size-3.5 rounded-full bg-luvio" /> Ocupada</li>
        <li className="flex items-center gap-2"><span aria-hidden className="size-3.5 rounded-full bg-atento" /> Pidió la cuenta</li>
      </ul>
      {zonas.map((z) => (
        <section key={z} aria-label={z}>
          <h2 className="mb-3 text-[18px] font-bold">{z}</h2>
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
            {datos.mesas
              .filter((m) => m.zona === z)
              .map((m) => {
                const min = m.pedido ? minutosDesde(m.pedido.abierto_en, ahora) : 0;
                const cuenta = m.pedido?.cuenta_pedida;
                return (
                  <li key={m.id}>
                    <button
                      onClick={() => onElegir(m)}
                      className={cx(
                        "presionable flex min-h-28 w-full flex-col justify-between rounded-[24px] p-4 text-left",
                        cuenta
                          ? "bg-atento text-white shadow-[0_12px_28px_-14px_rgba(166,90,0,.7)]"
                          : m.pedido
                            ? "bg-luvio text-white shadow-[0_12px_28px_-14px_rgba(31,79,224,.8)]"
                            : "bg-white text-tinta hover:shadow-[0_0_0_2px_var(--color-luvio)]",
                      )}
                    >
                      <span className="text-[22px] font-bold">Mesa {m.numero}</span>
                      {m.pedido ? (
                        <span className="text-[15px] font-semibold" suppressHydrationWarning>
                          {cuenta ? "Pidió la cuenta" : "Ocupada"} · {tiempo(min)}
                          <br />
                          <span className="tabular-nums">{sol(m.pedido.total)}</span>
                        </span>
                      ) : (
                        <span className="text-[15px] font-semibold text-bien">Libre · {m.capacidad} personas</span>
                      )}
                    </button>
                  </li>
                );
              })}
          </ul>
        </section>
      ))}
    </div>
  );
}

function HojaExtras({ producto, precioBase, onCerrar, onAgregar }: { producto: ProductoPos; precioBase: number; onCerrar: () => void; onAgregar: (e: ExtraPos[], nota: string) => void }) {
  const [elegidos, setElegidos] = useState<Record<string, string[]>>({});
  const [nota, setNota] = useState("");
  const todos = producto.grupos.flatMap((g) => (elegidos[g.id] ?? []).map((id) => g.extras.find((e) => e.id === id)!)).filter(Boolean);
  const faltan = producto.grupos.filter((g) => (elegidos[g.id]?.length ?? 0) < g.minimo);
  function tocar(gid: string, eid: string, max: number) {
    setElegidos((s) => {
      const act = s[gid] ?? [];
      if (act.includes(eid)) return { ...s, [gid]: act.filter((x) => x !== eid) };
      if (max === 1) return { ...s, [gid]: [eid] };
      if (act.length >= max) return s;
      return { ...s, [gid]: [...act, eid] };
    });
  }
  return (
    <Hoja titulo={producto.nombre} descripcion="Elige los extras y agrega una nota si el cliente pide algo especial." onCerrar={onCerrar}>
      {producto.grupos.map((g) => (
        <fieldset key={g.id} className="flex flex-col gap-2">
          <legend className="mb-1 font-semibold">
            {g.nombre}{" "}
            <span className="text-[15px] font-normal text-tinta-2">
              {g.minimo > 0 ? `elige ${g.minimo === g.maximo ? g.minimo : `de ${g.minimo} a ${g.maximo}`}` : `opcional, hasta ${g.maximo}`}
            </span>
          </legend>
          <div className="flex flex-wrap gap-2">
            {g.extras.map((e) => {
              const si = elegidos[g.id]?.includes(e.id);
              return (
                <button
                  key={e.id}
                  aria-pressed={si}
                  onClick={() => tocar(g.id, e.id, g.maximo)}
                  className={cx("presionable min-h-11 rounded-full px-4 text-[16px] font-semibold", si ? "bg-luvio text-white" : "bg-white text-tinta hover:bg-luvio-suave")}
                >
                  {e.nombre}
                  {e.precio_extra > 0 && <span className="ml-1.5 tabular-nums opacity-80">+{sol(e.precio_extra)}</span>}
                </button>
              );
            })}
          </div>
        </fieldset>
      ))}
      <CampoF etiqueta="Nota para cocina" ayuda="Opcional. Ej.: sin crema, bien frito">
        {(p) => <Entrada {...p} value={nota} maxLength={120} onChange={(e) => setNota(e.target.value)} />}
      </CampoF>
      <Boton disabled={faltan.length > 0} onClick={() => onAgregar(todos, nota.trim())} className="w-full">
        {faltan.length ? `Falta elegir: ${faltan.map((f) => f.nombre).join(", ")}` : `Agregar · ${sol(precioBase + todos.reduce((s, e) => s + e.precio_extra, 0))}`}
      </Boton>
    </Hoja>
  );
}

interface Pago {
  medio: string;
  monto: string;
  recibido: string;
  codigo: string;
}

const TIPOS_COMPROBANTE: { id: ComprobanteForm["tipo"]; texto: string }[] = [
  { id: "nota_venta", texto: "Nota de venta" },
  { id: "boleta", texto: "Boleta" },
  { id: "factura", texto: "Factura" },
];

function HojaCobro({
  total,
  medios,
  onCerrar,
  onCobrar,
}: {
  total: number;
  medios: DatosPos["medios"];
  onCerrar: () => void;
  onCobrar: (p: { medio: string; monto: number; recibido: number | null; codigo: string | null }[], c: ComprobanteForm) => Promise<string | null>;
}) {
  const [tipo, setTipo] = useState<ComprobanteForm["tipo"]>("nota_venta");
  const [doc, setDoc] = useState("");
  const [nombre, setNombre] = useState("");
  const primero = medios.find((m) => m.codigo === "efectivo")?.codigo ?? medios[0]?.codigo ?? "efectivo";
  const [pagos, setPagos] = useState<Pago[]>([{ medio: primero, monto: total.toFixed(2), recibido: "", codigo: "" }]);
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const suma = pagos.reduce((s, p) => s + (Number(p.monto.replace(",", ".")) || 0), 0);
  const falta = Math.round((total - suma) * 100) / 100;
  const cambiar = (i: number, c: Partial<Pago>) => setPagos((ps) => ps.map((p, k) => (k === i ? { ...p, ...c } : p)));

  async function cobrar() {
    setError(null);
    if (Math.abs(falta) > 0.001) return setError(falta > 0 ? `Faltan ${sol(falta)} por cubrir.` : `Los pagos pasan el total por ${sol(-falta)}.`);
    const d = doc.replace(/\s/g, "");
    if (tipo === "boleta" && d && !/^\d{8}$/.test(d)) return setError("El DNI tiene 8 números. Ej.: 45678912");
    if (tipo === "factura" && !/^(10|15|16|17|20)\d{9}$/.test(d)) return setError("El RUC tiene 11 números y empieza con 10 o 20. Ej.: 20601234567");
    if (tipo === "factura" && nombre.trim().length < 3) return setError("Escribe la razón social de la empresa.");
    setOcupado(true);
    const e = await onCobrar(
      pagos.map((p) => ({
        medio: p.medio,
        monto: Number(p.monto.replace(",", ".")),
        recibido: p.medio === "efectivo" && p.recibido ? Number(p.recibido.replace(",", ".")) : null,
        codigo: p.codigo || null,
      })),
      { tipo, doc: tipo === "nota_venta" ? null : d || null, nombre: tipo === "nota_venta" ? null : nombre.trim() || null },
    );
    setOcupado(false);
    if (e) setError(e);
  }

  return (
    <Hoja titulo={`Cobrar ${sol(total)}`} descripcion="Elige cómo paga el cliente. Si paga con dos medios, usa “Dividir pago”." onCerrar={onCerrar}>
      <fieldset className="flex flex-col gap-3 rounded-[24px] bg-white/70 p-4">
        <legend className="sr-only">Comprobante</legend>
        <p className="font-semibold">Comprobante</p>
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Tipo de comprobante">
          {TIPOS_COMPROBANTE.map((t) => (
            <button
              key={t.id}
              type="button"
              role="radio"
              aria-checked={tipo === t.id}
              onClick={() => setTipo(t.id)}
              className={cx("presionable min-h-11 rounded-full px-4 text-[16px] font-semibold", tipo === t.id ? "bg-luvio text-white" : "bg-white text-tinta hover:bg-luvio-suave")}
            >
              {t.texto}
            </button>
          ))}
        </div>
        {tipo === "boleta" && (
          <div className="grid gap-3 sm:grid-cols-2">
            <CampoF etiqueta="DNI (opcional)">
              {(a) => <Entrada {...a} inputMode="numeric" maxLength={8} value={doc} onChange={(e) => setDoc(e.target.value.replace(/\D/g, ""))} placeholder="45678912" />}
            </CampoF>
            <CampoF etiqueta="Nombre (opcional)">
              {(a) => <Entrada {...a} maxLength={150} value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Ana Pérez" />}
            </CampoF>
          </div>
        )}
        {tipo === "factura" && (
          <div className="grid gap-3 sm:grid-cols-2">
            <CampoF etiqueta="RUC" ayuda="11 números">
              {(a) => <Entrada {...a} inputMode="numeric" maxLength={11} value={doc} onChange={(e) => setDoc(e.target.value.replace(/\D/g, ""))} placeholder="20601234567" />}
            </CampoF>
            <CampoF etiqueta="Razón social">
              {(a) => <Entrada {...a} maxLength={150} value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Inversiones Sabor SAC" />}
            </CampoF>
          </div>
        )}
      </fieldset>
      {pagos.map((p, i) => {
        const medio = medios.find((m) => m.codigo === p.medio);
        const monto = Number(p.monto.replace(",", ".")) || 0;
        const recibido = Number(p.recibido.replace(",", ".")) || 0;
        return (
          <div key={i} className="flex flex-col gap-3 rounded-[24px] bg-white/70 p-4">
            <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={`Medio del pago ${i + 1}`}>
              {medios.map((m) => (
                <button
                  key={m.codigo}
                  role="radio"
                  aria-checked={p.medio === m.codigo}
                  onClick={() => cambiar(i, { medio: m.codigo })}
                  className={cx("presionable min-h-11 rounded-full px-4 text-[16px] font-semibold", p.medio === m.codigo ? "bg-luvio text-white" : "bg-white text-tinta hover:bg-luvio-suave")}
                >
                  {m.nombre}
                </button>
              ))}
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <CampoF etiqueta="Monto (S/)">
                {(a) => <Entrada {...a} inputMode="decimal" value={p.monto} onChange={(e) => cambiar(i, { monto: e.target.value })} />}
              </CampoF>
              {p.medio === "efectivo" ? (
                <CampoF etiqueta="Recibe (S/)" ayuda={recibido > monto ? `Vuelto: ${sol(recibido - monto)}` : "Para calcular el vuelto"}>
                  {(a) => <Entrada {...a} inputMode="decimal" value={p.recibido} placeholder={monto.toFixed(2)} onChange={(e) => cambiar(i, { recibido: e.target.value })} />}
                </CampoF>
              ) : medio?.requiere_codigo ? (
                <CampoF etiqueta="Código de operación" ayuda="El número que sale en el comprobante">
                  {(a) => <Entrada {...a} value={p.codigo} maxLength={40} onChange={(e) => cambiar(i, { codigo: e.target.value })} />}
                </CampoF>
              ) : null}
            </div>
            {p.medio === "efectivo" && (
              <div className="flex flex-wrap gap-2">
                {[monto, 20, 50, 100, 200].filter((v, k, a) => v >= monto && a.indexOf(v) === k).map((v) => (
                  <button key={v} onClick={() => cambiar(i, { recibido: v.toFixed(2) })} className="presionable min-h-10 rounded-full bg-white px-3.5 text-[15px] font-semibold tabular-nums hover:bg-luvio-suave">
                    {v === monto ? "Exacto" : sol(v)}
                  </button>
                ))}
              </div>
            )}
            {medio?.datos_cobro && p.medio !== "efectivo" && (
              <p className="rounded-[16px] bg-luvio-suave px-4 py-3 text-[17px] font-semibold text-luvio-hondo [overflow-wrap:anywhere]">
                <span className="block text-[13px] font-semibold tracking-wide text-tinta-2 uppercase">Datos para el cliente</span>
                {medio.datos_cobro}
              </p>
            )}
            {pagos.length > 1 && (
              <button onClick={() => setPagos((ps) => ps.filter((_, k) => k !== i))} className="presionable self-start rounded-full px-2 text-[15px] font-semibold text-mal">
                Quitar este pago
              </button>
            )}
          </div>
        );
      })}
      {pagos.length < 4 && (
        <Boton
          variante="suave"
          onClick={() => setPagos((ps) => [...ps, { medio: medios.find((m) => m.codigo !== ps[ps.length - 1].medio)?.codigo ?? primero, monto: Math.max(0, falta).toFixed(2), recibido: "", codigo: "" }])}
        >
          Dividir pago
        </Boton>
      )}
      <p className={cx("text-center font-semibold", Math.abs(falta) < 0.001 ? "text-bien" : "text-atento")} aria-live="polite">
        {Math.abs(falta) < 0.001 ? "Cuadra con el total." : falta > 0 ? `Faltan ${sol(falta)}` : `Sobra ${sol(-falta)}`}
      </p>
      {error && <Aviso tono="mal">{error}</Aviso>}
      <Boton onClick={cobrar} disabled={ocupado} className="w-full">
        {ocupado ? "Cobrando…" : `Confirmar cobro de ${sol(total)}`}
      </Boton>
    </Hoja>
  );
}

/** Repaso del pedido antes de enviarlo o cobrarlo: se le lee al cliente para confirmar. */
function HojaRepaso({
  accion,
  titulo,
  guardadas,
  nuevas,
  total,
  onCerrar,
  onSeguir,
}: {
  accion: "enviar" | "cobrar";
  titulo: string;
  guardadas: LineaPedido[];
  nuevas: LineaBorrador[];
  total: number;
  onCerrar: () => void;
  onSeguir: () => void;
}) {
  const lineas = [
    ...guardadas.map((l) => ({ k: l.id, cantidad: l.cantidad, nombre: l.nombre, extras: l.modificadores.map((m) => m.nombre), nota: l.nota, subtotal: l.subtotal, nuevo: false })),
    ...nuevas.map((l) => ({ k: l.clave, cantidad: l.cantidad, nombre: l.nombre, extras: l.modificadores.map((m) => m.nombre), nota: l.nota, subtotal: l.precio_unitario * l.cantidad, nuevo: true })),
  ];
  return (
    <Hoja titulo="Repasa el pedido con el cliente" descripcion={titulo} onCerrar={onCerrar}>
      <ul className="flex flex-col divide-y divide-tinta/8 rounded-[20px] bg-white/80 px-4">
        {lineas.map((l) => (
          <li key={l.k} className="flex items-start gap-3 py-3">
            <span className="min-w-9 text-[18px] font-bold tabular-nums">{l.cantidad}×</span>
            <div className="min-w-0 flex-1">
              <p className="text-[18px] font-semibold break-words">{l.nombre}</p>
              {l.extras.length > 0 && <p className="text-[15px] text-tinta-2">{l.extras.join(", ")}</p>}
              {l.nota && <p className="text-[15px] font-semibold text-atento">Nota: {l.nota}</p>}
              {!l.nuevo && <p className="text-[13px] font-semibold text-tinta-3">Ya estaba en el pedido</p>}
            </div>
            <span className="pt-0.5 font-semibold tabular-nums">{sol(l.subtotal)}</span>
          </li>
        ))}
      </ul>
      <div className="flex items-baseline justify-between px-1">
        <span className="text-[18px] font-semibold">Total</span>
        <span className="text-[28px] font-bold tabular-nums">{sol(total)}</span>
      </div>
      <div className="flex flex-col gap-2 sm:flex-row-reverse">
        <Boton onClick={onSeguir} className="flex-1">
          <ClipboardCheck className="size-5" aria-hidden /> {accion === "enviar" ? "Está bien, enviar a cocina" : "Está bien, cobrar"}
        </Boton>
        <Boton variante="secundario" onClick={onCerrar} className="flex-1">
          Corregir
        </Boton>
      </div>
    </Hoja>
  );
}

export function HojaAnular({ que, motivos, conPin = false, onCerrar, onAnular }: { que: string; motivos: string[]; conPin?: boolean; onCerrar: () => void; onAnular: (motivo: string, pin?: string) => Promise<string | null> }) {
  const [elegido, setElegido] = useState(motivos[0] ?? "otro");
  const [otro, setOtro] = useState("");
  const [pin, setPin] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const motivo = elegido === "otro" ? otro.trim() : elegido;
  async function confirmar() {
    setError(null);
    if (motivo.length < 3) return setError("Escribe el motivo. Ej.: el cliente cambió de pedido.");
    if (conPin && !/^\d{4}$/.test(pin)) return setError("Pon el PIN de 4 números de un admin.");
    setOcupado(true);
    const e = await onAnular(motivo, conPin ? pin : undefined);
    setOcupado(false);
    if (e) setError(e);
  }
  return (
    <Hoja titulo={`Anular ${que}`} descripcion="El motivo es obligatorio y queda en la bitácora con tu nombre." onCerrar={onCerrar}>
      <CampoF etiqueta="Motivo">
        {(a) => (
          <Selector {...a} value={elegido} onChange={(e) => setElegido(e.target.value)}>
            {motivos.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
            <option value="otro">Otro motivo…</option>
          </Selector>
        )}
      </CampoF>
      {elegido === "otro" && (
        <CampoF etiqueta="Escribe el motivo">
          {(a) => <Entrada {...a} value={otro} maxLength={200} onChange={(e) => setOtro(e.target.value)} placeholder="Ej.: plato salió frío" />}
        </CampoF>
      )}
      {conPin && (
        <CampoF etiqueta="PIN de un admin" ayuda="Ya se cobró: hace falta que un admin lo autorice.">
          {(a) => <Entrada {...a} type="password" inputMode="numeric" autoComplete="off" maxLength={4} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} />}
        </CampoF>
      )}
      {error && <Aviso tono="mal">{error}</Aviso>}
      <div className="flex flex-col gap-2 sm:flex-row-reverse">
        <Boton variante="peligro" onClick={confirmar} disabled={ocupado} className="flex-1">
          {ocupado ? "Anulando…" : "Sí, anular"}
        </Boton>
        <Boton variante="secundario" onClick={onCerrar} className="flex-1">
          No, volver
        </Boton>
      </div>
    </Hoja>
  );
}
