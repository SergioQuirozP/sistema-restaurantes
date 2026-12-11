# Auditoría de avance

## Auditoría del 25 % de la Fase 1 (10 dic 2026)

Alcance revisado: Bloque A (ingreso, PIN, roles, configuración, bitácora) y Bloque B (insumos, proveedores, sub-recetas, carta, costeo, importación y exportación Excel). Se miró con dos ojos a la vez: el del ingeniero que tiene que mantenerlo y el del administrador que lo usa en hora punta.

### Cómo se verificó

- 44 pruebas unitarias y de base de datos (Vitest) y 16 de punta a punta (Playwright), todas en verde.
- Las pruebas de costeo comparan el cálculo en SQL (`v_costeo`) con el de TypeScript en todos los productos y canales.
- Importación: un archivo correcto, uno con 13 errores a propósito, reimportar sin duplicar, y exportar y volver a importar sin un solo cambio ni registro nuevo en la bitácora.
- Capturas de admin, cajero y mozo en 1440, 1024 y 390 px en `docs/capturas`.
- Casos extremos (`scripts/peor-caso.ts`): 300 productos, nombres de 120 caracteres y sin espacios, precios de S/ 0.10 y S/ 9,999.90, cantidades de 3 decimales, una categoría vacía y productos sin precio en algunos canales.
- Detector de diseño de Impeccable sobre `app/` y `components/`: sin hallazgos.

### Qué funciona

**Mirada del administrador**
- Costeo responde la pregunta del dueño en una pantalla: cuánto gano por plato en cada canal, ya sin IGV, IPM ni comisión, con semáforo contra el límite de food cost.
- Cambiar el precio de un insumo recalcula todas las recetas y sub-recetas que lo usan. La ficha del insumo dice en qué platos impacta.
- Ningún precio ni receta cambia sin motivo, y todo queda en la bitácora con el antes y el después.
- La carta completa se puede cargar con un Excel. Si hay errores, se ven todos juntos, con hoja y fila, y no se guarda nada.
- El cajero y el mozo ven la carta y marcan agotados, pero no ven costos ni configuración. Tampoco entran escribiendo la dirección.

**Mirada del ingeniero**
- Las políticas RLS son la barrera real. Cada consulta corre como el usuario, igual que en Supabase, y las pruebas lo verifican por rol.
- El cálculo de costo vive en la base. La interfaz solo lo muestra, así que no hay dos verdades.
- Las importaciones son una sola transacción, y la vista previa se deshace sola.

### Riesgos

1. **Supabase real sin probar.** Todo corrió en PGlite, que es Postgres embebido con las mismas migraciones, roles y RLS. Falta correrlo contra el proyecto real. En Vercel hay que usar el pooler de Supabase en modo transacción (puerto 6543) sin sentencias preparadas. Lo reviso en el Bloque 5.
2. **Impresión de comandas desde el navegador.** Un navegador no puede abrir una conexión directa a la IP de la ticketera (puerto 9100). Para el prompt de comandas hay que elegir una de tres salidas: una ticketera con ePOS por HTTP, un pequeño agente local en la PC de caja, o QZ Tray. Conviene decidirlo antes de escribir ese prompt.
3. **Datos mal cargados.** Con un insumo a S/ 9,999.90 por 125 g, el food cost sale en millones de por ciento. La pantalla ya no se rompe (muestra "más de 999 %"), pero el sistema no avisa al guardar. Propongo una alerta al guardar un insumo cuyo costo por unidad salte más de 10 veces.
4. **Tasas de impuesto 2026 y 2027.** Están cargadas como dice el documento (IGV 8 % + IPM 2.5 % y luego 12 % + 3 %), pero dependen del régimen del restaurante. Están marcadas para confirmar con el contador.
5. **Rendimiento con cartas grandes.** Con 300 productos y 6 canales, Costeo arma 1,800 filas y carga sin romperse, pero no medí tiempos en una PC lenta ni en un celular de gama baja. Si un cliente tiene varias sedes, conviene paginar o filtrar por categoría por defecto.
6. **PIN en equipos compartidos.** Hay bloqueo por intentos, pero el PIN es de 4 dígitos. En caja, cualquier anulación o descuento debería pedir el PIN del admin, como ya hace la autorización del Bloque A.

