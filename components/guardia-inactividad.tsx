"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { bloquearPorInactividad, mantenerActivo } from "@/app/acciones/sesion";

/**
 * Pide el PIN otra vez después de 5 minutos sin tocar la pantalla.
 * Mientras hay actividad, renueva la sesión del operador en el servidor cada minuto.
 */
export function GuardiaInactividad({ minutos }: { minutos: number }) {
  const router = useRouter();
  const ultima = useRef(0);
  const ultimoPing = useRef(0);

  useEffect(() => {
    ultima.current = Date.now();
    ultimoPing.current = Date.now();
    const marcar = () => {
      ultima.current = Date.now();
    };
    const eventos = ["pointerdown", "keydown", "wheel", "touchstart"] as const;
    eventos.forEach((e) => window.addEventListener(e, marcar, { passive: true }));

    const reloj = window.setInterval(async () => {
      const ahora = Date.now();
      if (ahora - ultima.current >= minutos * 60_000) {
        window.clearInterval(reloj);
        await bloquearPorInactividad();
        return;
      }
      if (ultima.current > ultimoPing.current && ahora - ultimoPing.current >= 60_000) {
        ultimoPing.current = ahora;
        const sigue = await mantenerActivo();
        if (!sigue) router.replace("/quien-eres?inactivo=1");
      }
    }, 15_000);

    return () => {
      window.clearInterval(reloj);
      eventos.forEach((e) => window.removeEventListener(e, marcar));
    };
  }, [minutos, router]);

  return null;
}
