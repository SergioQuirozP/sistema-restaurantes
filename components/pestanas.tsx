import Link from "next/link";
import { cx } from "./ui";

export interface Pestana {
  id: string;
  texto: string;
  href: string;
}

/**
 * Pestañas internas de un apartado (Despensa, Configuración, Mostrador…).
 * Caben en una línea en escritorio; en celular se desplazan de lado.
 */
export function Pestanas({ items, activa, etiqueta }: { items: Pestana[]; activa: string; etiqueta: string }) {
  return (
    <nav aria-label={etiqueta} className="mb-6 -mx-1 overflow-x-auto px-1 pb-1">
      <ul className="inline-flex min-w-max gap-1 rounded-full bg-white/65 p-1 shadow-[inset_0_0_0_1px_rgba(11,31,58,.06)]">
        {items.map((p) => (
          <li key={p.id}>
            <Link
              href={p.href}
              aria-current={p.id === activa ? "page" : undefined}
              className={cx(
                "presionable inline-flex min-h-11 items-center rounded-full px-4 text-[15px] font-semibold whitespace-nowrap sm:px-5",
                p.id === activa ? "bg-tinta text-white" : "text-tinta-2 hover:bg-white hover:text-tinta",
              )}
            >
              {p.texto}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
