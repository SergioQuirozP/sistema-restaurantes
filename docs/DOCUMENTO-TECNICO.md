# Sistema para Restaurantes · Luvio Studio
## Documento técnico v1 · para revisión

Fecha: 10 de diciembre de 2026 · Revisión: incluye ticketera en cocina y modo mostrador

Estado: borrador para revisión de Favio, antes de convertirlo en el prompt de Claude Code.

---

## 0. Cómo leer este documento

Cada módulo, tabla y función lleva una marca:

- **[F1]** Fase 1 · Piloto. Lo mínimo para que el restaurante piloto opere todos los días con el sistema y reciba su primer reporte mensual completo. Se construye ya.
- **[F2]** Fase 2 · Producto comercial. Integraciones externas y funciones que se activan después de validar el piloto. El modelo de datos de la Fase 1 ya las deja previstas para no rehacer nada.

Restaurante piloto: comida rápida, con costos de insumos ya controlados en Excel. Su Excel es el molde de datos de la Fase 1.

---

## 1. Objetivo y principios

**Objetivo.** Que el restaurante sea rentable y lo pueda demostrar con números: costo real de cada plato, margen por canal de venta, rentabilidad del mes y punto de equilibrio. Con esos datos, el asistente de IA recomienda acciones (precios, promociones, carta) y el equipo de marketing de Luvio las ejecuta y mide.

**Principios de diseño (obligatorios en todo el desarrollo):**

1. **Un solo núcleo para cualquier restaurante.** Insumo → sub-receta → producto. Con eso funcionan comida rápida, criollo, pastelería, cafetería y coctelería sin cambiar el código.
2. **La base de datos es la única fuente de verdad.** Drive, Telegram y PDF son copias de salida, nunca de entrada.
3. **Nada se borra.** Anulaciones, cambios de precio, descuentos y ajustes quedan en la bitácora con usuario, fecha y motivo.
4. **La IA lee y recomienda; nunca ejecuta.** No cambia precios, stock ni ventas. Todo número que muestra sale de una consulta exacta a la base de datos.
5. **La operación no se detiene.** Si se cae el internet, el salón y la caja siguen funcionando y sincronizan después.
6. **Hecho para operar rápido.** Botones grandes, pocos toques, legible a un metro de distancia. La estética de Luvio nunca puede restar velocidad en hora punta.
7. **Todo parámetro de negocio es configurable.** Tasas de impuesto, comisiones, umbrales y tiempos no van escritos en el código.

---

## 2. Alcance por fase

| Módulo | Fase 1 · Piloto | Fase 2 · Producto |
|---|---|---|
| Configuración y roles | Roles con PIN, un local, configuración completa | Multi-local, permisos finos por usuario |
| Carta y costeo | Insumos, sub-recetas, productos, modificadores, combos, precio por canal, importación desde plantilla Excel | Costo promedio ponderado, menú del día con rotación, simulador de precios |
| Salón | Mapa de mesas, cronómetro, comensales, mover y juntar mesas, precuenta | Reservas, carta QR para el cliente |
| Mostrador | Pedido y cobro en caja antes de cocina, número de pedido en la comanda y en el voucher, entrega por número | Pantalla de llamado "pedido listo", autoservicio |
| Para llevar y delivery propio | Cliente, dirección, cargos, estados, repartidor | Seguimiento del pedido por WhatsApp |
| PedidosYa y Rappi | Registro manual en su canal, con precio y comisión propios | Integración automática de pedidos |
| Cocina | Comanda impresa en ticketera térmica por estación (cocina, barra) mediante un agente de impresión local; pantalla de cocina (KDS) opcional | Impresión sin conexión directa desde el celular del mozo |
| Caja | Apertura, cobro, división de cuenta, pago mixto, propinas, descuentos y cortesías con PIN, caja chica, cierre ciego, arqueo | Varias cajas simultáneas |
| Comprobantes | Registro del comprobante emitido en el sistema actual del cliente | Facturación electrónica integrada (boleta, factura, nota de crédito) |
| Compras | Foto de factura o nota leída por IA, dictado, registro manual, historial de precios | Descarga automática del SIRE de SUNAT y cruce |
| Inventario | Descuento automático por venta, producción de sub-recetas, mermas, consumo del personal, conteo y varianza | Lista de compras sugerida, varios almacenes |
| Yape y tarjeta | Registro con código de operación, conciliación manual en el cierre | Conciliación automática por notificaciones de Yape, lote del POS |
| Gastos y resultados | Gastos fijos, estado de resultados mensual, punto de equilibrio | Cuentas por pagar a proveedores |
| Clientes | Ficha básica (delivery y comprobantes), consentimiento | CRM, segmentos y campañas por WhatsApp |
| Cuentas por cobrar | — | Clientes y empresas con crédito |
| Asistente IA | Chat de consulta y reporte mensual | Alertas proactivas diarias, comparación entre locales |
| Avisos y reportes | Resumen nocturno por Telegram, copia a Google Drive | Resumen por WhatsApp |
| Sin internet | Cola local de pedidos y cobros con sincronización | Resolución avanzada de conflictos, impresión local |

---

## 3. Usuarios y roles [F1]

Cada usuario entra con correo y contraseña una vez por dispositivo. Después, en el día a día, se identifica con un PIN de 4 dígitos. Cada acción queda registrada a nombre de quien la hizo.

| Acción | Admin (dueño) | Cajero | Mozo | Cocina | Soporte Luvio |
|---|---|---|---|---|---|
| Ver panel del dueño y reportes | Sí | No | No | No | Sí |
| Cambiar precios, carta, recetas | Sí | No | No | No | Sí (queda en bitácora) |
| Abrir y cerrar caja, cobrar | Sí | Sí | No | No | No |
| Tomar pedidos, abrir mesas | Sí | Sí | Sí | No | No |
| Ver pantalla de cocina y cambiar estados | Sí | No | No | Sí | No |
| Marcar producto agotado | Sí | Sí | No | Sí | No |
| Anular después de cocina | Sí | Con motivo | Con motivo | No | No |
| Anular después de cobrar | Sí | No | No | No | No |
| Descuentos y cortesías | Sí | Con PIN del admin | No | No | No |
| Registrar compras, mermas, producción | Sí | Sí | No | Sí | No |
| Conteo de inventario | Sí | Sí | No | Sí | No |
| Gastos fijos | Sí | No | No | No | Sí |
| Asistente IA | Sí (todo) | Solo stock y ventas del turno | No | Solo stock | Sí |
| Configuración, usuarios, umbrales | Sí | No | No | No | Sí |