### Qué del documento técnico conviene aclarar antes de ventas, mostrador, caja y comandas

- **Foto del costo al vender.** Para que los márgenes históricos no cambien cuando sube un insumo, cada línea de venta debe guardar el precio y el costo del momento. El precio por fecha ya existe (`precio_vigente`); falta definir el costo congelado.
- **Extras y modificadores.** Hoy tienen precio, pero el documento no dice si descuentan insumos (por ejemplo, "extra queso" usa 20 g de queso). Hay que definirlo antes de inventario.
- **Comisión del medio de pago.** El costeo rápido de la carta no incluye la comisión de tarjeta, porque depende de cómo pague el cliente. En caja sí se conoce. Conviene decidir si el reporte de resultados la descuenta por venta.
- **Empaque para llevar.** Es un cargo por pedido, no por plato. Se conecta en ventas y debe decir si se cobra siempre o solo en ciertos canales.
- **Turnos de caja.** Faltan reglas para dos cajas abiertas a la vez, cambio de cajero en medio del turno y qué pasa con una mesa abierta al cerrar caja.
- **Sin internet.** El documento no dice qué hace el mostrador si se cae el internet. Para un restaurante en Chiclayo es un caso real. Al menos debería poder tomar pedidos y sincronizar después, o decir claramente que no puede.
- **Delivery propio vs. apps.** Para PedidosYa y Rappi la comisión es fija. El delivery propio tiene un costo de movilidad que hoy es un cargo adicional. Hay que confirmar si ese costo entra al margen del plato.

### Cambios hechos durante la auditoría

- Los números ya no se parten en dos líneas en tablas ni tarjetas.
- Los porcentajes absurdos se acotan a ±999 %.
- Los títulos muy largos o sin espacios se ajustan al ancho del celular.
- Los costos por gramo menores a S/ 0.000001 se muestran como tales y no como S/ 0.
- El editor de receta en el celular ocupa 2 filas por ingrediente en vez de 5.
- El texto de Carta para cajero y mozo ya no menciona recetas que no pueden ver.

## Rendimiento – antes (Correcciones 01, 10 dic 2026)

Medido con `scripts/medir.ts` (clic en el menú lateral, cronómetro dentro del navegador, mediana de 3 rondas, 1440 px) y `scripts/medir-fluidez.ts` (CPU 4 veces más lenta, base de peor caso con 300 productos y 300 insumos). "Idas a la base" cuenta inicio y cierre de cada transacción más cada consulta (contadas con `SR_MEDIR_SQL`).

### Cambiar de sección (clic → contenido completo)

| Sección | Vercel publicado | Producción local (`next start`) | Desarrollo (`next dev`) | Consultas | Idas a la base (en cascada) |
|---|---|---|---|---|---|
| Inicio | 3,039 ms | 171 ms | 213 ms | 7 | 13 |
| Costeo | 3,402 ms | 278 ms | 775 ms | 7 | 13 |
| Carta | 3,707 ms | 203 ms | 333 ms | 10 | 16 |
| Insumos | 2,712 ms | 39 ms | 116 ms | 8 | 14 |
| Sub-recetas | 3,400 ms | 32 ms | 84 ms | 16 | 22 |
| Configuración | 2,360 ms | 18 ms | 58 ms | 7 | 13 |

Carga directa (escribir la dirección o recargar) en Vercel: 2.5 a 4.6 s. Ninguna sección tenía `loading.tsx`, así que durante esos 3 s la pantalla anterior se quedaba quieta, sin ninguna señal de que el clic funcionó.

**Causa principal: región.** Las funciones de Vercel corren en Washington (`iad1`, encabezado `x-vercel-id: gru1::iad1::…`) y la base de Supabase está en São Paulo. Cada ida y vuelta Washington ↔ São Paulo cuesta ~130 ms, y cada página hace 13 a 22 idas una detrás de otra: 3 transacciones seguidas (restaurantes del dispositivo, operador y la página), cada una con inicio, `set_config`, `set role`, consultas y cierre. 13 × 130 ms ≈ 1.7 s solo de viaje, más el arranque en frío de la función. En local la base está en la misma PC y por eso la lentitud casi no se nota: **la lentitud de navegación no es del modo desarrollo, es de la versión publicada.** Desde esta PC (Perú) a São Paulo la ida y vuelta mide ~94 ms.

