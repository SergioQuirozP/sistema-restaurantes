# DESIGN.md · Sistema Restaurantes (Luvio)

Diseño propio de Luvio. No existe `D:\LUVIO\luvio-web`, así que estos tokens son la propuesta base; cuando exista la web de Luvio se ajustan los valores en `app/globals.css` (un solo lugar).

Modo: **Operar**. La persona viene a terminar una tarea (cambiar un precio, revisar un margen). La marca vive en los detalles: el vidrio, las píldoras, el resaltado azul.

## Mundo visual

Mañana clara en un local con ventanas: fondo blanco que se lava hacia celeste, y encima piezas de vidrio esmerilado (liquid glass) que flotan con sombra suave. Cada elemento vive en su propia píldora o tarjeta redondeada; nada se pega a otra cosa. Sin fondos oscuros, sin rosado ni salmón.

## Color (tokens en `app/globals.css`)

| Token | Valor | Uso |
|---|---|---|
| `--tinta` | `#0B1F3A` | Texto principal (azul noche) |
| `--tinta-2` | `#3C5373` | Texto secundario (contraste ≥ 4.5:1 sobre blanco y celeste) |
| `--luvio` | `#1F4FE0` | Azul Luvio: acción principal, resaltado de frase clave, foco |
| `--luvio-hondo` | `#163BAE` | Presionado / hover de la acción principal |
| `--cielo` | `#E8F3FD` | Lavado celeste del fondo |
| `--cielo-2` | `#CFE6FA` | Bordes y separadores sobre vidrio |
| `--vidrio` | `rgba(255,255,255,.72)` | Superficie de vidrio |
| `--bien` | `#0F7A55` | Semáforo verde (dentro del umbral) |
| `--atento` | `#A65A00` | Semáforo ámbar (cerca del umbral) |
| `--mal` | `#B42318` | Semáforo rojo (sobre el umbral), errores |

Resaltado de frase clave: cada pantalla marca **una** frase de su línea de propósito con fondo azul sólido y texto blanco, como texto seleccionado (`.resaltado`). La selección de texto del navegador usa el mismo azul.

## Tipografía

- Títulos: **Bricolage Grotesque** (variable, local). Grandes: título de pantalla 40–56 px, interletrado −0.03em.
- Texto: **Instrument Sans** (variable, local). Cuerpo 17 px, nunca menos de 16 px. Ayudas 15–16 px en `--tinta-2`.
- Números: siempre `tabular-nums` (precios, costos, porcentajes alineados a la derecha).
- Montos: `S/ 1,234.50` (separador de miles con coma, decimales con punto, como en Perú).

## Formas y profundidad

- Controles (botones, chips, entradas, pestañas): píldora (`rounded-full`), alto mínimo 48 px.
- Tarjetas: radio 28 px; listas y tablas dentro de una tarjeta de vidrio, nunca tarjetas dentro de tarjetas.
- Vidrio: `backdrop-filter: blur(20px) saturate(1.4)`, borde de 1 px blanco al 80 %, sombra `0 12px 32px -16px rgba(16,58,99,.28)` (con desplazamiento, nunca halo).

## Pantallas

- Arriba de cada pantalla: título grande y una línea que explica para qué sirve con un ejemplo, con la frase clave resaltada.
- Cada campo editable lleva su línea de ayuda debajo (ej.: "Rendimiento: lo que aprovechas después de pelar o limpiar. Ej.: papa 80 %").
- Pasos de un flujo (importar Excel, primer ingreso): números grandes 01, 02, 03, porque el orden importa.
- Íconos: solo de línea simple (lucide, trazo 1.75) y siempre junto a una palabra. Nada de íconos de relleno.
- Datos de ejemplo: píldora "Dato de ejemplo" en ámbar suave junto al nombre.
- Avatares: figuras de arcilla (SVG propios `public/avatares/clay-XX.svg`), nunca círculos con iniciales.

## Movimiento

- Una sola entrada por pantalla: el contenido aparece con opacidad y 8 px de subida, 240 ms, `cubic-bezier(.16,1,.3,1)`.
- Botones: al presionar, escala .97 (transform). Cambios de pestaña: indicador que se desliza (transform).
- Solo `transform` y `opacity`. Con `prefers-reduced-motion` todo es instantáneo.

## Responsivo

- 1440: navegación lateral de vidrio + contenido a dos columnas donde ayuda.
- 1024 (tablet en caja): navegación lateral compacta.
- 390 (celular del mozo): barra inferior con lo que el rol puede usar; tablas pasan a filas apiladas.

## No hacer

Fondos oscuros, rosado o salmón, texto en gradiente, etiquetas sobre los títulos, íconos decorativos, círculos de iniciales, modales para lo que cabe en la página, texto de cuerpo menor a 16 px.
