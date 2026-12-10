# Pendientes

Lo que depende de ti o de una decisión tuya. Todo lo demás quedó funcionando con datos de ejemplo.

## Necesito tu autorización (Bloque 5)

- **Supabase en la nube.** En esta PC no hay Docker, así que trabajé con una base Postgres local embebida (PGlite) que corre las mismas migraciones, roles y políticas RLS que Supabase. El conector de Supabase de esta sesión solo tiene acceso a la organización "Kontrola", no a "luviostudio-org", así que no creé el proyecto "luvio-restaurantes". Falta: iniciar sesión en la organización correcta, crear el proyecto y aplicar migraciones y datos de ejemplo.
- **GitHub.** Crear el repositorio privado "sistema-restaurantes" y subir el código.
- **Vercel.** Despliegue de prueba con las variables de entorno solo en Vercel.

## Confirmar con el contador o el cliente

- Tasas de impuesto 2026 (IGV 8 % + IPM 2.5 %) y 2027 (IGV 12 % + IPM 3 %): están marcadas "Confirma esta tasa con tu contador".
- Comisiones de PedidosYa (28 %) y Rappi (30 %): son de ejemplo, marcadas "por confirmar" hasta tener el contrato.
- Comisión de tarjeta (3.44 %) del POS: de ejemplo.

## Herramientas

- La skill "frontend-design" no está instalada en esta sesión; usé impeccable, emil-design-eng, apple-design y ui-ux-pro-max.
- No existe `D:\LUVIO\luvio-web`, así que propuse los tokens de diseño en DESIGN.md.
- npm 11 bloquea los scripts de instalación (esbuild); todo funciona igual, no hace falta acción.

## Para prompts siguientes

- Decidir cómo se imprimen las comandas: ticketera con ePOS por HTTP, agente local en la PC de caja o QZ Tray (el navegador no puede hablar directo con la IP de la ticketera). Detalle en AUDITORIA.md.
- Definir si los extras (ej.: extra queso) descuentan insumos.
- Definir qué hace el mostrador si se cae el internet.

- El cargo "Empaque para llevar" se aplica por pedido: se conecta cuando exista el módulo de ventas.