"Con PIN del admin" significa que la acción se detiene hasta que el admin ingresa su PIN en el mismo dispositivo.

---

## 4. Arquitectura y stack

**Stack [F1]:**

- Frontend: Next.js (App Router) con TypeScript, instalable como PWA en celular, tablet y PC.
- Backend: Supabase (Postgres, Auth, RLS, Storage, Edge Functions, Realtime, pg_cron). Cuenta de Supabase de Luvio, región más cercana a Perú.
- Hosting: Vercel.
- IA: API de Claude (texto para el asistente y el reporte, visión para leer facturas y notas).
- Voz a texto para el dictado de compras: servicio de transcripción en español (definir en el Bloque E).
- Avisos: bot de Telegram.
- Respaldo para el cliente: Google Drive API.

**Integraciones [F2]:** proveedor de facturación electrónica (Nubefact o Tandia, por API), API del SIRE de SUNAT, app Android lectora de notificaciones de Yape, API de PedidosYa y Rappi (programa de socios), API oficial de WhatsApp de Meta.

**Multi-restaurante desde el día uno.** Todas las tablas de negocio llevan `restaurante_id`. Las políticas RLS dan acceso solo a los usuarios con membresía activa en ese restaurante. Así, el mismo sistema atiende a varios clientes sin mezclar datos.

**Dispositivos del piloto:**

| Puesto | Dispositivo | Pantalla principal |
|---|---|---|
| Caja | PC, laptop o tablet | Caja y mapa de mesas |
| Mozos | Su celular | Mesas y toma de pedido |
| Cocina y barra | Ticketera térmica de 80 mm por estación (red o USB); tablet opcional | Comanda impresa; KDS opcional |
| Dueño | Su celular | Panel del dueño y asistente |

**Impresión [F1].** En Chiclayo la cocina trabaja con comanda en papel, así que la ticketera es parte del piloto, no un extra:

- **Agente de impresión de Luvio:** un programa pequeño instalado en la PC de caja (Windows) que escucha los pedidos nuevos por Supabase Realtime y los imprime en formato ESC/POS en la ticketera de cada estación (por red o USB). Así el mozo envía desde su celular y la comanda sale sola en cocina, sin que nadie toque "imprimir".
- Imprime: comanda por estación (con mesa o canal, mozo, hora, ítems, modificadores y notas en letra grande), precuenta y voucher interno de cierre de caja.
- Reimpresión desde la caja, marcada como "COPIA" para evitar dobles preparaciones.
- Si la ticketera falla o se queda sin papel, la caja muestra la alerta y la comanda queda pendiente hasta reimprimirse.
- La pantalla de cocina (KDS) queda como opción para quien la prefiera o para medir tiempos con más precisión. Si solo hay papel, el tiempo de cocina se registra cuando el mozo marca "Entregado".

**Sin internet [F1]:**

- Los identificadores (UUID) se generan en el dispositivo, así un pedido creado sin conexión no choca con otro.
- Pedidos, ítems, cambios de estado y pagos se guardan primero en una cola local (IndexedDB) y se envían en orden cuando vuelve la conexión.
- Indicador visible: "Sin conexión · 3 cambios por enviar".
- La pantalla de cocina recibe los pedidos por Realtime. Sin conexión, la cocina recibe el pedido cuando el dispositivo del mozo se reconecta; el sistema avisa en la caja que hay pedidos sin enviar.
- Regla de conflicto en la Fase 1: gana el último cambio y todo queda en la bitácora. La resolución avanzada va en la Fase 2.

---

## 5. Modelo de datos

Convenciones: claves `uuid`, montos en `numeric(12,2)`, cantidades en `numeric(12,3)`, fechas en `timestamptz` con zona America/Lima, borrado lógico con `activo` o `anulado` (nunca `DELETE` en tablas de negocio).

### 5.1 Organización y configuración [F1]

| Tabla | Campos clave |
|---|---|
| `restaurantes` | nombre, razón social, RUC, régimen tributario, `usa_credito_fiscal` (bool), tipo (comida rápida, criollo, pastelería, cafetería, bar), modos de atención (mesas, mostrador o ambos), modo por defecto de la pantalla de caja, zona horaria, días de operación por mes |
| `usuarios_restaurante` | user_id, restaurante_id, rol, `pin_hash`, nombre visible, activo |
| `tasas_impuesto` | nombre, tasa IGV, tasa IPM, vigente desde, vigente hasta. Ver regla 6.4 |
| `canales` | código (salon, mostrador, para_llevar, delivery_propio, pedidosya, rappi), nombre, comisión %, comisión fija, entra a caja física (bool), activo |
| `medios_pago` | código (efectivo, yape, plin, tarjeta, transferencia, liquidacion_app), comisión %, requiere código de operación (bool) |
| `estaciones` | nombre (cocina caliente, cocina fría, barra, pastelería), orden |
| `zonas` y `mesas` | zona, número, capacidad, posición en el mapa |
| `cargos_adicionales` | nombre (movilidad, empaque…), precio por defecto, editable (bool), `insumo_id` opcional (el empaque descuenta stock y tiene costo) |
| `motivos` | tipo (anulación, merma, cortesía, descuento, ajuste), texto |
| `umbrales` | food cost máximo (por defecto 35 %), minutos de alerta de cocina (15 ámbar, 25 rojo), días sin rotación (por defecto 7), subida de precio de insumo para alertar (por defecto 10 %) |

### 5.2 Carta y costeo [F1]

