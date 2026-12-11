"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Printer, Clock } from "lucide-react";
import { cx, Aviso } from "@/components/ui";
import { cambiarEstadoComanda } from "@/app/acciones/mostrador";

export interface ComandaVista {
  id: string;
  estado: "pendiente" | "preparacion" | "listo";
  creado_en: string;
  listo_en: string | null;
  estacion_id: string | null;
  estacion: string | null;
  numero: number;
  canal: string;
  mesa: string | null;
  nota: string | null;
  items: { nombre: string; cantidad: number; extras: string[]; nota: string | null; anulado: boolean }[];
}

const COLUMNAS: { id: ComandaVista["estado"]; texto: string; siguiente: ComandaVista["estado"] | null; boton: string }[] = [
  { id: "pendiente", texto: "Pendientes", siguiente: "preparacion", boton: "Empezar a preparar" },
  { id: "preparacion", texto: "En preparación", siguiente: "listo", boton: "Marcar listo" },
  { id: "listo", texto: "Listos (últimos 15 min)", siguiente: null, boton: "" },
];

export function TableroCocina({ comandas, estaciones, estacion, umbral, puedeCambiar }: { comandas: ComandaVista[]; estaciones: { id: string; nombre: string }[]; estacion: string | null; umbral: { ambar: number; rojo: number }; puedeCambiar: boolean }) {
  const router = useRouter();
  const [ahora, setAhora] = useState(() => Date.now());
  const [pendiente, iniciar] = useTransition();
  const [error, setError] = useState<string | null>(null);

  // En vivo: se actualiza solo cada 5 segundos.
  useEffect(() => {
    const t = setInterval(() => {
      setAhora(Date.now());
      if (document.visibilityState === "visible") router.refresh();
    }, 5000);
    return () => clearInterval(t);
  }, [router]);

  const visibles = comandas.filter((k) => !estacion || k.estacion_id === estacion);

  function avanzar(id: string, a: ComandaVista["estado"]) {
    iniciar(async () => {
      const r = await cambiarEstadoComanda(id, a);
      if (!r.ok) setError(r.error);
      router.refresh();
    });
  }

  return (
    <div className="flex flex-col gap-5">
      {estaciones.length > 1 && (
        <nav aria-label="Estación" className="flex flex-wrap gap-2">
          {[{ id: "", nombre: "Todas las estaciones" }, ...estaciones].map((e) => (
            <Link
              key={e.id}
              href={e.id ? `/mostrador/cocina?estacion=${e.id}` : "/mostrador/cocina"}
              aria-current={(estacion ?? "") === e.id ? "page" : undefined}
              className={cx("presionable inline-flex min-h-11 items-center rounded-full px-4 text-[16px] font-semibold", (estacion ?? "") === e.id ? "bg-luvio text-white" : "bg-white/80 text-tinta-2 hover:text-tinta")}
            >
              {e.nombre}
            </Link>
          ))}
        </nav>
      )}
      {error && <Aviso tono="mal">{error}</Aviso>}
      <div className="grid gap-4 lg:grid-cols-3">
        {COLUMNAS.map((col) => {
          const lista = visibles.filter((k) => k.estado === col.id);
          return (
            <section key={col.id} aria-label={col.texto} className="flex min-w-0 flex-col gap-3">
              <h2 className="flex items-center gap-2 px-1 text-[18px] font-bold">
                {col.texto} <span className="rounded-full bg-white px-2.5 py-0.5 text-[15px] tabular-nums">{lista.length}</span>
              </h2>
              {lista.length === 0 && <p className="rounded-[24px] bg-white/50 px-4 py-8 text-center text-tinta-2">Nada por aquí.</p>}
              {lista.map((k) => {
                const min = Math.max(0, Math.floor(((k.listo_en ? new Date(k.listo_en).getTime() : ahora) - new Date(k.creado_en).getTime()) / 60000));
                const tono = col.id === "listo" ? "bien" : min >= umbral.rojo ? "mal" : min >= umbral.ambar ? "atento" : "normal";
                return (
                  <article
                    key={k.id}
                    className={cx(
                      "vidrio flex flex-col gap-3 rounded-[24px] p-4",
                      tono === "mal" && "shadow-[0_0_0_3px_var(--color-mal)]",
                      tono === "atento" && "shadow-[0_0_0_3px_var(--color-atento)]",
                    )}
                  >
                    <header className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-[22px] leading-tight font-bold">N.º {k.numero}</p>
                        <p className="font-semibold text-tinta-2">{k.mesa ? `Mesa ${k.mesa}` : k.canal}{k.estacion ? ` · ${k.estacion}` : ""}</p>
                      </div>
                      {/* El reloj del servidor y el del equipo pueden diferir unos segundos. */}
                      <span
                        suppressHydrationWarning
                        className={cx(
                          "inline-flex items-center gap-1 rounded-full px-3 py-1 text-[16px] font-bold tabular-nums",
                          tono === "mal" ? "bg-mal text-white" : tono === "atento" ? "bg-atento-suave text-atento" : tono === "bien" ? "bg-bien-suave text-bien" : "bg-white text-tinta",
                        )}
                      >
                        <Clock className="size-4" aria-hidden /> {min} min
                      </span>
                    </header>
                    <ul className="flex flex-col gap-1.5">
                      {k.items.map((i, n) => (
                        <li key={n} className={cx(i.anulado && "text-tinta-3 line-through")}>
                          <p className="text-[18px] font-semibold">
                            {i.cantidad} × {i.nombre}
                            {i.anulado && " (anulado)"}
                          </p>
                          {i.extras.length > 0 && <p className="text-[16px] text-tinta-2">+ {i.extras.join(", ")}</p>}
                          {i.nota && <p className="text-[16px] font-semibold text-atento">» {i.nota}</p>}
                        </li>
                      ))}
                    </ul>
                    {k.nota && <p className="rounded-2xl bg-atento-suave px-3 py-2 text-[16px] font-semibold text-atento">Nota: {k.nota}</p>}
                    <div className="flex gap-2">
                      {puedeCambiar && col.siguiente && (
                        <button
                          onClick={() => avanzar(k.id, col.siguiente!)}
                          disabled={pendiente}
                          className={cx("presionable min-h-12 flex-1 rounded-full px-4 font-semibold text-white disabled:opacity-60", col.id === "pendiente" ? "bg-tinta" : "bg-bien")}
                        >
                          {col.boton}
                        </button>
                      )}
                      {puedeCambiar && col.id !== "pendiente" && (
                        <button onClick={() => avanzar(k.id, col.id === "listo" ? "preparacion" : "pendiente")} disabled={pendiente} className="presionable min-h-12 rounded-full bg-white px-4 text-[16px] font-semibold text-tinta-2">
                          Regresar
                        </button>
                      )}
                      <a href={`/imprimir/comanda/${k.id}`} target="_blank" rel="noopener" className="presionable grid size-12 place-items-center rounded-full bg-white text-tinta-2 hover:text-tinta" aria-label={`Reimprimir comanda ${k.numero}`}>
                        <Printer className="size-5" />
                      </a>
                    </div>
                  </article>
                );
              })}
            </section>
          );
        })}
      </div>
    </div>
  );
}