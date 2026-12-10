"use client";
import Link from "next/link";
import { useCallback, useMemo } from "react";
import { sol } from "@/lib/formato";
import { ListaAgrupada, normalizar, ponerEnDireccion, useBusqueda, type Grupo } from "@/components/lista-virtual";
import { BotonEnlace, Campo, DatoEjemplo, Entrada, Pildora, Semaforo, Vacio } from "@/components/ui";
import { InterruptorAgotado } from "./agotado";

const TIPO: Record<string, string> = { plato: "Plato", bebida: "Bebida", combo: "Combo", menu: "Menú" };

export interface ProductoCarta {
  id: string;
  nombre: string;
  categoria_id: string;
  tipo: string;
  agotado: boolean;
  es_ejemplo: boolean;
  precios: { canal: string; precio: string }[];
  fc: { food_cost_pct: string | null; food_cost_max_pct: string } | null;
}

interface Permisos {
  editar: boolean;
  verCosto: boolean;
  agotar: boolean;
}

export function ListaCarta({ categorias, productos, inicial, permisos }: { categorias: { id: string; nombre: string }[]; productos: ProductoCarta[]; inicial: string; permisos: Permisos }) {
  const { texto, setTexto, busqueda } = useBusqueda(inicial);
  const indice = useMemo(() => productos.map((p) => ({ p, n: normalizar(p.nombre) })), [productos]);
  const grupos = useMemo(() => {
    const q = normalizar(busqueda);
    const por = new Map<string, ProductoCarta[]>();
    for (const { p, n } of indice) if (!q || n.includes(q)) por.set(p.categoria_id, [...(por.get(p.categoria_id) ?? []), p]);
    return categorias
      .filter((c) => por.has(c.id))
      .map(
        (c): Grupo<ProductoCarta> => ({
          id: c.id,
          titulo: (
            <>
              {c.nombre} <span className="num text-[16px] font-medium text-tinta-2">({por.get(c.id)!.length})</span>
            </>
          ),
          items: por.get(c.id)!,
        }),
      );
  }, [indice, busqueda, categorias]);
  const total = grupos.reduce((s, g) => s + g.items.length, 0);
  const ver = useCallback((p: ProductoCarta) => <Producto p={p} permisos={permisos} />, [permisos]);

  return (
    <>
      <form role="search" onSubmit={(e) => e.preventDefault()} className="vidrio mb-6 flex flex-col gap-3 rounded-[var(--radius-tarjeta)] p-4 sm:p-5">
        <Campo etiqueta="Buscar en la carta" htmlFor="c-q">
          <Entrada
            id="c-q"
            type="search"
            name="q"
            value={texto}
            autoComplete="off"
            onChange={(e) => {
              setTexto(e.target.value);
              ponerEnDireccion({ q: e.target.value.trim() });
            }}
            placeholder="Ej.: broaster"
          />
        </Campo>
      </form>

      {total === 0 ? (
        <Vacio
          titulo={texto ? "No hay productos con ese nombre" : "Tu carta está vacía"}
          texto={texto ? "Prueba con otra palabra." : "Crea tus categorías y productos, o súbelos con la plantilla de Excel."}
          accion={permisos.editar && !texto ? <BotonEnlace href="/importar" variante="secundario">Importar desde Excel</BotonEnlace> : undefined}
        />
      ) : (
        <ListaAgrupada grupos={grupos} clave={claveProducto} render={ver} estimado={permisos.agotar ? 150 : 100} claseTitulo="px-1 text-[22px] font-bold tracking-[-0.01em]" etiqueta="Carta" />
      )}
    </>
  );
}

const claveProducto = (p: ProductoCarta) => p.id;

function Producto({ p, permisos }: { p: ProductoCarta; permisos: Permisos }) {
  const contenido = (
    <>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-semibold [overflow-wrap:anywhere]">{p.nombre}</p>
          <p className="mt-0.5 flex flex-wrap items-center gap-2 text-[14px] text-tinta-2">
            {TIPO[p.tipo]}
            {p.agotado && <Pildora tono="mal">Agotado</Pildora>}
            <DatoEjemplo si={p.es_ejemplo} />
          </p>
        </div>
        {p.fc && <Semaforo valor={p.fc.food_cost_pct} umbral={p.fc.food_cost_max_pct} />}
      </div>
      <p className="num mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[14px] text-tinta-2">
        {p.precios.length === 0 ? (
          <span className="font-semibold text-atento">Sin precios todavía</span>
        ) : (
          p.precios.map((x) => (
            <span key={x.canal}>
              {x.canal} <strong className="text-tinta">{sol(x.precio)}</strong>
            </span>
          ))
        )}
      </p>
    </>
  );
  return (
    <div role="listitem" className="fila flex h-full flex-col gap-3 rounded-[22px] px-4 py-3 sm:px-5">
      {permisos.editar || permisos.verCosto ? (
        <Link href={`/carta/${p.id}`} className="block rounded-[14px] hover:text-luvio">
          {contenido}
        </Link>
      ) : (
        <div>{contenido}</div>
      )}
      {permisos.agotar && <InterruptorAgotado productoId={p.id} agotado={p.agotado} nombre={p.nombre} />}
    </div>
  );
}