| Tabla | Campos clave |
|---|---|
| `unidades` | código (g, kg, ml, l, und, oz), unidad base, factor a la base |
| `proveedores` | nombre, RUC opcional, teléfono, alias |
| `insumos` | nombre, categoría, unidad de uso, unidad de compra, factor de conversión (compra → uso), rendimiento % (lo aprovechable tras pelar o limpiar), costo actual por unidad de uso, stock actual, stock mínimo, perecible (bool), activo |
| `insumo_alias` | insumo_id, proveedor_id, texto tal como aparece en la factura del proveedor. La IA aprende de aquí para reconocer el insumo la próxima vez |
| `historial_costos` | insumo_id, costo por unidad de uso, fecha, origen (compra_id o ajuste manual) |
| `subrecetas` | nombre, rendimiento (cantidad y unidad que produce una tanda), se produce por tandas (bool), estación, vida útil en horas opcional |
| `subreceta_items` | subreceta_id, insumo_id o subreceta_hija_id, cantidad, unidad |
| `categorias_carta` | nombre, orden, estación por defecto |
| `productos` | nombre, categoría, tipo (plato, bebida, combo, menú), estación, disponible (bool), agotado (bool), visible en canales |
| `producto_items` | producto_id, insumo_id o subreceta_id, cantidad, unidad |
| `producto_precios` | producto_id, canal_id, precio con impuestos, vigente desde, vigente hasta. Un precio distinto por canal |
| `grupos_modificadores` | nombre (término de la carne, extras, sin…), mínimo, máximo |
| `modificadores` | grupo_id, nombre, precio extra, ajuste de receta (insumo y cantidad, positiva o negativa) |
| `producto_modificadores` | producto_id, grupo_id |
| `combo_componentes` | combo_id, producto_id, cantidad, permite elegir (bool) |

### 5.3 Ventas [F1]

| Tabla | Campos clave |
|---|---|
| `turnos_caja` | cajero, abierto en, fondo inicial, cerrado en, estado |
| `cuentas` | número correlativo del día, modo (mesa, mostrador, delivery, app), **número de llamado** (mostrador, se reinicia cada día), estado de entrega (pendiente, listo, entregado), canal, mesa_id, comensales, cliente_id, mozo_id, turno_id, estado (abierta, precuenta, pagada, anulada), abierta en, cerrada en, código de pedido externo (n.º de PedidosYa o Rappi), etiqueta de promoción, notas |
| `cuenta_items` | cuenta_id, producto_id, cantidad, precio unitario, modificadores (json), notas para cocina, estación, estado en cocina (pendiente, en preparación, listo, entregado), enviado en, listo en, entregado en, **costo teórico congelado al vender**, anulado (bool) |
| `cuenta_cargos` | cuenta_id, cargo_id, monto cobrado |
| `delivery_detalle` | cuenta_id, dirección, referencia, repartidor, costo de movilidad pagado al repartidor, estado (recibido, en cocina, listo, en camino, entregado), horas de cada estado |
| `ajustes_cuenta` | cuenta_id, tipo (descuento, cortesía), alcance (ítem o total), monto o %, motivo, solicitado por, autorizado por |
| `pagos` | cuenta_id, medio, monto, vuelto, propina, código de operación, recibido por, conciliado (bool), conciliado por |
| `pago_items` | pago_id, cuenta_item_id, cantidad (para dividir la cuenta por ítems) |
| `comprobantes` | cuenta_id, tipo (boleta, factura, nota de venta, ninguno), serie, número, documento del cliente, emitido en (sistema externo en la Fase 1; integrado en la Fase 2), estado |

### 5.4 Caja [F1]

| Tabla | Campos clave |
|---|---|
| `movimientos_caja` | turno_id, tipo (egreso, ingreso), concepto, monto, foto opcional, registrado por. Ejemplos: compré hielo, pagué el gas, sencillo extra |
| `arqueos` | turno_id, conteo por denominación (json), total declarado |
| `cierres_caja` | turno_id, totales por medio y por canal calculados, efectivo declarado, diferencia, observación, cerrado por, PDF del cierre, enlace en Drive |

### 5.5 Inventario y compras [F1]

| Tabla | Campos clave |
|---|---|
| `compras` | proveedor_id, fecha, tipo de documento (factura, boleta, nota a mano, sin documento), serie y número, subtotal, IGV, total, foto o PDF, origen (manual, foto_ia, dictado, sire [F2]), estado (borrador, confirmada), registrado por |
| `compra_items` | compra_id, texto original, insumo_id, cantidad, unidad de compra, precio unitario, total, confianza de la IA |
| `producciones` | subreceta_id, cantidad producida, producido por, fecha |
| `mermas` | insumo_id o subreceta_id o producto_id, cantidad, motivo, registrado por |
| `consumo_personal` | producto_id o insumo_id, cantidad, empleado, fecha |
| `conteos` | fecha, tipo (semanal, mensual), estado, contado por |
| `conteo_items` | conteo_id, insumo_id, stock teórico, stock físico, diferencia, valor de la diferencia |
| `movimientos_inventario` | insumo_id o subreceta_id, tipo (compra, venta, producción consumo, producción ingreso, merma, consumo personal, cortesía, ajuste por conteo, anulación), cantidad (+/−), costo unitario, referencia (tabla e id), fecha. **El stock siempre es la suma de esta tabla**; `insumos.stock_actual` es un valor derivado que se mantiene con un trigger |

### 5.6 Gastos y resultados [F1]

| Tabla | Campos clave |
|---|---|
| `gastos_fijos` | categoría (alquiler, planilla, servicios, marketing, contador, software, otros), monto mensual, recurrente (bool), vigente desde |
| `gastos_mes` | periodo, categoría, monto real del mes (si difiere del fijo) |

### 5.7 Clientes [F1 básico · F2 CRM]

| Tabla | Campos clave |
|---|---|
| `clientes` | nombre, teléfono, DNI o RUC, direcciones (json), consentimiento de marketing (bool, fecha, canal), creado en |

Ley 29733: el consentimiento de marketing va desmarcado por defecto y se guarda con fecha. Los datos de clientes nunca se envían a la IA.

