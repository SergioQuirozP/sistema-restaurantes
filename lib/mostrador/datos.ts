import "server-only";
import { consultar } from "@/lib/auth/contexto";
import { puede } from "@/lib/auth/permisos";
import type { DatosPos, LineaPedido, PedidoAbierto, ProductoPos } from "./tipos";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Todo lo que necesita la pantalla de pedidos, en una sola ida a la base. */
export async function datosPos(pedidoId: string | null): Promise<DatosPos> {
  return consultar(async (c, ctx) => {
    const rid = ctx.restaurante.id;
    const rol = ctx.operador.rol;
    const [canales, categorias, productos, precios, grupos, extras, mesas, medios, motivos, abiertos, [caja]] = await Promise.all([
      c.q<{ id: string; codigo: string; nombre: string }>("select id, codigo, nombre from canales where restaurante_id = $1 and activo order by orden, nombre", [rid]),
      c.q<{ id: string; nombre: string }>("select id, nombre from categorias_carta where restaurante_id = $1 and activo order by orden, nombre", [rid]),
      c.q<{ id: string; nombre: string; categoria_id: string; tipo: string; agotado: boolean; canales_visibles: string[] | null }>(
        "select p.id, p.nombre, p.categoria_id, p.tipo, p.agotado, p.canales_visibles from productos p join categorias_carta c on c.id = p.categoria_id where p.restaurante_id = $1 and p.activo order by c.orden, c.nombre, p.orden, p.nombre",
        [rid],
      ),
      c.q<{ producto_id: string; codigo: string; precio: string | null }>(
        `select p.id as producto_id, ch.codigo, public.precio_vigente(p.id, ch.id, coalesce(public.dia_operacion_actual($1::uuid), current_date)) as precio
           from productos p cross join canales ch
          where p.restaurante_id = $1 and p.activo and ch.restaurante_id = $1 and ch.activo`,
        [rid],
      ),
      c.q<{ producto_id: string; id: string; nombre: string; minimo: number; maximo: number }>(
        `select pm.producto_id, g.id, g.nombre, g.minimo, g.maximo
           from producto_modificadores pm join grupos_modificadores g on g.id = pm.grupo_id
          where pm.restaurante_id = $1 and pm.activo and g.activo order by g.nombre`,
        [rid],
      ),
      c.q<{ id: string; grupo_id: string; nombre: string; precio_extra: string }>(
        "select id, grupo_id, nombre, precio_extra from modificadores where restaurante_id = $1 and activo order by orden, nombre",
        [rid],
      ),
      c.q<{ id: string; numero: string; zona: string; capacidad: number; pedido_id: string | null; pedido_numero: number | null; total: string | null; abierto_en: string | null; cuenta_pedida: boolean | null }>(
        `select m.id, m.numero, z.nombre as zona, m.capacidad, p.id as pedido_id, p.numero as pedido_numero, p.total, p.creado_en as abierto_en, (p.cuenta_pedida_en is not null) as cuenta_pedida
           from mesas m join zonas z on z.id = m.zona_id
           left join pedidos p on p.mesa_id = m.id and p.estado = 'abierto'
          where m.restaurante_id = $1 and m.activo order by z.orden, z.nombre, length(m.numero), m.numero`,
        [rid],
      ),
      c.q<{ codigo: string; nombre: string; requiere_codigo_operacion: boolean; datos_cobro: string | null }>(
        "select codigo, nombre, requiere_codigo_operacion, datos_cobro from medios_pago where restaurante_id = $1 and activo and codigo <> 'liquidacion_app' order by orden, nombre",
        [rid],
      ),
      c.q<{ texto: string }>("select texto from motivos where restaurante_id = $1 and activo and tipo = 'anulacion' order by orden, texto", [rid]),
      c.q<{ id: string; numero: number; canal_id: string; canal_codigo: string; canal: string; mesa_id: string | null; mesa: string | null; total: string; creado_en: string; creado_por: string; para_nombre: string | null; cuenta_pedida: boolean }>(
        `select p.id, p.numero, p.canal_id, p.canal_codigo, ch.nombre as canal, p.mesa_id, m.numero as mesa, p.total, p.creado_en, p.creado_por_nombre as creado_por,
                p.para_nombre, (p.cuenta_pedida_en is not null) as cuenta_pedida
           from pedidos p join canales ch on ch.id = p.canal_id left join mesas m on m.id = p.mesa_id
          where p.restaurante_id = $1 and p.estado = 'abierto' order by p.creado_en`,
        [rid],
      ),
      c.q<{ id: string }>("select id from turnos_caja where restaurante_id = $1 and estado = 'abierto'", [rid]),
    ]);

    const preciosPor = new Map<string, Record<string, number | null>>();
    for (const p of precios) {
      const m = preciosPor.get(p.producto_id) ?? {};
      m[p.codigo] = p.precio == null ? null : Number(p.precio);
      preciosPor.set(p.producto_id, m);
    }
    const extrasPor = new Map<string, { id: string; nombre: string; precio_extra: number }[]>();
    for (const e of extras) {
      const l = extrasPor.get(e.grupo_id) ?? [];
      l.push({ id: e.id, nombre: e.nombre, precio_extra: Number(e.precio_extra) });
      extrasPor.set(e.grupo_id, l);
    }
    const gruposPor = new Map<string, ProductoPos["grupos"]>();
    for (const g of grupos) {
      const l = gruposPor.get(g.producto_id) ?? [];
      l.push({ id: g.id, nombre: g.nombre, minimo: g.minimo, maximo: g.maximo, extras: extrasPor.get(g.id) ?? [] });
      gruposPor.set(g.producto_id, l);
    }
    const codigos = canales.map((x) => x.codigo);
    const prods: ProductoPos[] = productos.map((p) => {
      const base = preciosPor.get(p.id) ?? {};
      const visibles = p.canales_visibles;
      const pr: Record<string, number | null> = {};
      for (const cod of codigos) pr[cod] = visibles && !visibles.includes(cod) ? null : (base[cod] ?? null);
      return { id: p.id, nombre: p.nombre, categoria_id: p.categoria_id, tipo: p.tipo, agotado: p.agotado, precios: pr, grupos: gruposPor.get(p.id) ?? [] };
    });

    let pedido: PedidoAbierto | null = null;
    const elegido = pedidoId && UUID.test(pedidoId) ? abiertos.find((a) => a.id === pedidoId) : undefined;
    if (elegido) {
      const lineas = await c.q<{
        id: string;
        nombre: string;
        cantidad: number;
        precio_unitario: string;
        subtotal: string;
        modificadores: { nombre: string; precio_extra: string }[];
        nota: string | null;
        estado: "activo" | "anulado";
        comanda_id: string | null;
        estado_cocina: "pendiente" | "preparacion" | "listo" | null;
      }>(
        `select i.id, i.nombre, i.cantidad, i.precio_unitario, i.subtotal, i.modificadores, i.nota, i.estado, i.comanda_id, k.estado as estado_cocina
           from pedido_items i left join comandas k on k.id = i.comanda_id
          where i.pedido_id = $1 order by i.creado_en`,
        [elegido.id],
      );
      pedido = {
        ...elegido,
        total: Number(elegido.total),
        lineas: lineas.map(
          (l): LineaPedido => ({
            id: l.id,
            nombre: l.nombre,
            cantidad: l.cantidad,
            precio_unitario: Number(l.precio_unitario),
            subtotal: Number(l.subtotal),
            modificadores: (l.modificadores ?? []).map((m) => ({ nombre: m.nombre, precio_extra: Number(m.precio_extra) })),
            nota: l.nota,
            estado: l.estado,
            enviado: l.comanda_id != null,
            estado_cocina: l.estado_cocina,
          }),
        ),
      };
    }

    return {
      canales,
      categorias,
      productos: prods,
      mesas: mesas.map((m) => ({
        id: m.id,
        numero: m.numero,
        zona: m.zona,
        capacidad: m.capacidad,
        pedido: m.pedido_id ? { id: m.pedido_id, numero: m.pedido_numero!, total: Number(m.total), abierto_en: m.abierto_en!, cuenta_pedida: Boolean(m.cuenta_pedida) } : null,
      })),
      medios: medios.map((m) => ({ codigo: m.codigo, nombre: m.nombre, requiere_codigo: m.requiere_codigo_operacion, datos_cobro: m.datos_cobro })),
      motivos: motivos.map((m) => m.texto),
      abiertos: abiertos.map((a) => ({ ...a, total: Number(a.total) })),
      pedido,
      cajaAbierta: Boolean(caja),
      puedeCobrar: puede(rol, "caja"),
      puedeAnularCobrado: rol === "admin",
    };
  });
}
