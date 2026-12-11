"use client";

import type { DefCampo } from "@/lib/config/tablas";
import { Campo, Entrada, Selector, cx } from "./ui";

export type ValorForm = string | boolean;

/** Dibuja el control adecuado para un campo de configuración, con su ayuda debajo. */
export function CampoDinamico({
  def,
  valor,
  onCambio,
  opcionesRef,
  id,
  deshabilitado,
}: {
  def: DefCampo;
  valor: ValorForm;
  onCambio: (v: ValorForm) => void;
  opcionesRef?: { valor: string; texto: string }[];
  id: string;
  deshabilitado?: boolean;
}) {
  if (def.tipo === "bool") {
    return (
      <label
        htmlFor={id}
        className={cx(
          "flex min-h-12 cursor-pointer items-start gap-3 rounded-[20px] bg-white/70 px-4 py-3",
          deshabilitado && "cursor-not-allowed opacity-60",
        )}
      >
        <input
          id={id}
          type="checkbox"
          checked={valor === true}
          disabled={deshabilitado}
          onChange={(e) => onCambio(e.target.checked)}
          className="mt-0.5 size-6 shrink-0 accent-[var(--color-luvio)]"
        />
        <span>
          <span className="block font-semibold">{def.etiqueta}</span>
          {def.ayuda && <span className="mt-0.5 block text-[16px] leading-snug text-tinta-2">{def.ayuda}</span>}
        </span>
      </label>
    );
  }

  let control: React.ReactNode;
  const v = typeof valor === "string" ? valor : "";
  if (def.tipo === "opcion" || def.tipo === "ref") {
    const opciones = def.tipo === "opcion" ? def.opciones ?? [] : opcionesRef ?? [];
    control = (
      <Selector id={id} value={v} disabled={deshabilitado} onChange={(e) => onCambio(e.target.value)} required={def.requerido}>
        {!def.requerido || !v ? <option value="">{def.requerido ? "Elige una opción" : "Ninguno"}</option> : null}
        {opciones.map((o) => (
          <option key={o.valor} value={o.valor}>
            {o.texto}
          </option>
        ))}
      </Selector>
    );
  } else if (def.tipo === "pct" || def.tipo === "dinero" || def.tipo === "numero" || def.tipo === "entero") {
    const prefijo = def.tipo === "dinero" ? "S/" : null;
    const sufijo = def.tipo === "pct" ? "%" : null;
    control = (
      <div className="relative">
        {prefijo && <span className="pointer-events-none absolute top-1/2 left-5 -translate-y-1/2 font-semibold text-tinta-2">{prefijo}</span>}
        <Entrada
          id={id}
          type="text"
          inputMode="decimal"
          value={v}
          disabled={deshabilitado}
          onChange={(e) => onCambio(e.target.value)}
          className={cx("num", prefijo && "pl-12", sufijo && "pr-11")}
          required={def.requerido}
        />
        {sufijo && <span className="pointer-events-none absolute top-1/2 right-5 -translate-y-1/2 font-semibold text-tinta-2">{sufijo}</span>}
      </div>
    );
  } else {
    control = (
      <Entrada
        id={id}
        type={def.tipo === "fecha" ? "date" : def.tipo === "hora" ? "time" : "text"}
        value={v}
        disabled={deshabilitado}
        onChange={(e) => onCambio(e.target.value)}
        required={def.requerido}
        maxLength={def.tipo === "texto" ? 200 : undefined}
      />
    );
  }
  return (
    <Campo etiqueta={def.etiqueta + (def.requerido ? "" : " (opcional)")} ayuda={def.ayuda} htmlFor={id}>
      {control}
    </Campo>
  );
}