Base en la nube: `v_costeo` tarda ~19 ms en caliente (143 ms la primera vez de cada conexión) con 26 productos; el resumen del Inicio ~19 ms. El cálculo se hace en la base, no en el navegador. decimal.js solo corre en el navegador en el formulario de insumo (cálculo en vivo) — bien. Sub-recetas sí recalcula en el servidor toda la carta con 9 consultas para mostrar el costo de cada sub-receta.

### Scroll e interacción (300 productos, CPU 4x)

| Pantalla | Fotogramas por segundo | Peor cuadro | Tareas largas al hacer scroll | INP | Elementos con vidrio (backdrop-filter) | Elementos en la página |
|---|---|---|---|---|---|---|
| Costeo | 27 | 183 ms | 18 (la peor de 131 ms) | 632 ms | 1,809 | 60,957 |
| Insumos | 27 | 67 ms | 0 | 80 ms | 314 | 3,187 |
| Carta | 23 | 67 ms | 0 | 88 ms | 304 | 7,761 |

Qué repinta en cada scroll:
- `backdrop-filter: blur(20px) saturate(1.4)` en **cada** tarjeta y fila (`.vidrio`): 300 a 1,800 capas que el navegador vuelve a desenfocar mientras se mueven.
- Sombra grande y difuminada (`0 12px 32px -16px`) en cada una de esas piezas.
- Fondo `body::before` fijo con tres degradados grandes, sin capa propia: se repinta detrás de todo lo que pasa encima.
- Costeo dibuja dos veces la misma lista (la versión celular oculta con `md:hidden` sigue en la página) y las 1,800 filas a la vez: 61 mil elementos.
- Buscadores y filtros de Costeo, Insumos y Bitácora recargan la página entera con un formulario; no hay búsqueda en vivo que pueda trabarse, pero cada filtro es una navegación completa.


## Rendimiento – después del Bloque 3 (medido en esta PC, 10 dic 2026)

Mismas herramientas y misma base de peor caso. Las cifras de Vercel publicado van en la sección final, después de publicar.

### Cambiar de sección (producción local)

| Sección | Antes: consultas / idas | Después: consultas / idas | Esqueleto en pantalla |
|---|---|---|---|
| Inicio | 7 / 13 | 3 / 5 | 16 ms |
| Costeo | 7 / 13 | 1 / 1 (caché) | 12 ms |
| Carta | 10 / 16 | 5 / 7 | 14 ms |
| Insumos | 8 / 14 | 4 / 6 | 12 ms |
| Sub-recetas | 16 / 22 | 3 / 5 | 11 ms |
| Configuración | 7 / 13 | 3 / 5 | 17 ms |

Qué cambió: la sesión se lee con **una** consulta (antes 3 transacciones), `set_config` va en la misma ida que la primera consulta, cada página pide todo en paralelo, la función `costeo()` corre ~10 veces más rápido en la base (de ~630 ms a ~60 ms en el servidor de la nube, resultados idénticos al céntimo) y su resultado se guarda en caché hasta que alguien cambia un precio o una receta. Con `loading.tsx` en cada sección el esqueleto aparece en 11–17 ms después del clic.

### Scroll e interacción (300 productos, CPU 4x)

| Pantalla | FPS antes → después | Tareas largas al hacer scroll | INP antes → después | Vidrio (backdrop-filter) | Elementos en la página |
|---|---|---|---|---|---|
| Costeo | 27 → 43–50 | 18 → 0–2 | 632 → 32–56 ms | 1,809 → 2 | 60,957 → ~400 |
| Insumos | 27 → 53–58 | 0 → 0 | 80 → 24 ms | 314 → 2 | 3,187 → ~400 |
| Carta | 23 → 49–56 | 0 → 0 | 88 → 16 ms | 304 → 2 | 7,761 → ~600 |

