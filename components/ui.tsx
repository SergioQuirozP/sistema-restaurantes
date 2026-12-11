/** Piezas base del sistema de diseño (DESIGN.md). Sirven en servidor y cliente. */
import type { ComponentProps, ReactNode } from "react";
import Link from "next/link";
import { pctCorto } from "@/lib/formato";

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(" ");
}

type Variante = "principal" | "secundario" | "suave" | "peligro" | "fantasma";

const VARIANTES: Record<Variante, string> = {
  principal: "bg-luvio text-white shadow-[0_10px_24px_-14px_rgba(24,20,243,.75)] hover:bg-luvio-hondo",
  secundario: "vidrio text-tinta hover:bg-white",
  suave: "bg-luvio-suave text-luvio-hondo hover:bg-[#dfe2fd]",
  peligro: "bg-mal text-white hover:bg-[#931c13]",
  fantasma: "text-tinta-2 hover:bg-white hover:text-tinta",
};

const BASE_BOTON =
  "presionable inline-flex min-h-12 items-center justify-center gap-2 rounded-full px-5 text-[17px] font-semibold disabled:cursor-not-allowed disabled:opacity-50 select-none whitespace-nowrap";

export function claseBoton(v: Variante = "principal", extra?: string) {
  return cx(BASE_BOTON, VARIANTES[v], extra);
}

export function Boton({ variante = "principal", className, ...p }: ComponentProps<"button"> & { variante?: Variante }) {
  return <button type="button" {...p} className={claseBoton(variante, className)} />;
}

export function BotonEnlace({
  variante = "principal",
  className,
  ...p
}: ComponentProps<typeof Link> & { variante?: Variante }) {
  return <Link {...p} className={claseBoton(variante, className)} />;
}

export type Tono = "bien" | "mal" | "neutro";

/** Color de un número: verde si va bien, rojo si va peor de lo esperado, negro si es neutro. */
export function claseTono(t: Tono | null | undefined): string {
  return t === "bien" ? "text-bien" : t === "mal" ? "text-mal" : "text-tinta";
}

/**
 * Tono de una ganancia según el semáforo del margen neto real:
 * pérdida o semáforo rojo = rojo; semáforo verde = verde; ajustado o sin datos = negro.
 */
export function tonoGanancia(semaforo: string | null | undefined, valor?: number | string | null): Tono {
  if (valor !== null && valor !== undefined && Number(valor) < 0) return "mal";
  if (semaforo === "rojo") return "mal";
  if (semaforo === "verde") return "bien";
  return "neutro";
}

export function Tarjeta({ className, ...p }: ComponentProps<"section">) {
  return <section {...p} className={cx("vidrio rounded-[var(--radius-tarjeta)] p-5 sm:p-7", className)} />;
}

/**
 * Título grande + línea de propósito con ejemplo. `clave` es la frase que va en negrita (sin fondo).
 * Ej.: proposito="Aquí ves {clave} en cada canal. Ej.: ..." clave="cuánto ganas por plato".
 */
export function Encabezado({
  titulo,
  proposito,
  clave,
  acciones,
  volver,
}: {
  titulo: string;
  proposito: string;
  clave: string;
  acciones?: ReactNode;
  volver?: { href: string; texto: string };
}) {
  const [antes, despues] = proposito.split("{clave}");
  return (
    <header className="entrada mb-6 flex flex-col gap-4 sm:mb-7 lg:flex-row lg:items-end lg:justify-between">
      <div className="max-w-3xl">
        {volver && (
          <Link
            href={volver.href}
            className="presionable mb-4 inline-flex min-h-12 items-center gap-2 rounded-full px-1 text-[17px] font-semibold text-luvio hover:text-luvio-hondo"
          >
            <span aria-hidden>←</span> {volver.texto}
          </Link>
        )}
        <h1 className="text-[28px] leading-[1.1] font-bold tracking-[-0.025em] text-balance text-tinta [overflow-wrap:anywhere] sm:text-[32px]">{titulo}</h1>
        <p className="mt-2 text-[17px] leading-relaxed text-tinta-2 sm:text-[18px]">
          {antes}
          <strong className="font-semibold text-tinta">{clave}</strong>
          {despues}
        </p>
      </div>
      {acciones && <div className="flex flex-wrap gap-3">{acciones}</div>}
    </header>
  );
}

export function Seccion({ titulo, descripcion, children, acciones, className }: { titulo: string; descripcion?: string; children: ReactNode; acciones?: ReactNode; className?: string }) {
  return (
    <Tarjeta className={className}>
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div className="max-w-2xl">
          <h2 className="text-[21px] leading-tight font-bold tracking-[-0.015em]">{titulo}</h2>
          {descripcion && <p className="mt-1.5 text-[17px] text-tinta-2">{descripcion}</p>}
        </div>
        {acciones && <div className="flex flex-wrap gap-2">{acciones}</div>}
      </div>
      {children}
    </Tarjeta>
  );
}

export const claseEntrada =
  "w-full min-h-12 rounded-full border border-cielo-2 bg-white px-5 text-[18px] text-tinta placeholder:text-tinta-3 focus:border-luvio focus:outline-none focus:ring-4 focus:ring-luvio/15 disabled:bg-cielo disabled:text-tinta-2";