### 5.8 Auditoría, IA y reportes [F1]

| Tabla | Campos clave |
|---|---|
| `bitacora` | usuario, acción, entidad, id, valor antes, valor después, motivo, dispositivo, fecha. Solo inserción: sin UPDATE ni DELETE, incluso para el admin |
| `alertas` | tipo, mensaje, entidad, nivel, leída, fecha |
| `reportes_mensuales` | periodo, métricas (json), texto del análisis, recomendaciones (json), PDF, enlace en Drive, generado en |
| `asistente_consultas` | usuario, pregunta, funciones consultadas, respuesta, fecha |
| `promociones` | nombre, etiqueta, productos, desde, hasta, objetivo (por ejemplo +20 % de unidades), origen (reporte IA, marketing, dueño) |

---

## 6. Reglas de cálculo

### 6.1 Costo de un insumo por unidad de uso

```
costo_uso = precio_compra_neto / (cantidad_comprada × factor_conversion) / (rendimiento_pct / 100)
```

- `precio_compra_neto` sin IGV si `usa_credito_fiscal = true` (régimen con crédito fiscal); con IGV si no lo usa (por ejemplo Nuevo RUS o compras sin factura).
- Ejemplo: saco de papa de 50 kg a S/ 75; rendimiento 80 % tras pelar → S/ 75 / 50,000 g / 0.80 = S/ 0.001875 por gramo aprovechable.
- [F1] El costo actual es el de la última compra confirmada. [F2] Opción de costo promedio ponderado por restaurante.

### 6.2 Costo de una sub-receta

```
costo_unidad_subreceta = Σ(costo de cada ítem) / rendimiento de la tanda
```

Las sub-recetas pueden contener otras sub-recetas, hasta 3 niveles. Validar que no haya ciclos.

### 6.3 Costo teórico de un producto vendido

```
costo_producto = Σ(producto_items) + Σ(ajustes de receta de los modificadores elegidos) + costo de cargos con insumo (empaque)
```

El costo se **congela** en `cuenta_items` al vender. Si mañana sube el pollo, la venta de ayer conserva su costo.

### 6.4 Precio neto de venta e impuestos

```
precio_neto = precio_con_impuestos / (1 + tasa_igv + tasa_ipm)
```

- Las tasas se leen de `tasas_impuesto` según la fecha de la venta. Nunca van escritas en el código.
- Referencia para la MYPE de restaurantes (Ley 31556, modificada por la Ley 32219): 2026 → 8 % de IGV + 2.5 % de IPM (10.5 %); 2027 → 12 % de IGV + IPM (SUNAT indica 15 % en total); 2028 → tasa general. El sistema arranca en 2027: cargar la tasa vigente y **confirmarla con el contador del cliente**, porque depende de su condición de MYPE y de que el 70 % de sus ingresos sea de restaurante.
- Si el cliente no está afecto (Nuevo RUS, informal), la tasa configurada es 0 % y `precio_neto = precio`.

### 6.5 Margen de contribución por canal

```
margen = precio_neto
       − costo_producto
       − precio_con_impuestos × comisión_canal_%  − comisión_canal_fija
       − precio_con_impuestos × comisión_medio_pago_%
```

Para PedidosYa y Rappi, la comisión sale de `canales` (se carga del contrato de cada cliente). La comisión del medio de pago se toma del medio real con que se cobró; en el análisis por producto se usa la mezcla de medios del periodo.

### 6.6 Food cost

```
food_cost_% = costo_producto / precio_neto × 100
```

Alerta si supera `umbrales.food_cost_max` (35 % por defecto), por producto y por canal.

### 6.7 Consumo teórico y descuento de stock

Al marcar un ítem como **enviado a cocina** (no al cobrar), se generan movimientos de inventario:

- Si el componente es un insumo → descuenta el insumo.
- Si es una sub-receta con `se_produce = true` → descuenta la sub-receta (su stock se carga al registrar la producción).
- Si es una sub-receta con `se_produce = false` (se arma al momento) → se explota en sus insumos y descuenta cada uno.
- Los modificadores suman o restan sus ajustes.
- Si el ítem se anula antes de prepararse, el movimiento se revierte. Si se anula después, queda como merma con motivo.

### 6.8 Varianza (la pérdida que nadie ve)

```
consumo_real = stock_inicial + compras + producción_ingreso − stock_final_contado
varianza = consumo_real − consumo_teórico
valor_varianza = varianza × costo_uso
```

Se calcula en cada conteo. El reporte muestra el ranking de insumos por valor de la varianza: "debiste gastar 12 kg de pollo y gastaste 15 kg: S/ 48 que no aparecen".

### 6.9 Ingeniería de menú (método Kasavana-Smith)

Se calcula por categoría de la carta (no se compara una gaseosa con un plato de fondo):

```
mix_% = unidades del producto / unidades de la categoría
umbral_popularidad = (1 / número de productos de la categoría) × 0.70
margen_promedio = Σ(margen × unidades) / Σ unidades
```

| Clasificación | Popularidad | Margen | Acción sugerida |
|---|---|---|---|
| Estrella | Alta | Alto | Mantener, destacar, no tocar la receta |
| Caballo de batalla | Alta | Bajo | Subir precio con cuidado o bajar costo de la receta |
| Rompecabezas | Baja | Alto | Promocionar (aquí entra el marketing) |
| Perro | Baja | Bajo | Rediseñar o retirar de la carta |

Se calcula en total y por canal (un plato puede ser estrella en salón y perro en Rappi).

### 6.10 Estado de resultados mensual (referencial, no contable)

```
  Ventas netas
− Costo de ventas teórico
= Utilidad bruta teórica
− Varianza valorizada (pérdidas de inventario)
− Mermas, cortesías y consumo del personal valorizados
− Comisiones de PedidosYa y Rappi
− Comisiones de medios de pago
− Costo de movilidad pagado a repartidores
− Caja chica (egresos del mes)
− Gastos fijos del mes
= Utilidad operativa
```

El documento lo rotula como "referencial para la gestión; la contabilidad oficial es la del contador".

