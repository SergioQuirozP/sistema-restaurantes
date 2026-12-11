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

## Para prompts siguientes

- Decidir cómo se imprimen las comandas: ticketera con ePOS por HTTP, agente local en la PC de caja o QZ Tray (el navegador no puede hablar directo con la IP de la ticketera). Detalle en AUDITORIA.md.
- Definir si los extras (ej.: extra queso) descuentan insumos.
- Definir qué hace el mostrador si se cae el internet.

- El prompt 2 debe completar `resumen_inicio` con las ventas (ingresos, inversión en insumos con el costo congelado al vender, lo que te quedó, platos vendidos y ticket promedio, contra el periodo anterior) y la sección "Lo que salió de la caja" cuando exista ese módulo.
- El cargo "Empaque para llevar" se aplica por pedido: se conecta cuando exista el módulo de ventas.
