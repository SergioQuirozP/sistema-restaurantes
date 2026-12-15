# Resumen

Sistema para restaurantes de Luvio Studio. Prompt 1: base, usuarios y configuración (Bloque A), carta y costeo (Bloque B).

## Cómo correrlo en esta PC

Todo vive en `D:\LUVIO\sistema-restaurantes`. Node y git portátiles están en `.tools` (no se instaló nada en C:).

```powershell
. D:\LUVIO\sistema-restaurantes\.tools\env.ps1
npm run db:reset    # base local desde cero + datos de ejemplo
npm run dev         # http://localhost:3000
npm test            # pruebas unitarias y de base de datos
```

Las claves de los usuarios de ejemplo quedan en `CREDENCIALES-TEMPORALES.txt` (no se sube al repositorio).

## Arquitectura

- Next.js (App Router) + TypeScript estricto + Tailwind.
- La base se accede solo desde el servidor. En local usa PGlite (Postgres embebido en `.data/pglite`); en la nube usa Supabase por `DATABASE_URL`.
- Cada consulta corre con el rol `authenticated` y el usuario en `request.jwt.claims`, igual que la API de Supabase: las políticas RLS son la barrera real.
- Todos los números se muestran con lib/formato.ts (pantallas y Excel): soles con 2 decimales, porcentajes con 1, cantidades en la unidad más legible.
- Las funciones corren en São Paulo (gru1, en ercel.json), junto a la base. Cada página lee la sesión con una consulta y pide sus datos en paralelo; el costeo se guarda en caché hasta que cambia un precio o una receta.
- Los cálculos de costeo existen en SQL (_costeo y la función rápida costeo()) y en TypeScript (`lib/calculos/costeo.ts`); las pruebas verifican que den lo mismo en todos los productos y canales.

## Pantallas

- **Ingreso y PIN:** correo y contraseña una vez por equipo; luego cada persona entra con su PIN en "¿Quién eres?".
- **Inicio:** la plata primero. Antes de vender muestra cuánto te queda por cada plato en el canal que más te deja (precio sin impuestos − insumos − comisión), con el detalle por canal al tocarlo, y alertas cortas. Cuando existan ventas mostrará ingresos, inversión en insumos, lo que te quedó y platos vendidos por día, semana o mes. Sale de la función `resumen_inicio` en la base. Cajero y mozo ven un saludo y un acceso a su pantalla.
- **Costeo** (admin y soporte): ganancia y food cost por plato y canal, con semáforo, filtros y desglose de costo.
- **Carta:** categorías, productos, receta con costo en vivo, combos, extras y precios por canal. Cajero y mozo solo ven precios y marcan agotados.
- **Insumos, Sub-recetas y Proveedores:** lo que se compra, cuánto rinde y cuánto cuesta, con historial. Los costos se leen por kg, litro o unidad (ej.: "S/ 2.80 por kg") y al pasar el cursor o mantener presionado se ve el valor exacto con 6 decimales.
- **Importar Excel:** plantilla, revisión fila por fila, vista previa con costo y exportación en el mismo formato.
- **Configuración y Bitácora:** datos del restaurante, canales, impuestos, umbrales, usuarios; y quién cambió qué.

## Comandos útiles

```powershell
npm run fixtures                     # regenera fixtures/carta-correcta.xlsx y carta-con-errores.xlsx
npx playwright test                  # pruebas de punta a punta (con npm run dev corriendo)
npx tsx scripts/peor-caso.ts         # base aparte con datos extremos en .cache/pglite-peor
npx tsx scripts/recorrer.ts --rol admin --rutas /costeo   # capturas en 1440, 1024 y 390
```

## Estado

- Bloque 1: hecho (estructura, migraciones, datos de ejemplo, pruebas de base).
- Bloque 2: hecho (ingreso, PIN, roles, configuración, autorización del admin, bitácora).
- Bloque 3: hecho (insumos, proveedores, sub-recetas, carta, costeo, importación y exportación Excel).
- Bloque 4: hecho (44 pruebas unitarias y 16 de punta a punta en verde, capturas en `docs/capturas`, auditoría en AUDITORIA.md).
- Correcciones 01: hecho. Navegación ~10 veces más rápida en Vercel (de ~3 s a ~0.3 s por sección), listas largas virtualizadas, números claros e Inicio con la plata primero. 56 pruebas unitarias y 18 de punta a punta en verde. Detalle y cifras en AUDITORIA.md.
- Bloque 5: Supabase listo (proyecto "luvio-restaurantes" en luviostudio-org, São Paulo, con migraciones y datos de ejemplo). Código en GitHub (repositorio privado SergioQuirozP/sistema-restaurantes). Versión de prueba en Vercel: https://sistema-restaurantes-silk.vercel.app (equipo LUVIO, plan Hobby).

## Publicar una nueva versión en Vercel

- Las claves viven solo en Vercel (Production y Preview). `DATABASE_URL` usa el pooler en modo transacción (puerto 6543).
- El plan Hobby bloquea despliegues cuyo autor de commit no es el dueño de la cuenta de Vercel. Por eso se publica desde una copia limpia sin `.git`: `git archive` a `D:\LUVIO\.deploy-sistema-restaurantes`, copiar `.vercel` y correr `npx vercel deploy --prod --scope luvio3` ahí.

