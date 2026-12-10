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
