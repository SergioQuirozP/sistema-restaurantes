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
    <nav aria-label={etiqueta} className="mb-6 overflow-x-auto">
      <ul className="flex min-w-max gap-6 border-b border-cielo-2 sm:gap-8">
        {items.map((p) => (
          <li key={p.id}>
            <Link
              href={p.href}
              aria-current={p.id === activa ? "page" : undefined}
              className={cx(
                "relative inline-flex min-h-12 items-center px-1 text-[16px] font-semibold whitespace-nowrap transition-colors",
                "after:absolute after:inset-x-0 after:-bottom-px after:h-[3px] after:rounded-t-full",
                p.id === activa ? "text-luvio after:bg-luvio" : "text-tinta-3 hover:text-tinta",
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
