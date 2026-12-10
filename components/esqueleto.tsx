/**
 * Esqueletos de carga: el mismo dibujo de cada pantalla con bloques celestes suaves.
 * Aparecen al instante al hacer clic en el menú (loading.tsx) mientras llegan los datos.
 * Sin animación de brillo: un pulso de opacidad muy lento (solo opacity, en su propia capa).
 */
import { cx } from "./ui";

export function Bloque({ className }: { className?: string }) {
  return <span aria-hidden className={cx("esqueleto-bloque block rounded-full", className)} />;
}

function Marco({ etiqueta, children }: { etiqueta: string; children: React.ReactNode }) {
  return (
    <div data-esqueleto role="status" aria-live="polite" aria-busy="true">
      <span className="sr-only">Cargando {etiqueta}…</span>
      <div className="mb-7 sm:mb-9">
        <Bloque className="h-10 w-56 rounded-[14px] sm:h-14 sm:w-72" />
        <Bloque className="mt-5 h-5 w-full max-w-2xl" />
        <Bloque className="mt-2.5 h-5 w-2/3 max-w-xl" />
      </div>
      {children}
    </div>
  );
}

function Tarjeta({ className, children }: { className?: string; children?: React.ReactNode }) {
  return <div className={cx("superficie rounded-[var(--radius-tarjeta)] p-5", className)}>{children}</div>;
}

export function EsqueletoIndicadores({ n = 4 }: { n?: number }) {
  return (
    <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
      {Array.from({ length: n }, (_, i) => (
        <Tarjeta key={i} className="!rounded-[24px] !p-4 sm:!p-5">
          <Bloque className="h-4 w-24" />
          <Bloque className="mt-3 h-9 w-28 rounded-[12px]" />
          <Bloque className="mt-3 h-3.5 w-32" />
        </Tarjeta>
      ))}
    </div>
  );
}

export function EsqueletoFiltros() {
  return (
    <Tarjeta className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end">
      <div className="flex-1">
        <Bloque className="h-4 w-20" />
        <Bloque className="mt-2.5 h-12 w-full" />
      </div>
      <div className="flex-1">
        <Bloque className="h-4 w-24" />
        <Bloque className="mt-2.5 h-12 w-full" />
      </div>
      <Bloque className="h-12 w-28" />
    </Tarjeta>
  );
}

export function EsqueletoLista({ filas = 8, columnas = 2 }: { filas?: number; columnas?: 1 | 2 | 3 }) {
  return (
    <div className={cx("grid gap-2", columnas === 2 && "lg:grid-cols-2", columnas === 3 && "md:grid-cols-2 xl:grid-cols-3")}>
      {Array.from({ length: filas }, (_, i) => (
        <Tarjeta key={i} className="!rounded-[22px] !px-5 !py-4">
          <div className="flex items-start justify-between gap-4">
            <Bloque className={cx("h-5", i % 3 === 0 ? "w-2/3" : i % 3 === 1 ? "w-1/2" : "w-3/5")} />
            <Bloque className="h-5 w-20" />
          </div>
          <Bloque className="mt-3 h-3.5 w-4/5" />
        </Tarjeta>
      ))}
    </div>
  );
}

export function EsqueletoTabla({ filas = 10 }: { filas?: number }) {
  return (
    <Tarjeta className="!p-0">
      <div className="flex gap-6 border-b border-cielo-2 px-5 py-4">
        {[30, 14, 12, 12, 12, 10].map((w, i) => (
          <div key={i} style={{ width: `${w}%` }}>
            <Bloque className="h-4" />
          </div>
        ))}
      </div>
      {Array.from({ length: filas }, (_, i) => (
        <div key={i} className="flex items-center gap-6 border-b border-cielo-2/70 px-5 py-4 last:border-0">
          <div style={{ width: "30%" }}>
            <Bloque className={cx("h-4", i % 2 ? "w-3/4" : "w-full")} />
            <Bloque className="mt-2 h-3 w-1/3" />
          </div>
          {[14, 12, 12, 12, 10].map((w, k) => (
            <div key={k} style={{ width: `${w}%` }}>
              <Bloque className="ml-auto h-4 w-4/5" />
            </div>
          ))}
        </div>
      ))}
    </Tarjeta>
  );
}

export function EsqueletoPestanas({ n = 6 }: { n?: number }) {
  return (
    <div className="mb-6 flex gap-2 overflow-hidden">
      {Array.from({ length: n }, (_, i) => (
        <Bloque key={i} className="h-12 w-28 shrink-0" />
      ))}
    </div>
  );
}

export function EsqueletoFormulario() {
  return (
    <Tarjeta className="sm:p-7">
      <Bloque className="h-7 w-48 rounded-[10px]" />
      <Bloque className="mt-3 h-4 w-2/3" />
      <div className="mt-6 grid gap-5 sm:grid-cols-2">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i}>
            <Bloque className="h-4 w-28" />
            <Bloque className="mt-2.5 h-12 w-full" />
            <Bloque className="mt-2 h-3.5 w-3/4" />
          </div>
        ))}
      </div>
    </Tarjeta>
  );
}

export function EsqueletoPagina({ etiqueta, children }: { etiqueta: string; children: React.ReactNode }) {
  return <Marco etiqueta={etiqueta}>{children}</Marco>;
}
