import { MessageCircle } from "lucide-react";
import { cantidadLegible } from "@/lib/formato";
import { enlaceWhatsApp, telefonoWhatsApp } from "@/lib/whatsapp";

export interface ProveedorWhatsApp {
  id: string;
  nombre: string;
  telefono: string | null;
  faltan: { nombre: string; cantidad: number; unidad: string }[];
}

/** Arma el mensaje del pedido con lo que está por debajo del mínimo. */
export function mensajePedido(p: ProveedorWhatsApp, local: string): string {
  const lineas = p.faltan.length ? p.faltan.map((f) => `• ${f.nombre}: ${cantidadLegible(f.cantidad, f.unidad)}`) : ["• "];
  return `Hola ${p.nombre}, te paso el pedido de hoy para ${local}:\n${lineas.join("\n")}\n\n¡Gracias!`;
}

export function PedirWhatsApp({ proveedores, local }: { proveedores: ProveedorWhatsApp[]; local: string }) {
  const conTelefono = proveedores.filter((p) => telefonoWhatsApp(p.telefono));
  if (!conTelefono.length) return null;
  return (
    <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {conTelefono.map((p) => (
        <li key={p.id} className="vidrio flex flex-col gap-3 rounded-[22px] p-4">
          <div className="min-w-0">
            <p className="font-semibold [overflow-wrap:anywhere]">{p.nombre}</p>
            <p className="text-[15px] text-tinta-2">
              {p.faltan.length
                ? `${p.faltan.length} ${p.faltan.length === 1 ? "insumo" : "insumos"} por debajo del mínimo: ya van en el mensaje.`
                : "Todo su stock está bien. El mensaje sale listo para que escribas el pedido."}
            </p>
          </div>
          <a
            href={enlaceWhatsApp(mensajePedido(p, local), p.telefono)}
            target="_blank"
            rel="noopener noreferrer"
            className="presionable inline-flex min-h-11 items-center justify-center gap-2 self-start rounded-full bg-[#1f9d55] px-4 font-semibold text-white hover:bg-[#178a49]"
          >
            <MessageCircle aria-hidden className="size-5" /> Pedir por WhatsApp
          </a>
        </li>
      ))}
    </ul>
  );
}