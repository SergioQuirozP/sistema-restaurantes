"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2 } from "lucide-react";
import { marcarCompraPagada } from "@/app/acciones/carta";
import { Aviso, cx } from "@/components/ui";
import { fecha, sol } from "@/lib/formato";

export interface PagoPendiente {
  id: string;
  proveedor: string;
  insumo: string;
  monto: string;
  paga_el: string;
}

function dias(paga: string, hoy: string) {
  return Math.round((new Date(`${paga}T12:00:00Z`).getTime() - new Date(`${hoy}T12:00:00Z`).getTime()) / 86400000);
}

/** Compras al crédito que faltan pagar, de la más urgente a la menos. */
export function PorPagar({ pagos, hoy, puedePagar }: { pagos: PagoPendiente[]; hoy: string; puedePagar: boolean }) {
  const router = useRouter();
  const [pendiente, iniciar] = useTransition();
  const [aviso, setAviso] = useState<{ tono: "bien" | "mal"; texto: string } | null>(null);
  const total = pagos.reduce((s, p) => s + Number(p.monto), 0);

  return (
    <div className="flex flex-col gap-3">
      <p className="text-[16px]">
        Debes <span className="num font-bold tabular-nums">{sol(total)}</span> a tus proveedores.
      </p>
      {aviso && <Aviso tono={aviso.tono}>{aviso.texto}</Aviso>}
      <ul className="flex flex-col gap-2">
        {pagos.map((p) => {
          const d = dias(p.paga_el, hoy);
          const estado = d < 0 ? { t: `Vencido hace ${-d} ${d === -1 ? "día" : "días"}`, c: "bg-mal-suave text-mal" } : d === 0 ? { t: "Vence hoy", c: "bg-atento-suave text-atento" } : d <= 3 ? { t: `Vence en ${d} ${d === 1 ? "día" : "días"}`, c: "bg-atento-suave text-atento" } : { t: `Vence el ${fecha(`${p.paga_el}T12:00:00Z`)}`, c: "bg-cielo text-tinta-2" };
          return (
            <li key={p.id} className="flex flex-wrap items-center gap-3 rounded-[18px] border border-cielo-2 bg-white px-4 py-3">
              <span className="min-w-0 flex-1">
                <span className="block font-semibold [overflow-wrap:anywhere]">{p.proveedor}</span>
                <span className="block text-[15px] text-tinta-2 [overflow-wrap:anywhere]">{p.insumo}</span>
              </span>
              <span className={cx("rounded-full px-3 py-1 text-[14px] font-semibold", estado.c)}>{estado.t}</span>
              <span className="num w-24 text-right font-bold tabular-nums">{sol(p.monto)}</span>
              {puedePagar && (
                <button
                  type="button"
                  disabled={pendiente}
                  onClick={() =>
                    iniciar(async () => {
                      const r = await marcarCompraPagada(p.id);
                      setAviso(r.ok ? { tono: "bien", texto: `Listo: pagaste ${sol(p.monto)} a ${p.proveedor}.` } : { tono: "mal", texto: r.error ?? "No se pudo." });
                      router.refresh();
                    })
                  }
                  className="presionable inline-flex min-h-11 items-center gap-2 rounded-full bg-bien-suave px-4 font-semibold text-bien"
                >
                  <CheckCircle2 className="size-5" aria-hidden /> Ya pagué
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}