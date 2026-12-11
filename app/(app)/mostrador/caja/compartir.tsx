"use client";

import { useState } from "react";
import { Copy, Check, MessageCircle } from "lucide-react";
import { enlaceWhatsApp } from "@/lib/whatsapp";
import { cx } from "@/components/ui";

/** "Enviar cierre por WhatsApp" y "Copiar texto". */
export function CompartirCierre({ texto, titulo = "Enviar cierre por WhatsApp", className }: { texto: string; titulo?: string; className?: string }) {
  const [copiado, setCopiado] = useState(false);
  async function copiar() {
    try {
      await navigator.clipboard.writeText(texto);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2200);
    } catch {
      setCopiado(false);
    }
  }
  return (
    <div className={cx("flex flex-wrap gap-2", className)}>
      <a
        href={enlaceWhatsApp(texto)}
        target="_blank"
        rel="noopener noreferrer"
        className="presionable inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-full bg-[#1f9d55] px-5 font-semibold whitespace-nowrap text-white hover:bg-[#178a49]"
      >
        <MessageCircle aria-hidden className="size-5" /> {titulo}
      </a>
      <button
        type="button"
        onClick={copiar}
        className="presionable inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-white px-5 font-semibold text-tinta hover:bg-luvio-suave"
      >
        {copiado ? <Check aria-hidden className="size-5 text-bien" /> : <Copy aria-hidden className="size-5" />}
        <span aria-live="polite">{copiado ? "Copiado" : "Copiar texto"}</span>
      </button>
    </div>
  );
}