### 6.11 Punto de equilibrio

```
margen_contribución_% = (ventas netas − costos variables) / ventas netas
venta_equilibrio_mes = gastos fijos del mes / margen_contribución_%
venta_equilibrio_día = venta_equilibrio_mes / días de operación del mes
```

En el panel: "Hoy vas S/ 1,240 de S/ 1,800 que necesitas para no perder".

### 6.12 Cuadre de caja

```
efectivo_esperado = fondo inicial + pagos en efectivo − vueltos + ingresos de caja − egresos de caja
diferencia = efectivo_declarado − efectivo_esperado
```

**Cierre ciego:** el cajero cuenta y declara el efectivo **antes** de ver el monto esperado. Recién después el sistema muestra la diferencia. Los medios digitales se listan uno por uno para marcarlos como conciliados.

### 6.13 Tiempos

```
espera_cocina = listo_en − enviado_en
tiempo_servicio = entregado_en − enviado_en
estadía_mesa = cerrada_en − abierta_en
espera_mostrador = entregado_en − pagado_en
venta_por_mesa_hora = ventas netas del salón / Σ(horas de mesa ocupada)
```

---

## 7. Módulos, flujos y pantallas

### 7.1 Puesta en marcha e importación desde Excel [F1]

Luvio carga la información del cliente con una **plantilla Excel propia** (no se promete leer cualquier Excel). Hojas:

1. Insumos (nombre, categoría, unidad de compra, unidad de uso, factor, rendimiento, costo de compra, proveedor, stock mínimo)
2. Sub-recetas (nombre, rendimiento, unidad, ítems con cantidad)
3. Productos (nombre, categoría, estación, tipo)
4. Recetas (producto, componente, cantidad, unidad)
5. Precios por canal (producto, canal, precio)
6. Modificadores
7. Mesas y zonas
8. Gastos fijos

Flujo: subir el archivo → validación fila por fila con errores claros en español ("Fila 14: la unidad 'kgs' no existe; usa kg") → vista previa con el costo y el food cost de cada producto → confirmar. Se puede reimportar para actualizar sin duplicar (la clave es el nombre normalizado).

**Criterio de aceptación:** el costo de cada producto del piloto coincide con su Excel original con una diferencia máxima de 1 %. Si no coincide, se muestra producto por producto dónde está la diferencia.

### 7.2 Salón (mozo, en celular) [F1]

- **Mapa de mesas** por zona. Cada mesa muestra su estado (libre, ocupada, precuenta) y un cronómetro con color según el tiempo que lleva el pedido más antiguo sin entregar (verde, ámbar desde 15 min, rojo desde 25 min; configurable).
- **Abrir mesa:** número de comensales (obligatorio).
- **Tomar pedido:** buscador y categorías con botones grandes; modificadores en una hoja inferior; nota para cocina por ítem.
- **Enviar a cocina:** se agrupa por estación. Lo no enviado se puede quitar sin motivo.
- **Mover** la cuenta a otra mesa, **juntar** mesas y **transferir** ítems entre cuentas.
- **Precuenta** imprimible y en pantalla.
- **Agotado:** un producto agotado aparece deshabilitado. Se marca solo cuando un insumo crítico de su receta llega a cero o a mano desde cocina o caja.

### 7.2.1 Mostrador [F1]

Para comida rápida, cafeterías y pastelerías donde el cliente pide y paga primero. Un mismo local puede usar mostrador y mesas a la vez; la caja tiene dos botones grandes: "Mostrador" y "Mesas".

Flujo:
1. El cajero registra el pedido (mismos productos, modificadores y notas que en mesa) y elige "Para comer aquí" o "Para llevar". Nombre del cliente opcional, para llamarlo.
2. **Cobra primero** (mismas reglas de pago de 7.6).
3. Al confirmar el pago: se asigna el **número de llamado** del día, sale el voucher del cliente con ese número en grande y sale la comanda en cada estación con el mismo número.
4. Cuando el pedido está listo (cocina lo marca en la pantalla opcional, o el cajero lo marca en la lista de "Pedidos en curso"), pasa a "Listo"; al entregarlo, a "Entregado".
5. Lista "Pedidos en curso" en la caja, con el tiempo de cada número y el color según los umbrales.

Reglas:
- Como se cobra antes, toda anulación en mostrador es "después de cobrar": requiere motivo y PIN del admin, y registra la devolución con su medio (efectivo, Yape…). Si ya salió la comanda, la cocina recibe una comanda de "ANULAR" con el número.
- El descuento de stock ocurre al confirmar el pago (que es cuando se envía a cocina).
- Tiempo de espera del mostrador: `entregado_en − pagado_en`.

### 7.3 Para llevar y delivery propio [F1]

- Buscar al cliente por teléfono (autocompleta nombre y dirección) o crearlo.
- Cargos adicionales: movilidad y empaque, con monto editable.
- Estados: recibido → en cocina → listo → en camino → entregado, con la hora de cada uno.
- Repartidor (texto o usuario) y **costo de movilidad pagado**, para que el margen del delivery sea real.

### 7.4 PedidosYa y Rappi [F1 manual · F2 integrado]

**Fase 1:**
- Botón del canal en la pantalla de nuevo pedido.
- Campo obligatorio: número de pedido de la app (evita duplicados).
- Los productos toman el precio de ese canal y la comisión se calcula sola.
- Medio de pago `liquidacion_app`: no entra a la caja física. Queda como monto por cobrar a la plataforma.
- Pantalla "Liquidaciones de apps": pedidos del periodo, monto esperado y botón para marcar la liquidación recibida con su monto real. Diferencias señaladas.

**Fase 2:** integración por el programa de socios de cada plataforma (los pedidos entran solos a cocina y se sincroniza la carta), o por un intermediario si el volumen lo justifica.

### 7.5 Cocina: comanda impresa [F1] y pantalla opcional (KDS) [F1]

**Comanda impresa (por defecto).** Ver la sección 4, Impresión. Cada estación recibe solo lo suyo; los ítems agregados después a la misma mesa salen como comanda nueva con la etiqueta "AGREGADO"; las anulaciones de algo ya enviado salen como comanda de "ANULAR".