/** Campo con etiqueta visible, ayuda debajo y error junto al campo. */
export function Campo({
  etiqueta,
  ayuda,
  error,
  children,
  htmlFor,
  className,
}: {
  etiqueta: string;
  ayuda?: string;
  error?: string | null;
  children: ReactNode;
  htmlFor?: string;
  className?: string;
}) {
  return (
    <div className={cx("flex flex-col gap-1.5", className)}>
      <label htmlFor={htmlFor} className="px-1 text-[17px] font-semibold text-tinta">
        {etiqueta}
      </label>
      {children}
      {ayuda && <p className="px-1 text-[16px] leading-snug text-tinta-2">{ayuda}</p>}
      {error && (
        <p role="alert" className="px-1 text-[16px] font-semibold text-mal">
          {error}
        </p>
      )}
    </div>
  );
}

export function Entrada({ className, ...p }: ComponentProps<"input">) {
  return <input {...p} className={cx(claseEntrada, className)} />;
}

export function Selector({ className, children, ...p }: ComponentProps<"select">) {
  return (
    <select
      {...p}
      className={cx(
        claseEntrada,
        "appearance-none bg-[url('data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 width=%2216%22 height=%2216%22 viewBox=%220 0 24 24%22 fill=%22none%22 stroke=%22%233c5373%22 stroke-width=%222%22><path d=%22m6 9 6 6 6-6%22/></svg>')] bg-[length:18px] bg-[right_18px_center] bg-no-repeat pr-12",
        className,
      )}
    >
      {children}
    </select>
  );
}

export function Pildora({ tono = "cielo", children, className }: { tono?: "cielo" | "bien" | "atento" | "mal" | "luvio" | "gris"; children: ReactNode; className?: string }) {
  const tonos = {
    cielo: "bg-cielo text-tinta-2",
    bien: "bg-bien-suave text-bien",
    atento: "bg-atento-suave text-atento",
    mal: "bg-mal-suave text-mal",
    luvio: "bg-luvio-suave text-luvio-hondo",
    gris: "bg-[#eef1f5] text-tinta-2",
  };
  return (
    <span className={cx("inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[15px] font-semibold whitespace-nowrap", tonos[tono], className)}>
      {children}
    </span>
  );
}

/** Ya no se marca cada fila: una sola barra arriba avisa que hay datos de ejemplo (components/barra-ejemplo). */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function DatoEjemplo(_: { si: boolean | null | undefined }) {
  return null;
}

/** Semáforo de food cost: verde dentro del umbral, ámbar a 5 puntos o menos, rojo encima. */
export function Semaforo({ valor, umbral }: { valor: string | number | null; umbral: string | number }) {
  if (valor === null || valor === undefined) return <Pildora tono="gris">Sin precio</Pildora>;
  const v = Number(valor);
  const u = Number(umbral);
  const tono = v > u ? "mal" : v > u - 5 ? "atento" : "bien";
  const texto = v > u ? "Alto" : v > u - 5 ? "Cerca" : "Bien";
  return (
    <span className="inline-flex items-center gap-2">
      <span
        aria-hidden
        className={cx("size-3 rounded-full", tono === "mal" ? "bg-mal" : tono === "atento" ? "bg-atento" : "bg-bien")}
      />
      <span className="num font-semibold">{pctCorto(v)}</span>
      <span className="sr-only">({texto})</span>
    </span>
  );
}

export function Vacio({ titulo, texto, accion }: { titulo: string; texto: string; accion?: ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-3 rounded-[22px] border border-dashed border-cielo-3 bg-white/50 p-6 sm:p-8">
      <p className="font-[family-name:var(--font-titulo)] text-[22px] font-bold">{titulo}</p>
      <p className="max-w-xl text-tinta-2">{texto}</p>
      {accion}
    </div>
  );
}

export function Paso({ numero, titulo, children, activo = true }: { numero: number; titulo: string; children?: ReactNode; activo?: boolean }) {
  return (
    <div className={cx("flex gap-5", !activo && "opacity-55")}>
      <span className="num font-[family-name:var(--font-titulo)] text-[56px] leading-none font-extrabold tracking-[-0.04em] text-luvio">
        {String(numero).padStart(2, "0")}
      </span>
      <div className="min-w-0 flex-1 pt-1">
        <h3 className="text-[22px] font-bold tracking-[-0.02em]">{titulo}</h3>
        <div className="mt-2 text-tinta-2">{children}</div>
      </div>
    </div>
  );
}

export function Aviso({ tono = "luvio", children }: { tono?: "luvio" | "bien" | "atento" | "mal"; children: ReactNode }) {
  const tonos = {
    luvio: "bg-luvio-suave text-luvio-hondo",
    bien: "bg-bien-suave text-bien",
    atento: "bg-atento-suave text-atento",
    mal: "bg-mal-suave text-mal",
  };
  return <div role={tono === "mal" ? "alert" : "status"} className={cx("rounded-[20px] px-5 py-4 text-[17px] font-medium", tonos[tono])}>{children}</div>;
}