## Local o nube

- Con `.env.local` presente, `npm run dev` usa Supabase. Sus usuarios de ejemplo están en `CREDENCIALES-TEMPORALES-NUBE.txt` (no se sube).
- Para trabajar y correr las pruebas con la base local, renombra `.env.local` a `.env.local.off` y reinicia `npm run dev`. Las pruebas usan `CREDENCIALES-TEMPORALES.txt`.
## Sistema unificado (prompt 1 rediseñado + prompt 2)

**Menú de 5 apartados:** Inicio, Mostrador, Carta y Costos, Despensa y Configuración. Cada rol entra directo a lo suyo: el admin al Inicio, el cajero a Tomar pedido (y Caja), el mozo a Mesas y cocina a sus comandas.

- **Carta y Costos:** una fila por plato (costo, precio de salón, ganancia neta y semáforo), con buscador, categorías y "Solo alertas". La ficha de cada plato muestra por canal: ingredientes, sub-recetas, empaques (editables por canal), IGV y comisiones, el resumen en cascada hasta la ganancia neta real y un simulador de precio. El semáforo mide el margen neto real (Configuración → Local e impuestos → Alertas y semáforo).
- **Despensa:** Insumos, Sub-recetas y Proveedores en pestañas; aviso cuando un insumo sube y qué platos afecta.
- **Mostrador:**
  - Tomar pedido por canal con su precio, mesas con estado y tiempo, extras obligatorios y opcionales, notas de cocina, agotados bloqueados.
  - Cobro en efectivo con vuelto, Yape, Plin, tarjeta o mixto. Anular pide motivo; después de cobrar, solo un admin o con su PIN. Todo queda en la bitácora.
  - Cocina en vivo (se actualiza cada 5 s) por estación, con alerta ámbar y roja según los minutos configurados.
  - Caja con apertura, caja chica y cierre por medio de pago (esperado, contado y diferencia), respetando la hora en que termina el día.
  - Ticket, comanda y cierre en formato de 80 mm.
- **Costo congelado:** al cobrar, cada plato guarda impuestos, insumos, empaques, comisión y ganancia de ese momento; si mañana sube un insumo, las ventas pasadas no cambian.
- **Inicio:** saludo, ingresos, ganancia neta real, pedidos y platos, estado de caja (Hoy / Semana / Mes), platos activos, food cost promedio, alertas que llevan a la ficha y top de platos.
- **Configuración:** Local e impuestos, Canales y pagos, Mesas y estaciones, Gastos fijos, Equipo y PIN, Bitácora (solo lectura, con el nombre exacto del plato, receta o insumo).

Pruebas: 66 unitarias y 21 de punta a punta, más el recorrido completo (abrir caja → salón y Rappi → cocina → cobrar → cerrar → Inicio y Bitácora).
## Diseño estilo panel y Calendario (11 de diciembre de 2026)