**Pantalla de cocina (opcional):**

- Una pantalla por estación, o una con filtro.
- Tarjetas por pedido en orden de llegada: mesa o canal, ítems, modificadores, notas y tiempo transcurrido en grande.
- Toques: "En preparación" → "Listo". El mozo o la caja ven "Listo" en tiempo real.
- Sonido al llegar un pedido; tarjeta en ámbar y rojo según los umbrales.
- Botón "Agotado" por producto.
- Pedidos de delivery y apps con una etiqueta de color por canal.

### 7.6 Caja [F1]

- **Apertura:** fondo inicial (sencillo) con conteo opcional por denominación.
- **Cobrar una cuenta:**
  - Dividir: por ítems, en partes iguales o por montos libres.
  - Pago mixto: varios medios en una cuenta (por ejemplo, mitad Yape y mitad efectivo).
  - Vuelto calculado.
  - Propina separada de la venta.
  - Yape y Plin: código de operación obligatorio (los últimos dígitos). Una captura de pantalla del cliente **no** se acepta como prueba.
  - Descuento o cortesía: motivo obligatorio y PIN del admin.
  - Comprobante: en la Fase 1 se registra el tipo y número emitido en el sistema que el cliente ya usa; en la Fase 2 se emite desde aquí.
- **Caja chica:** egresos e ingresos con concepto y foto opcional.
- **Cierre:** cierre ciego (6.12), totales por medio y por canal, diferencia, observación obligatoria si hay diferencia. Genera PDF, lo copia a Drive y manda el resumen por Telegram.

### 7.7 Anulaciones [F1]

| Momento | Quién | Requisito | Efecto en inventario | Comprobante |
|---|---|---|---|---|
| Antes de enviar a cocina | Mozo o caja | Ninguno | Ninguno | — |
| Enviado, no preparado | Mozo o caja | Motivo | Se revierte | — |
| Ya preparado | Caja | Motivo | Merma valorizada | — |
| Después de cobrar | Solo admin | Motivo y PIN | Según el caso | Fase 1: aviso "emite la nota de crédito en tu sistema"; Fase 2: nota de crédito automática |

Todo queda en la bitácora. El reporte mensual lista anulaciones por usuario.

### 7.8 Compras [F1]

Tres formas de registrar, mismo resultado:

1. **Foto** de factura, boleta o nota a mano → la IA (visión) devuelve en JSON: proveedor, fecha, tipo y número de documento, ítems (texto, cantidad, unidad, precio), subtotal, IGV y total.
2. **Dictado:** "Compré 10 kilos de limón a 4 soles y una jaba de huevos a 15" → transcripción → la misma estructura.
3. **Manual**, con formulario.

Siempre pasa por un **borrador** que el usuario revisa: cada ítem muestra el insumo sugerido (usando `insumo_alias` del proveedor) y su nivel de confianza; lo dudoso aparece marcado. Al confirmar:
- Entra el stock (cantidad × factor de conversión).
- Se actualiza el costo del insumo y se guarda en `historial_costos`.
- Se aprende el alias para la próxima vez.
- Si el costo sube más que el umbral (10 % por defecto), se crea una alerta con la lista de productos afectados y su nuevo food cost.

### 7.9 Producción de sub-recetas [F1]

"Hice 5 litros de huancaína" → descuenta los insumos de la sub-receta proporcionalmente y suma 5 litros al stock de la sub-receta. Pantalla simple para cocina, con las sub-recetas más usadas arriba.

### 7.10 Mermas y consumo del personal [F1]

Registro rápido con motivo (se quemó, se cayó, se malogró, devolución del cliente). El consumo del personal se registra aparte para que no se confunda con ventas ni con pérdidas.

### 7.11 Conteo de inventario [F1]

- **Conteo semanal sugerido:** los insumos que suman el 80 % del valor consumido (normalmente de 10 a 15), más los que tengan varianza alta.
- **Conteo mensual:** todos los insumos.
- Pantalla para celular: lista con campo numérico y unidad; no se muestra el stock teórico mientras se cuenta (conteo ciego).
- Al cerrar el conteo: varianza por insumo, valorizada, y ajuste de stock automático registrado en la bitácora.

### 7.12 Gastos fijos y resultados [F1]

- Cargar gastos fijos una vez; cada mes se confirman o se corrigen ("¿La luz de este mes fue S/ 480?").
- Pantalla "Resultados del mes" con el estado de resultados (6.10) y el punto de equilibrio (6.11).

### 7.13 Panel del dueño [F1]

**Hoy:** ventas, cuentas, comensales, ticket promedio por persona, food cost del día, ventas por canal y por medio, mesas ocupadas, tiempo promedio de cocina, avance hacia el punto de equilibrio del día.

**Mes:** ventas vs mes anterior, top y bottom 5 productos por unidades y por margen, margen por canal, ventas por día de la semana y por hora (mapa de calor), alertas abiertas.

Todo con números grandes y gráficos simples, legibles en celular.

### 7.14 Reglas (solo admin) [F1]

- Precios por canal, con fecha de vigencia y registro en la bitácora.
- Umbrales (6 y 5.1).
- Comisiones de canales y medios de pago.
- Usuarios, roles y PIN.
- Tasas de impuesto con vigencia.

### 7.15 Bitácora [F1]

Pantalla filtrable por usuario, fecha y tipo de acción: cambios de precio, anulaciones, descuentos, cortesías, ajustes de inventario, aperturas y cierres de caja.

### 7.16 Asistente IA · chat [F1]

- Acceso desde el panel y desde un botón flotante según el rol.
- Arquitectura: Claude con *tool use*. Las herramientas son **funciones SQL de solo lectura** (RPC con `security definer`, filtradas por restaurante y rol). La IA nunca escribe en la base de datos.
- Herramientas de la Fase 1:

| Función | Devuelve |
|---|---|
| `stock_insumo(nombre)` | stock actual, unidad, días estimados de duración según el consumo promedio |
| `stock_bajo()` | insumos bajo el mínimo |
| `ventas_periodo(desde, hasta, canal?)` | ventas netas, cuentas, comensales, ticket promedio |
| `top_productos(desde, hasta, criterio)` | ranking por unidades, venta o margen |
| `margen_producto(nombre, canal?)` | costo, precio neto, margen, food cost |
| `varianza_periodo(desde, hasta)` | varianza valorizada por insumo |
| `caja_turno(fecha)` | resumen del cierre |
| `compras_periodo(desde, hasta, insumo?)` | compras e historial de precio |
| `tiempos_cocina(desde, hasta)` | promedios y casos lentos |
| `resultados_mes(periodo)` | estado de resultados y punto de equilibrio |

- Reglas de respuesta: usa solo números devueltos por las funciones; dice el periodo consultado; si no hay una función para la pregunta, lo dice y no inventa; nunca recibe ni muestra datos personales de clientes; responde en español peruano y en frases cortas.
- Cada consulta queda en `asistente_consultas`.

### 7.17 Reporte mensual con IA [F1]

**Disparo:** pg_cron el día 1 de cada mes a las 06:00 (hora de Lima), más un botón "Regenerar" para el admin.

**Proceso:**
1. SQL calcula todas las métricas del mes y las guarda en `reportes_mensuales.metricas` (json). La IA no calcula nada.
2. Claude recibe solo ese json (sin datos personales) y devuelve un json con texto y recomendaciones.
3. Se genera el PDF, se sube a Drive y se avisa por Telegram con el enlace.

**Contenido:**
1. Resumen del mes en 5 líneas: ventas, utilidad operativa, variación vs el mes anterior, punto de equilibrio.
2. Ingeniería de menú por categoría y por canal (6.9).
3. Precios a revisar: productos con food cost sobre el umbral, y cuánto subir para volver al objetivo.
4. Productos para promocionar (rompecabezas) y productos para rediseñar o retirar (perros).
5. Insumos sin rotación (sin salida en X días con stock): propuesta de promoción para venderlos antes de perderlos.
6. Insumos que subieron de precio y su impacto en los márgenes.
7. Varianza y mermas: dónde se está perdiendo plata.
8. Margen por canal: cuánto deja de verdad cada venta en PedidosYa y Rappi frente al salón.
9. Días y horas flojos.
10. Tiempos de cocina y rotación de mesas.
11. Anulaciones, descuentos y cortesías por usuario.
12. **3 acciones de marketing** para el mes siguiente, cada una con producto, objetivo medible y etiqueta de promoción para medirla.
13. **Seguimiento de las promociones del mes anterior:** objetivo vs resultado.

Formato de salida de Claude (validado con un esquema antes de guardarse):

```json
{
  "resumen": "string",
  "hallazgos": [{"titulo": "string", "detalle": "string", "impacto_soles": 0}],
  "recomendaciones": [{"tipo": "precio|promocion|carta|operacion|compras", "producto": "string", "accion": "string", "motivo": "string", "objetivo_medible": "string"}],
  "acciones_marketing": [{"producto": "string", "idea": "string", "objetivo": "string", "etiqueta_promo": "string"}]
}
```

### 7.18 Resumen nocturno [F1 Telegram · F2 WhatsApp]

Al cerrar el último turno del día, al dueño: ventas por canal y medio, diferencia de caja, food cost del día, anulaciones y cortesías, producto más vendido, alertas abiertas. Máximo 10 líneas.

### 7.19 Copia en Google Drive [F1]

Carpeta compartida por restaurante:
- `/Cierres de caja/AAAA-MM/` con el PDF de cada cierre.
- `/Reportes mensuales/` con el PDF de cada mes.
- Hoja "Resumen diario" con una fila por día (ventas por canal y medio, costo, diferencia de caja). Solo de salida: si alguien la edita, el sistema no se ve afectado.

---

## 8. Integraciones de la Fase 2

### 8.1 Facturación electrónica
- Integración por API con un proveedor autorizado (Nubefact o Tandia). Luvio no necesita autorización de SUNAT: el emisor es el restaurante, con su RUC.
- El restaurante da de alta al proveedor desde su Clave SOL (se hace durante la puesta en marcha).
- Boleta, factura, nota de crédito (anulaciones después de cobrar) y resúmenes diarios.
- Evaluar el registro de Luvio como revendedor para cobrar la facturación con margen.

### 8.2 SIRE de SUNAT (compras automáticas)
- Descarga por la API del SIRE de los comprobantes emitidos al RUC del restaurante.
- Trae la cabecera (proveedor, total, IGV); el detalle de cada ítem sigue saliendo de la lectura de la factura (7.8).
- Cruce: comprobantes en SUNAT que no se registraron en el sistema.
- La Clave SOL se guarda cifrada (Supabase Vault), con autorización escrita del cliente y acceso registrado.

### 8.3 Yape (conciliación automática)
- App Android liviana instalada en el celular del negocio que recibe los Yapes. Lee las notificaciones de Yape (permiso de acceso a notificaciones del propio dueño) y las envía al sistema.
- Emparejamiento automático por monto, nombre y ventana de tiempo con los pagos registrados en caja.
- Estados: conciliado, pendiente, sin pago registrado (llegó un Yape que nadie cobró en caja).

### 8.4 Tarjeta
Registro del lote del POS al cierre y comparación con los pagos con tarjeta del turno.

### 8.5 PedidosYa y Rappi
Programa de socios de integración de cada plataforma: pedidos directos a cocina, cambios de estado y carta sincronizada. Postular cuando haya varios restaurantes en producción.

### 8.6 WhatsApp y marketing
API oficial de Meta (reutilizar el CRM de WhatsApp de Luvio): resumen nocturno, segmentos de clientes con consentimiento (frecuentes, inactivos hace 30 días, por producto favorito) y campañas vinculadas a una etiqueta de promoción para medir el resultado en el reporte.

### 8.7 Otros de la Fase 2
Cuentas por cobrar, multi-local con comparación entre locales, menú del día con rotación, reservas, lista de compras sugerida por la IA, costo promedio ponderado, impresión directa en ticketera (puente local ESC/POS), resolución avanzada de conflictos sin conexión, varias cajas simultáneas.

