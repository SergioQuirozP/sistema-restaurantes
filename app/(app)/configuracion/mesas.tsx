"use client";

import { useRef, useState, useTransition } from "react";
import { Plus } from "lucide-react";
import { cambiarActivo, guardarMesa, moverMesa } from "@/app/acciones/configuracion";
import { Aviso, Boton, Campo, DatoEjemplo, Entrada, Selector, cx } from "@/components/ui";

export interface Zona {
  id: string;
  nombre: string;
}
export interface Mesa {
  id: string;
  zona_id: string;
  numero: string;
  capacidad: number;
  pos_x: number;
  pos_y: number;
  forma: "cuadrada" | "redonda";
  activo: boolean;
  es_ejemplo: boolean;
}

const COLS = 20;
const FILAS = 12;
const TAM = 2; // cada mesa ocupa 2 × 2 celdas

export function EditorMesas({ zonas, mesas: iniciales, puedeEditar }: { zonas: Zona[]; mesas: Mesa[]; puedeEditar: boolean }) {
  const [zona, setZona] = useState(zonas[0]?.id ?? "");
  const [mesas, setMesas] = useState(iniciales);
  const [elegida, setElegida] = useState<string | null>(null);
  const [form, setForm] = useState<{ numero: string; capacidad: string; forma: "cuadrada" | "redonda"; zona_id: string } | null>(null);
  const [mensaje, setMensaje] = useState<{ tono: "bien" | "mal"; texto: string } | null>(null);
  const [pendiente, iniciar] = useTransition();
  const lienzo = useRef<HTMLDivElement>(null);
  const arrastre = useRef<{ id: string; x0: number; y0: number; el: HTMLElement } | null>(null);

  const deZona = mesas.filter((m) => m.zona_id === zona && m.activo);
  const actual = mesas.find((m) => m.id === elegida) ?? null;

  function celdaDesde(clientX: number, clientY: number) {
    const r = lienzo.current!.getBoundingClientRect();
    const x = Math.round(((clientX - r.left) / r.width) * COLS - TAM / 2);
    const y = Math.round(((clientY - r.top) / r.height) * FILAS - TAM / 2);
    return { x: Math.max(0, Math.min(COLS - TAM, x)), y: Math.max(0, Math.min(FILAS - TAM, y)) };
  }

  function guardarPosicion(id: string, x: number, y: number) {
    const antes = mesas.find((m) => m.id === id);
    if (!antes || (antes.pos_x === x && antes.pos_y === y)) return;
    setMesas((ms) => ms.map((m) => (m.id === id ? { ...m, pos_x: x, pos_y: y } : m)));
    iniciar(async () => {
      const r = await moverMesa(id, x, y);
      if (!r.ok) {
        setMensaje({ tono: "mal", texto: r.error });
        setMesas((ms) => ms.map((m) => (m.id === id ? antes : m)));
      }
    });
  }

  function abrirForm(m?: Mesa) {
    setMensaje(null);
    setForm(m ? { numero: m.numero, capacidad: String(m.capacidad), forma: m.forma, zona_id: m.zona_id } : { numero: "", capacidad: "4", forma: "cuadrada", zona_id: zona });
  }

  function guardarForm() {
    if (!form) return;
    const esNueva = !actual || form === null;
    iniciar(async () => {
      const libre = buscarLibre();
      const r = await guardarMesa(actual ? actual.id : null, {
        zona_id: form.zona_id,
        numero: form.numero,
        capacidad: Number(form.capacidad),
        forma: form.forma,
        pos_x: libre.x,
        pos_y: libre.y,
      });
      if (!r.ok) return setMensaje({ tono: "mal", texto: r.error });
      setMensaje({ tono: "bien", texto: r.mensaje ?? "Guardado." });
      if (actual) {
        setMesas((ms) => ms.map((m) => (m.id === actual.id ? { ...m, numero: form.numero.trim(), capacidad: Number(form.capacidad), forma: form.forma, zona_id: form.zona_id } : m)));
      } else if (r.datos) {
        setMesas((ms) => [
          ...ms,
          { id: r.datos!.id, zona_id: form.zona_id, numero: form.numero.trim(), capacidad: Number(form.capacidad), forma: form.forma, pos_x: libre.x, pos_y: libre.y, activo: true, es_ejemplo: false },
        ]);
        setElegida(r.datos.id);
      }
      setForm(null);
      void esNueva;
    });
  }

  function buscarLibre() {
    for (let y = 0; y <= FILAS - TAM; y += TAM) {
      for (let x = 0; x <= COLS - TAM; x += TAM + 1) {
        if (!deZona.some((m) => Math.abs(m.pos_x - x) < TAM && Math.abs(m.pos_y - y) < TAM)) return { x, y };
      }
    }
    return { x: 0, y: 0 };
  }

  function desactivar() {
    if (!actual) return;
    iniciar(async () => {
      const r = await cambiarActivo("mesas", actual.id, false);
      if (!r.ok) return setMensaje({ tono: "mal", texto: r.error });
      setMesas((ms) => ms.map((m) => (m.id === actual.id ? { ...m, activo: false } : m)));
      setElegida(null);
      setForm(null);
      setMensaje({ tono: "bien", texto: `Mesa ${actual.numero} desactivada.` });
    });
  }

  if (!zonas.length) {
    return <p className="text-tinta-2">Primero crea una zona (más abajo), por ejemplo &quot;Salón&quot;.</p>;
  }

  return (
    <div className="flex flex-col gap-4">
      {mensaje && <Aviso tono={mensaje.tono}>{mensaje.texto}</Aviso>}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="tablist" aria-label="Zonas" className="flex flex-wrap gap-2">
          {zonas.map((z) => (
            <button
              key={z.id}
              role="tab"
              aria-selected={zona === z.id}
              onClick={() => {
                setZona(z.id);
                setElegida(null);
                setForm(null);
              }}
              className={cx("presionable min-h-12 rounded-full px-5 font-semibold", zona === z.id ? "bg-tinta text-white" : "bg-white/80 text-tinta-2 hover:bg-white")}
            >
              {z.nombre} <span className="num opacity-70">({mesas.filter((m) => m.zona_id === z.id && m.activo).length})</span>
            </button>
          ))}
        </div>
        {puedeEditar && (
          <Boton
            variante="suave"
            onClick={() => {
              setElegida(null);
              abrirForm();
            }}
          >
            <Plus aria-hidden size={18} strokeWidth={2} /> Agregar mesa
          </Boton>
        )}
      </div>

      <div
        ref={lienzo}
        className="relative w-full touch-none overflow-hidden rounded-[24px] border border-cielo-2 bg-white/70"
        style={{
          aspectRatio: `${COLS} / ${FILAS}`,
          backgroundImage: "radial-gradient(circle, var(--color-cielo-3) 1.2px, transparent 1.3px)",
          backgroundSize: `${100 / COLS}% ${100 / FILAS}%`,
        }}
        aria-label="Plano de mesas. Arrastra una mesa para moverla, o elígela y usa las flechas del teclado."
      >
        {deZona.length === 0 && <p className="absolute inset-0 flex items-center justify-center p-6 text-center text-tinta-2">Esta zona no tiene mesas todavía.</p>}
        {deZona.map((m) => (
          <button
            key={m.id}
            type="button"
            aria-label={`Mesa ${m.numero}, ${m.capacidad} personas`}
            aria-pressed={elegida === m.id}
            onClick={() => {
              setElegida(m.id);
              setForm(null);
            }}
            onKeyDown={(e) => {
              if (!puedeEditar) return;
              const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
              if (!d) return;
              e.preventDefault();
              guardarPosicion(m.id, Math.max(0, Math.min(COLS - TAM, m.pos_x + d[0])), Math.max(0, Math.min(FILAS - TAM, m.pos_y + d[1])));
            }}
            onPointerDown={(e) => {
              if (!puedeEditar) return;
              (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
              arrastre.current = { id: m.id, x0: e.clientX, y0: e.clientY, el: e.currentTarget };
            }}
            onPointerMove={(e) => {
              const a = arrastre.current;
              if (!a || a.id !== m.id) return;
              a.el.style.transform = `translate(${e.clientX - a.x0}px, ${e.clientY - a.y0}px) scale(1.04)`;
            }}
            onPointerUp={(e) => {
              const a = arrastre.current;
              if (!a || a.id !== m.id) return;
              arrastre.current = null;
              a.el.style.transform = "";
              if (Math.hypot(e.clientX - a.x0, e.clientY - a.y0) < 6) return;
              const { x, y } = celdaDesde(e.clientX, e.clientY);
              guardarPosicion(m.id, x, y);
              setElegida(m.id);
            }}
            className={cx(
              "absolute flex flex-col items-center justify-center p-1 text-center shadow-[0_8px_18px_-10px_rgba(11,31,58,.45)] transition-[box-shadow,background-color] select-none",
              puedeEditar && "cursor-grab active:cursor-grabbing",
              m.forma === "redonda" ? "rounded-full" : "rounded-[18%]",
              elegida === m.id ? "bg-luvio text-white ring-4 ring-luvio/25" : "bg-white text-tinta hover:bg-luvio-suave",
            )}
            style={{
              left: `calc(${(m.pos_x / COLS) * 100}% + 5px)`,
              top: `calc(${(m.pos_y / FILAS) * 100}% + 5px)`,
              width: `calc(${(TAM / COLS) * 100}% - 10px)`,
              height: `calc(${(TAM / FILAS) * 100}% - 10px)`,
            }}
          >
            <span className="num font-[family-name:var(--font-titulo)] text-[clamp(13px,2.2vw,22px)] leading-none font-bold">{m.numero}</span>
            <span className="num hidden text-[12px] opacity-80 sm:block">{m.capacidad} pers.</span>
          </button>
        ))}
      </div>

      {actual && !form && (
        <div className="flex flex-col gap-3 rounded-[22px] bg-white/75 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <p className="flex flex-wrap items-center gap-2 font-semibold">
            Mesa {actual.numero} · {actual.capacidad} personas · {actual.forma}
            <DatoEjemplo si={actual.es_ejemplo} />
          </p>
          {puedeEditar && (
            <div className="flex gap-2">
              <Boton variante="secundario" onClick={() => abrirForm(actual)}>
                Editar
              </Boton>
              <Boton variante="fantasma" onClick={desactivar} disabled={pendiente}>
                Desactivar
              </Boton>
            </div>
          )}
        </div>
      )}

      {form && (
        <div className="flex flex-col gap-5 rounded-[24px] bg-cielo/70 p-4 sm:p-6">
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            <Campo etiqueta="Número" htmlFor="m-num" ayuda="Lo que dice el cartelito. Ej.: 7 o T2">
              <Entrada id="m-num" maxLength={10} value={form.numero} onChange={(e) => setForm({ ...form, numero: e.target.value })} />
            </Campo>
            <Campo etiqueta="Personas" htmlFor="m-cap" ayuda="Cuántas sillas tiene.">
              <Entrada id="m-cap" inputMode="numeric" className="num" value={form.capacidad} onChange={(e) => setForm({ ...form, capacidad: e.target.value.replace(/\D/g, "") })} />
            </Campo>
            <Campo etiqueta="Forma" htmlFor="m-forma" ayuda="Solo para el dibujo.">
              <Selector id="m-forma" value={form.forma} onChange={(e) => setForm({ ...form, forma: e.target.value as "cuadrada" | "redonda" })}>
                <option value="cuadrada">Cuadrada</option>
                <option value="redonda">Redonda</option>
              </Selector>
            </Campo>
            <Campo etiqueta="Zona" htmlFor="m-zona" ayuda="Dónde está la mesa.">
              <Selector id="m-zona" value={form.zona_id} onChange={(e) => setForm({ ...form, zona_id: e.target.value })}>
                {zonas.map((z) => (
                  <option key={z.id} value={z.id}>
                    {z.nombre}
                  </option>
                ))}
              </Selector>
            </Campo>
          </div>
          <div className="flex flex-wrap gap-3">
            <Boton onClick={guardarForm} disabled={pendiente}>
              {pendiente ? "Guardando…" : actual ? "Guardar cambios" : "Agregar mesa"}
            </Boton>
            <Boton variante="fantasma" onClick={() => setForm(null)}>
              Cancelar
            </Boton>
          </div>
        </div>
      )}
    </div>
  );
}
