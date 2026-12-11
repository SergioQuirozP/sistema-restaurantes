import { pctCorto } from "@/lib/formato";
import { cx } from "./ui";

const TEXTO = { verde: "Bien", ambar: "Ajustado", rojo: "Revisar", sin_precio: "Sin precio" } as const;
const PUNTO = { verde: "bg-bien", ambar: "bg-atento", rojo: "bg-mal", sin_precio: "bg-tinta-3" } as const;
const FONDO = { verde: "bg-bien-suave text-bien", ambar: "bg-atento-suave text-atento", rojo: "bg-mal-suave text-mal", sin_precio: "bg-[#eef1f5] text-tinta-2" } as const;

/** Semáforo sobre el margen neto real (después de IGV, receta, empaques y comisión). Color + texto, nunca solo color. */
export function SemaforoReal({ semaforo, margen, className }: { semaforo: keyof typeof TEXTO; margen?: string | number | null; className?: string }) {
  return (
    <span className={cx("inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[14px] font-semibold whitespace-nowrap", FONDO[semaforo], className)}>
      <span aria-hidden className={cx("size-2.5 rounded-full", PUNTO[semaforo])} />
      {TEXTO[semaforo]}
      {margen !== undefined && margen !== null && semaforo !== "sin_precio" && <span className="num font-medium opacity-80">{pctCorto(margen)}</span>}
    </span>
  );
}
