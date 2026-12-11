"use client";
/**
 * Un número redondeado que guarda su valor exacto: al pasar el cursor (o mantener presionado en el celular)
 * aparece el valor con 6 decimales. Ej.: "S/ 7.12 por litro" → "Exacto: S/ 0.007119 por ml".
 */
import { useRef, useState, type ReactNode } from "react";
import { cx } from "./ui";

export function ConExacto({ exacto, children, className }: { exacto: string; children: ReactNode; className?: string }) {
  const [abierto, setAbierto] = useState(false);
  const temporizador = useRef<number | undefined>(undefined);
  const soltar = () => window.clearTimeout(temporizador.current);
  return (
    <span
      className={cx("relative inline-block cursor-help decoration-tinta-3 decoration-dotted underline-offset-4 hover:underline", className)}
      title={`Exacto: ${exacto}`}
      tabIndex={0}
      aria-label={undefined}
      onPointerDown={(e) => {
        if (e.pointerType !== "touch") return;
        temporizador.current = window.setTimeout(() => setAbierto(true), 450);
      }}
      onPointerUp={soltar}
      onPointerCancel={soltar}
      onPointerLeave={() => {
        soltar();
        setAbierto(false);
      }}
      onBlur={() => setAbierto(false)}
      onContextMenu={(e) => {
        if (abierto) e.preventDefault();
      }}
    >
      {children}
      <span className="sr-only"> (exacto: {exacto})</span>
      {abierto && (
        <span role="tooltip" className="hoja absolute bottom-full left-1/2 z-30 mb-2 -translate-x-1/2 rounded-full bg-tinta px-3 py-1.5 text-[14px] font-semibold whitespace-nowrap text-white">
          Exacto: {exacto}
        </span>
      )}
    </span>
  );
}
