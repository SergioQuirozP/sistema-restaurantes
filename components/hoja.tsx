"use client";

import { useEffect, useRef, type ReactNode } from "react";

/** Hoja modal (abajo en celular, centrada en escritorio). Esc o tocar el fondo la cierra. */
export function Hoja({ titulo, descripcion, onCerrar, children, ancho = "max-w-lg" }: { titulo: string; descripcion?: ReactNode; onCerrar: () => void; children: ReactNode; ancho?: string }) {
  const caja = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const previo = document.activeElement as HTMLElement | null;
    caja.current?.querySelector<HTMLElement>("input, select, textarea, button")?.focus();
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onCerrar();
    window.addEventListener("keydown", esc);
    return () => {
      window.removeEventListener("keydown", esc);
      previo?.focus?.();
    };
  }, [onCerrar]);
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center p-3 sm:items-center" role="dialog" aria-modal="true" aria-labelledby="titulo-hoja">
      <div className="velo absolute inset-0 bg-tinta/30" onClick={onCerrar} />
      <div ref={caja} className={`hoja vidrio-fuerte relative flex max-h-[92dvh] w-full ${ancho} flex-col gap-5 overflow-y-auto rounded-[32px] p-6 sm:p-8`}>
        <div>
          <h2 id="titulo-hoja" className="text-[24px] font-bold tracking-[-0.02em]">
            {titulo}
          </h2>
          {descripcion && <p className="mt-1.5 text-tinta-2">{descripcion}</p>}
        </div>
        {children}
      </div>
    </div>
  );
}
