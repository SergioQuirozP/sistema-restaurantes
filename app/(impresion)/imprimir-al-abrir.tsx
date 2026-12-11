"use client";

import { useEffect } from "react";

export function ImprimirAlAbrir() {
  useEffect(() => {
    const t = setTimeout(() => window.print(), 350);
    return () => clearTimeout(t);
  }, []);
  return (
    <div className="no-imprimir mt-6 flex gap-2">
      <button type="button" onClick={() => window.print()} className="presionable min-h-12 flex-1 rounded-full bg-luvio px-4 font-semibold text-white">
        Imprimir
      </button>
      <button type="button" onClick={() => window.close()} className="presionable min-h-12 flex-1 rounded-full bg-white px-4 font-semibold text-tinta">
        Cerrar
      </button>
    </div>
  );
}