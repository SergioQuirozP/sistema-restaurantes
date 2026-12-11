# Pendientes

Lo que depende de ti o de una decisión tuya. Todo lo demás quedó funcionando con datos de ejemplo.

## Confirmar con el contador o el cliente

- Tasas de impuesto 2026 (IGV 8 % + IPM 2.5 %) y 2027 (IGV 12 % + IPM 3 %): están marcadas "Confirma esta tasa con tu contador".
- Comisiones de PedidosYa (28 %) y Rappi (30 %): son de ejemplo, marcadas "por confirmar" hasta tener el contrato.
- Comisión de tarjeta (3.44 %) del POS: de ejemplo.

## Herramientas

- La skill "frontend-design" no está instalada en esta sesión; usé impeccable, emil-design-eng, apple-design y ui-ux-pro-max.
- No existe `D:\LUVIO\luvio-web`, así que propuse los tokens de diseño en DESIGN.md.
- npm 11 bloquea los scripts de instalación (esbuild); todo funciona igual, no hace falta acción.

## Rendimiento

- **Probar en un celular real.** En esta PC el scroll de listas de 300 platos llega a 43–58 cuadros por segundo con la CPU frenada 4 veces; el código ya no bloquea (0 tareas largas), lo que falta es dibujo del navegador de prueba. Conviene abrir Costeo, Carta e Insumos en un celular de gama media y confirmar que se siente fluido.
- Si en algún momento el plan de Vercel no permite la región de São Paulo, la lentitud vuelve (~3 s por sección): la región está fijada en `vercel.json`.

## Para lo que sigue

- **Impresión directa a la ticketera.** Hoy el ticket, la comanda y el cierre se abren en una hoja de 80 mm y se imprimen con el diálogo del navegador (sirve con cualquier ticketera instalada en Windows). Para que salgan solas, sin diálogo, hace falta decidir: ticketera con ePOS por HTTP, agente local en la PC de caja o QZ Tray.
- **Boleta y factura electrónica (SUNAT).** El ticket actual es un comprobante interno y lo dice. Emitir boleta o factura necesita un proveedor OSE/PSE: falta elegir cuál.
- **Descuentos y cortesías** con PIN de admin: la matriz de permisos ya los contempla, la pantalla todavía no.
- **Inventario por venta.** Las ventas guardan el costo real, pero todavía no descuentan stock de la despensa.
- **Sin internet.** Definir qué hace el mostrador si se cae la conexión.
- El cargo "Empaque para llevar" por pedido sigue sin usarse: los empaques ahora se asignan por plato y canal en la ficha.
## Después de "Listo para demos"

- Emitir boleta y factura electrónica real (SUNAT) con un proveedor de facturación (OSE/PSE). Hoy solo se registra el tipo y los datos del cliente.
- Descontar stock con cada venta (hoy el stock sube con las compras y se ajusta a mano).
- Probar el Mostrador en una tablet y un celular reales.