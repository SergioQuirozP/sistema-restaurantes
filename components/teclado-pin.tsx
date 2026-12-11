"use client";

import { useCallback, useEffect, useState } from "react";
import { cx } from "./ui";

/**
 * Teclado numérico grande para PIN de 4 dígitos. Envía solo al completar 4 dígitos.
 * También acepta el teclado físico (números y borrar).
 */
export function TecladoPin({
  onCompleto,
  ocupado,
  error,
  bloqueado,
  etiqueta = "PIN de 4 dígitos",
}: {
  onCompleto: (pin: string) => Promise<boolean> | boolean;
  ocupado?: boolean;
  error?: string | null;
  bloqueado?: boolean;
  etiqueta?: string;
}) {
  const [pin, setPin] = useState("");
  const [sacudir, setSacudir] = useState(0);

  const enviar = useCallback(
    async (completo: string) => {
      const ok = await onCompleto(completo);
      if (!ok) {
        setSacudir((s) => s + 1);
        setPin("");
      }
    },
    [onCompleto],
  );

  const tocar = useCallback(
    (d: string) => {
      if (ocupado || bloqueado || pin.length >= 4) return;
      const nuevo = pin + d;
      setPin(nuevo);
      if (nuevo.length === 4) void enviar(nuevo);
    },
    [ocupado, bloqueado, enviar, pin],
  );

  const borrar = useCallback(() => setPin((p) => p.slice(0, -1)), []);

  useEffect(() => {
    function tecla(e: KeyboardEvent) {
      if (/^\d$/.test(e.key)) tocar(e.key);
      else if (e.key === "Backspace") borrar();
    }
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [tocar, borrar]);

  const teclas = ["1", "2", "3", "4", "5", "6", "7", "8", "9"];

  return (
    <div className="flex flex-col items-center gap-6">
      <div
        key={sacudir}
        role="status"
        aria-label={`${etiqueta}: ${pin.length} de 4`}
        className={cx("flex gap-4", sacudir > 0 && "sacudir")}
      >
        {[0, 1, 2, 3].map((i) => (
          <span
            key={i}
            className={cx(
              "size-5 rounded-full border-2 transition-transform duration-150",
              i < pin.length ? "scale-110 border-luvio bg-luvio" : "border-cielo-3 bg-white",
            )}
          />
        ))}
      </div>
      <p aria-live="polite" className={cx("min-h-6 text-center text-[17px] font-semibold", error ? "text-mal" : "text-tinta-2")}>
        {error ?? (ocupado ? "Revisando…" : etiqueta)}
      </p>
      <div className="grid grid-cols-3 gap-3">
        {teclas.map((t) => (
          <BotonTecla key={t} onClick={() => tocar(t)} disabled={ocupado || bloqueado}>
            {t}
          </BotonTecla>
        ))}
        <span />
        <BotonTecla onClick={() => tocar("0")} disabled={ocupado || bloqueado}>
          0
        </BotonTecla>
        <BotonTecla onClick={borrar} disabled={ocupado || pin.length === 0} etiqueta="Borrar último dígito" suave>
          Borrar
        </BotonTecla>
      </div>
    </div>
  );
}

function BotonTecla({
  children,
  onClick,
  disabled,
  etiqueta,
  suave,
}: {
  children: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
  etiqueta?: string;
  suave?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={etiqueta}
      className={cx(
        "presionable num flex size-[76px] items-center justify-center rounded-full font-[family-name:var(--font-titulo)] font-bold disabled:opacity-40 sm:size-[84px]",
        suave ? "text-[17px] text-tinta-2 hover:bg-white/70" : "vidrio text-[30px] text-tinta hover:bg-white",
      )}
    >
      {children}
    </button>
  );
}