- **Diseño:** fondo gris claro, tarjetas blancas, azul intenso (#1814F3), menú lateral blanco con barra azul en la sección activa, barra superior con el local, la fecha y quién está usando el sistema, pestañas subrayadas. Letras un punto más grandes en todo el sistema (los tickets de 80 mm no cambian).
- **Inicio:** sin el "Food cost promedio".
- **Calendario** (menú de 6 apartados; lo usan admin y cajero): vista de mes y de semana, colores por tipo (reunión, compra, junta con proveedor, entrega de insumos, otro), tarjeta de hoy con el próximo evento, resumen de la semana y próximos. Agendar, editar y cancelar (no se borra: queda en la bitácora). Los eventos de ejemplo se van con "Borrar datos de ejemplo".
## Listo para demos (11 de diciembre de 2026)

- **Simular día en operación** (barra amarilla de datos de ejemplo): caja abierta con S/ 150, 28 ventas cobradas en los 6 canales y con Efectivo, Yape, Plin, Tarjeta y liquidación de apps, 3 mesas ocupadas y 2 comandas en cocina (una pendiente y otra en preparación, en estaciones distintas). "Quitar simulación" lo borra todo y deja la carta. Función `simular_dia`; todo queda marcado como ejemplo.
- **Delivery propio de ejemplo**: S/ 4.00 de costo de envío asumido por pedido, así el Salón es el canal que más deja.
- **Mostrador a lo ancho** (hasta 1920 px), color por categoría en los platos y aviso "La caja está cerrada · Abrir caja ahora".
- **Carta y Costos**: etiqueta "N canales en alerta" cuando el Salón está bien pero otro canal está en ámbar o rojo.
- **Comprobante en el cobro**: nota de venta (por defecto), boleta (DNI opcional) o factura (RUC de 11 dígitos y razón social). Se guarda en el pedido y sale en el ticket de 80 mm. No emite el comprobante electrónico de SUNAT: el ticket lo dice.
- **Despensa**: columna "Stock actual" con aviso bajo el mínimo y "Registrar compra" (suma al stock; si el precio cambió, actualiza el costo con la misma regla de IGV y avisa qué platos se afectan). Tabla `compras`, función `registrar_compra`.
- **WhatsApp**: "Pedir por WhatsApp" en Proveedores (con lo que está bajo el mínimo ya escrito) y "Enviar por WhatsApp / Copiar texto" con el resumen de caja (ventas por medio, diferencia, ganancia estimada solo para el admin, anulaciones).
- Pruebas: 79 unitarias y 25 de punta a punta. En producción, "Simular día" respondió en 0.9 s al primer clic.
## Mostrador: cuenta pedida, cobrar después con nombre, datos de pago y repaso (15 de diciembre de 2026)

- **Mesa "pidió la cuenta"** (`pedir_cuenta`): la mesa se pinta ámbar en el mapa (con leyenda de colores) y la Caja muestra la lista de mesas que la pidieron.
- **Cobrar después**: en mostrador y delivery el pedido puede ir "a nombre de" un cliente (`nombrar_pedido`, columna `para_nombre`); el nombre sale en los pedidos abiertos, el ticket y la comanda.
- **Datos para que te paguen**: cada medio de pago tiene `datos_cobro` (ej.: "Yape al 987 654 321"), editable en Configuración, y se muestra al cajero al elegir ese medio.
- **Repaso del pedido**: antes de enviar a cocina o cobrar, una hoja lista todo el pedido para leérselo al cliente ("Está bien" / "Corregir").
- Migración `20261215000100_mostrador_cuenta`. Prueba: `tests/unit/mostrador-cuenta.test.ts`.

## Tareas del equipo y fichas de receta (13 de diciembre de 2026)

- **Mostrador → Tareas** (`/mostrador/tareas`): listas de apertura y cierre por área (cocina, barra, salón, baños, caja, almacén), cada tarea con su estándar "Cómo se hace". Cualquiera del equipo marca (`marcar_tarea`); el admin aprueba o manda a rehacer con nota (`revisar_tarea`, queda en la bitácora). El admin edita la lista en la misma pantalla. Lista inicial: `private.sembrar_tareas_base`.
- Inicio muestra "Apertura de hoy: X de Y tareas listas" y Caja avisa si faltan tareas antes de abrir (`avance_tareas`). "Simular día" deja la apertura casi lista con baños para rehacer.
- **Ficha para cocina** (`/receta/plato/{id}` y `/receta/subreceta/{id}`): hoja A4 con ingredientes y cantidades, sin costos; el admin escribe los pasos (columna `preparacion`) y se imprime.
- Migración `20261213000800_tareas_equipo`. Prueba: `tests/unit/tareas.test.ts`.

## Stock automático, pagos a proveedores y análisis más claro (13 de diciembre de 2026)

- **Stock por venta:** al cobrar un pedido, el trigger `pedidos_mover_stock` descuenta los insumos de la receta (directos, sub-recetas a cualquier nivel, combos y empaque del canal), en la unidad de uso del insumo. Si se anula un pedido cobrado, el stock vuelve. `simular_dia` no gasta stock.
- **Compras al crédito:** `registrar_compra` acepta una fecha de pago; queda en Despensa → Proveedores → **Por pagar** y como recordatorio en el Calendario. `marcar_compra_pagada` (solo admin) la cierra y queda en la bitácora. Inicio avisa los pagos pendientes y vencidos. La simulación crea 2 pagos de ejemplo (uno vencido).
- **Caja:** tabla "Platos vendidos en el turno" (cantidad y total por plato) y cada pedido muestra sus platos.
- **Análisis:** estado de resultados en tabla (cada gasto fijo en su fila), mapa de calor naranja (flojo) / azul (normal) / verde (fuerte) con leyenda, y la clasificación de platos en 4 tarjetas con "Qué hacer" en vez del gráfico.
- Migración `20261213000700_stock_y_pagos`. Prueba: `tests/unit/stock-pagos.test.ts`.

## Análisis del negocio (13 de diciembre de 2026)

- Inicio tiene dos pestañas: **Resumen** y **Análisis del negocio** (`/inicio/analisis`, solo admin y soporte). Función `analisis_negocio`.
- **Resultados del mes:** ventas, menos IGV, insumos, empaques y comisiones = lo que dejan los platos; menos los gastos fijos de los días que van del mes = ganancia real.
- **Punto de equilibrio:** gastos fijos del mes ÷ margen de lo vendido. Muestra cuánto hay que vender al día, cuánto se vende en promedio y la proyección al cierre del mes.
- **¿Cuándo vendes más?:** mapa de calor con la venta promedio por día de la semana y hora (últimas 4 semanas), mejor hora, día más fuerte y día más flojo.
- **¿Qué platos te convienen más?:** ingeniería de menú (Kasavana y Smith): Estrellas, Caballitos de batalla, Joyas escondidas y Para revisar, con gráfico (escritorio) y listas.
- "Simular día en operación" ahora también carga 4 semanas de historial (unos 870 pedidos cobrados, sin caja ni pagos) con `private.sembrar_historial_ejemplo`. "Quitar simulación" lo borra.