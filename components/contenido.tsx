"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { cx } from "@/components/ui";

/** El contenido va centrado y con ancho cómodo, salvo en el Mostrador: ahí el cajero usa casi toda la pantalla. */
export function ContenidoPrincipal({ children }: { children: ReactNode }) {
  const ancho = usePathname().startsWith("/mostrador");
  return (
    <main
      id="contenido"
      className={cx(
        "mx-auto w-full min-w-0 flex-1 px-4 pt-6 pb-16 sm:px-6 lg:pt-8",
        ancho ? "max-w-[1920px] lg:px-8" : "max-w-[1280px] lg:px-10",
      )}
    >
      {children}
    </main>
  );
}