Qué cambió:
- Sin desenfoque en tarjetas, listas y filas: blanco al 80 % con sombra corta (se ve casi igual sobre el fondo claro). El desenfoque queda solo en el menú lateral fijo y en las hojas que se abren.
- Fondo fijo en su propia capa (`translateZ(0)`), sin `background-attachment: fixed`.
- Filas de listas largas sin sombra en reposo (solo al pasar el cursor) y con `content-visibility: auto`.
- Con más de 100 elementos (Costeo, Insumos, Carta) la lista se virtualiza: solo existen las filas visibles. Bitácora pagina de 40 en 40, así que no lo necesita.
- Costeo dibuja una sola lista que se ve como tarjetas en el celular y como tabla en pantallas medianas (antes, dos listas completas).
- Buscar, filtrar y ordenar pasan en la pantalla, sin volver al servidor: la letra aparece al instante y la lista se filtra tras 150 ms sin teclear, como transición de baja prioridad. La dirección se actualiza para poder compartir el enlace.
- Hojas y paneles animan solo `transform` y `opacity`, en 160–180 ms; con "reducir movimiento" no se mueven.

**Lo que falta:** la meta de 60 FPS no se alcanza siempre en esta medición. El hilo principal queda libre (0 tareas largas en Insumos y Carta, el JavaScript del scroll suma menos de medio segundo en 6 s), y el resto del tiempo es dibujo de píxeles del navegador sin ventana. El resultado varía 5–8 FPS entre corridas en esta PC, y con la CPU sin frenar sale igual, así que el límite está en el dibujo y no en la app. Queda anotado en PENDIENTES para medirlo en un celular real.

## Rendimiento – resultado final en Vercel publicado (10 dic 2026)

Medido igual que al inicio (`scripts/medir.ts`, mediana de 3 rondas, desde esta PC en Perú) sobre https://sistema-restaurantes-silk.vercel.app, ahora con las funciones en São Paulo (`gru1`), junto a la base.

| Sección | Antes: la pantalla responde al clic | Después: responde (esqueleto) | Antes: contenido completo | Después: contenido completo | Carga directa antes → después |
|---|---|---|---|---|---|
| Inicio | 3,039 ms | 7 ms | 3,039 ms | 317 ms | 3,225 → 457 ms |
| Costeo | 3,402 ms | 14 ms | 3,402 ms | 314 ms | 3,607 → 342 ms |
| Carta | 3,707 ms | 7 ms | 3,707 ms | 322 ms | 4,589 → 338 ms |
| Insumos | 2,712 ms | 13 ms | 2,712 ms | 329 ms | 3,277 → 292 ms |
| Sub-recetas | 3,400 ms | 13 ms | 3,400 ms | 314 ms | 3,657 → 322 ms |
| Configuración | 2,360 ms | 17 ms | 2,360 ms | 323 ms | 2,458 → 319 ms |

**Causa principal de la lentitud:** la función de Vercel corría en Washington y la base en São Paulo, con 13 a 22 idas a la base una detrás de otra (~130 ms cada una). Se arregló con la región `gru1` en `vercel.json`, una sola ida para la sesión, consultas en paralelo, `costeo()` 10 veces más rápido y caché. Resultado: de ~3 s a ~0.3 s por sección, unas 10 veces más rápido, y la pantalla reacciona al clic en menos de 20 ms.

## Números claros e Inicio (Bloques 4 y 5)

- Un solo módulo de formato (`lib/formato.ts`) para pantallas y Excel. Los cálculos guardan 6 decimales; solo cambia cómo se muestran. Hay una prueba que compara cada costo mostrado con el guardado y otra que confirma que `costeo()` da lo mismo que `v_costeo` en todos los platos y canales.
- El Inicio sale de una sola función en la base, `resumen_inicio(restaurante, desde, hasta)`, que corre con los permisos de quien la llama (quien no ve el costeo recibe la lista vacía). Hoy entrega el modo "Antes de vender"; el prompt 2 le agrega las ventas del periodo y del periodo anterior.
- Datos extremos (300 platos, nombres largos, food cost de millones por recetas mal cargadas): el Inicio se desbordaba a lo ancho en el celular por un porcentaje enorme; ahora muestra "más de 999 %" y nada se sale de la pantalla en Inicio, Insumos, Sub-recetas, Costeo ni Carta.