---

## 9. Requisitos no funcionales

- **Seguridad:** RLS en todas las tablas; PIN guardado como hash; secretos solo en Supabase (nunca en el código ni en el repositorio); la sesión del dispositivo expira a los 30 días; el PIN se pide de nuevo a los 5 minutos de inactividad en caja.
- **Datos personales (Ley 29733):** consentimiento explícito para marketing; los datos de clientes nunca se envían a la IA; exportación y borrado de un cliente a pedido.
- **Rendimiento:** registrar un cobro en menos de 2 segundos; un pedido llega a la pantalla de cocina en menos de 2 segundos con conexión.
- **Respaldo:** respaldo diario de Supabase y exportación semanal a la carpeta de Drive del cliente.
- **Formato:** soles con 2 decimales; cantidades con 3; zona horaria America/Lima; el "día de operación" puede cruzar la medianoche (configurable, por ejemplo hasta las 04:00).
- **Pruebas:** RLS por rol, cálculo de costos contra el Excel del piloto, cuadre de caja, descuento de stock con sub-recetas y modificadores, cola sin conexión y prueba de punta a punta de un día completo.
- **Auditoría del desarrollo:** revisión al 25 %, 50 %, 75 % y 100 % de la Fase 1 en `AUDITORIA.md`.

---

## 10. Plan de construcción de la Fase 1

| Bloque | Contenido | Criterio de aceptación |
|---|---|---|
| A · Base | Proyecto, Auth, roles y PIN, multi-restaurante, RLS, configuración (5.1), bitácora | Un usuario de un restaurante no ve nada de otro; cada cambio queda en la bitácora |
| B · Carta y costeo | Tablas 5.2, reglas 6.1 a 6.6, importación desde Excel, pantalla de costeo con food cost y margen por canal | Costos del piloto iguales a su Excel (±1 %) · **Auditoría 25 %** |
| C · Ventas y cocina | Salón, mostrador con número de llamado, para llevar, delivery, PedidosYa y Rappi manual, agente de impresión y comandas por estación, KDS opcional, cronómetro, agotados | Un pedido enviado desde el celular del mozo sale impreso en la ticketera correcta en menos de 3 segundos |
| D · Caja | Cobro, división, pago mixto, propinas, ajustes con PIN, caja chica, anulaciones, cierre ciego, PDF | Un día simulado cuadra al céntimo · **Auditoría 50 %** |
| E · Inventario y compras | Movimientos, descuento automático, producción, mermas, consumo del personal, compras con foto y dictado, conteo y varianza | El stock teórico cuadra con un conteo controlado |
| F · Resultados | Gastos fijos, estado de resultados, punto de equilibrio, panel del dueño | Estado de resultados de un mes simulado revisado a mano · **Auditoría 75 %** |
| G · IA y salidas | Asistente con funciones, reporte mensual, Telegram, Drive | El reporte de un mes simulado no tiene ningún número que no exista en la base de datos |
| H · Sin conexión y piloto | Cola local, pruebas de punta a punta, datos reales del piloto, capacitación | 2 semanas operando sin volver al cuaderno · **Auditoría 100 %** |

---

## 11. Datos que hay que pedirle al restaurante piloto

1. Su Excel de costos actual.
2. Carta con los precios de salón, PedidosYa y Rappi.
3. Lista de insumos con proveedor, presentación de compra y precio.
4. Recetas en gramos de cada producto (lo que no esté, se arma con su cocinero).
5. Zonas y mesas.
6. Personal y rol de cada uno.
7. Gastos fijos mensuales.
8. Comisiones de su contrato con PedidosYa y Rappi.
9. Medios de pago que acepta y si tiene Yape normal o Yape Empresa.
10. Régimen tributario y cómo emite hoy sus boletas y facturas.
11. Dispositivos disponibles (celulares de los mozos, PC de caja, marca y modelo de sus ticketeras y si se conectan por red o USB) y calidad del internet.
12. Contacto de su contador, para confirmar la tasa de impuesto.

---

## 12. Decisiones pendientes y riesgos

| Tema | Riesgo | Propuesta |
|---|---|---|
| Recetas sin gramos | Sin recetas exactas, el costeo no sirve | La carga de recetas es parte del setup que se cobra; una tarde con el cocinero pesando porciones |
| Precios de compra desactualizados | Márgenes falsos | Compras con foto y dictado en segundos, y alerta si un insumo pasa 30 días sin compra registrada |
| Cocina sin pesar porciones | Varianza alta permanente | El reporte de varianza lo hace visible; recomendar balanza en la estación |
| Comprobantes en la Fase 1 | Doble registro con su sistema actual | Aceptable en el piloto; la facturación integrada es lo primero de la Fase 2 |
| Internet inestable | Pedidos que no llegan a cocina | Cola local y aviso en caja; evaluar un router con datos móviles de respaldo |
| Tasa de impuesto 2027 | Precio neto mal calculado | Tabla de tasas con vigencia, confirmada por el contador |
| Personal que no adopta el sistema | El piloto fracasa | Capacitación en el local y pantalla del mozo con muy pocos toques |
| Ticketera en cocina | Si el agente de impresión falla, la cocina no recibe pedidos | Alerta en caja, reimpresión en un toque y prueba del agente en el local antes del arranque |

---

## 13. Glosario corto

- **Sub-receta:** preparación intermedia que se usa en varios platos (huancaína, masa, jarabe de goma).
- **Rendimiento:** porcentaje aprovechable de un insumo después de limpiarlo o pelarlo.
- **Food cost:** porcentaje del precio neto que se va en costo de insumos.
- **Margen de contribución:** lo que deja cada venta después del costo del producto y las comisiones.
- **Varianza:** diferencia entre lo que debió gastarse según las ventas y lo que realmente se gastó.
- **KDS:** pantalla de cocina que reemplaza la comanda en papel.
- **Cierre ciego:** el cajero declara el efectivo sin saber cuánto debería haber.
