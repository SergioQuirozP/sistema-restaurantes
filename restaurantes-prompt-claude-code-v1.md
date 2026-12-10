SISTEMA PARA RESTAURANTES · LUVIO STUDIO
PROMPT 1 DE CLAUDE CODE · BLOQUES A (BASE) Y B (CARTA Y COSTEO)

Eres el equipo de producto, diseño e ingeniería de Luvio Studio. Vas a construir la base de un sistema para restaurantes cuyo objetivo es que el restaurante sea rentable: costo real de cada plato, margen por canal de venta, rentabilidad del mes y recomendaciones de un asistente de IA. Este prompt cubre solo los Bloques A y B del plan de la Fase 1. Ventas, caja, cocina, inventario e IA vienen en prompts siguientes: no los construyas todavía, pero deja el modelo listo para ellos.

El documento técnico completo es la fuente de verdad. Lo encontrarás junto a este prompt como restaurantes-documento-tecnico-v1.md (o sistema-restaurantes-documento-tecnico-v1.md). Cópialo a docs/DOCUMENTO-TECNICO.md y léelo entero antes de empezar. Si este prompt y el documento se contradicen, manda este prompt y anota la diferencia en PENDIENTES.md.

====================================================================
UBICACIÓN Y FORMA DE TRABAJO (OBLIGATORIO)
====================================================================
- Todo el proyecto vive en el disco D, en D:\LUVIO\sistema-restaurantes (créala si no existe). El disco C casi no tiene espacio: nada se guarda en C. Dependencias, cachés, temporales, capturas y builds van dentro de la carpeta del proyecto (si una herramienta necesita una carpeta de caché, apúntala a D:\LUVIO\sistema-restaurantes\.cache y agrégala a .gitignore). No instales nada global si puedes instalarlo en el proyecto.
- Trabaja de forma autónoma de principio a fin. No estoy frente a la computadora. No me pidas nada antes del BLOQUE 5, salvo el inicio de sesión de Supabase si llegas a necesitarlo en el BLOQUE 1. Si algo depende de mí, déjalo funcionando con datos de ejemplo, anótalo en PENDIENTES.md y sigue.
- Inicializa git y haz un commit claro al terminar cada bloque.
- Mantén al día tres archivos en la raíz: RESUMEN.md (qué está hecho y cómo se usa), PENDIENTES.md (lo que falta, lo que depende de mí o del cliente) y AUDITORIA.md (auditorías de avance).
- Nunca escribas claves en el código, en los logs ni en el repositorio. La service role key de Supabase solo se usa en el servidor, jamás con prefijo NEXT_PUBLIC_.
- Interfaz 100 % en español peruano, con "tú" (nunca "vos", "tenés", "dejá" ni formas argentinas).

====================================================================
SKILLS (CÁRGALAS CON LA HERRAMIENTA SKILL ANTES DE CADA PARTE)
====================================================================
- Antes de tocar cualquier tabla, función, trigger, política RLS o migración: supabase y supabase-postgres-best-practices.
- Antes de diseñar o construir pantallas: impeccable, frontend-design, emil-design-eng, apple-design, ui-ux-pro-max.
- Antes de cualquier gráfico, contador o tarjeta de KPI: dataviz.
- Movimiento: animate y animation-performance (solo transform y opacity, respeta prefers-reduced-motion).
- Al cerrar cada pantalla: break-ui (nombres larguísimos de insumos, 300 productos, precios de S/ 0.10 y S/ 9,999.90, cantidades con 3 decimales, listas vacías).
- Para la plantilla Excel: xlsx.
Si alguna skill no está instalada, sigue con las demás y anótalo en PENDIENTES.md.

====================================================================
DIRECCIÓN VISUAL (escríbela primero en DESIGN.md y respétala siempre)
====================================================================
- Diseño propio de Luvio, nada de plantillas tipo Notion, ClickUp o "admin genérico". Estilo liquid glass: cada elemento dentro de su propio pill o tarjeta redondeada, sobre un fondo claro (blanco y celeste) con protagonismo detrás. Animado pero minimalista.
- Paleta de Luvio Studio con el resaltado azul sólido tipo "texto seleccionado" en la frase clave de cada pantalla. Si en esta PC existe D:\LUVIO\luvio-web o el repo luvio-web, toma de ahí los tokens de color y tipografía; si no, propón tokens en DESIGN.md y sigue. Nada de rosados ni salmón. Nada de fondos oscuros.
- Títulos grandes, subtítulos bastante grandes y cuerpo nunca pequeño (mínimo 16 px). Números con cifras tabulares.
- Es un sistema para operar en hora punta: botones táctiles de 48 px como mínimo, contraste alto, legible a un metro. La estética nunca puede restar velocidad.
- Cero íconos o logos genéricos de relleno. Junto a palabras de la interfaz se aceptan íconos simples de una sola línea. Para numerar pasos o secciones usa números grandes (01, 02, 03).
- Regla de claridad: quien usa el sistema no es técnico. Cada pantalla empieza con una línea que explica para qué sirve, con un ejemplo. Cada campo editable tiene una línea de ayuda ("Rendimiento: lo que aprovechas después de pelar o limpiar. Ej.: papa 80 %").
- Revisa cada pantalla con capturas en escritorio (1440 px), tablet (1024 px) y celular (390 px) en el navegador local antes de darla por terminada. Corrige lo que veas.

====================================================================
BLOQUE 1 · PROYECTO Y BASE DE DATOS
====================================================================
1.1 Proyecto
- Next.js (App Router) con TypeScript estricto, Tailwind, ESLint y Prettier. Instalable como PWA (manifiesto e íconos provisionales con el nombre "Sistema Restaurantes").
- Pruebas: Vitest para lógica y cálculos; Playwright para pruebas de punta a punta.
- Estructura sugerida: app/ (rutas), components/, lib/ (cliente de Supabase, cálculos, validaciones con zod), supabase/migrations/, supabase/seed/, docs/, fixtures/.

1.2 Supabase
- Revisa si Docker está disponible. Si lo está, trabaja con Supabase local (npx supabase init y npx supabase start) y escribe todo como migraciones versionadas.
- Si Docker no está disponible, no lo instales: ejecuta npx supabase login, espera a que yo autorice en el navegador y crea el proyecto "luvio-restaurantes" en la organización luviostudio-org, en la región más cercana a Perú. Si el plan gratis no permite otro proyecto activo, detente y dime las opciones en un solo mensaje. Mientras tanto, avanza con todo lo que no dependa de la base (pantallas con datos de ejemplo en memoria, cálculos con sus pruebas y la plantilla Excel).
- Las migraciones deben poder correrse desde cero sin errores, en orden, y quedar en el repositorio.

1.3 Convenciones de la base (del documento técnico, sección 5)
- Claves uuid. Montos numeric(12,2). Cantidades numeric(12,3). Costos por unidad de uso numeric(14,6) (un gramo de papa cuesta S/ 0.001875).
- Fechas timestamptz; zona horaria del negocio America/Lima.
- Ninguna tabla de negocio se borra con DELETE: usa activo (bool) o anulado (bool).
- Todas las tablas de negocio llevan restaurante_id y tienen RLS activado.
- Todo dato de ejemplo lleva es_ejemplo = true y la interfaz lo muestra con la etiqueta "Dato de ejemplo". Un script npm run limpiar-ejemplos los borra sin tocar datos reales.

====================================================================
BLOQUE 2 · BLOQUE A DEL PLAN: BASE, ROLES, CONFIGURACIÓN Y BITÁCORA
====================================================================
2.1 Usuarios, roles y PIN (documento, sección 3)
- Inicio de sesión con correo y contraseña (Supabase Auth) una vez por dispositivo.
- Tabla usuarios_restaurante: user_id, restaurante_id, rol (admin, cajero, mozo, cocina, soporte), nombre visible, foto o avatar estilo clay (nunca círculos con iniciales), pin_hash, intentos_fallidos, bloqueado_hasta, activo.
- Un usuario puede pertenecer a varios restaurantes (el rol soporte de Luvio, sobre todo). Si tiene más de uno, ve un selector de restaurante al entrar.
- PIN de 4 dígitos guardado como hash (pgcrypto, crypt con bcrypt). Verificación solo por función RPC en el servidor, nunca comparando en el navegador. 5 intentos fallidos bloquean el PIN 5 minutos.
- Pantalla "¿Quién eres?": en un dispositivo compartido (la caja, por ejemplo) se elige la persona por su foto y se ingresa el PIN. Botón "Cambiar de usuario" siempre visible. Tras 5 minutos sin actividad, vuelve a pedir el PIN.
- Patrón "autorización del admin": un componente reutilizable que detiene una acción hasta que un admin ingresa su PIN en el mismo dispositivo, y devuelve quién autorizó. Déjalo listo y probado; se usará en caja, descuentos y anulaciones.
- Matriz de permisos: implementa exactamente la tabla de la sección 3 del documento, en la base (RLS y funciones) y en la interfaz (lo que el rol no puede hacer no se muestra).

2.2 Multi-restaurante y seguridad
- Funciones auxiliares de RLS, por ejemplo es_miembro(restaurante_id) y tiene_rol(restaurante_id, roles[]), marcadas como stable y security definer con search_path fijo.
- Políticas RLS en todas las tablas: un usuario solo ve los restaurantes donde tiene membresía activa, y solo puede escribir lo que su rol permite.

2.3 Configuración (documento, sección 5.1). Tablas y pantallas:
- restaurantes: incluye regimen_tributario, usa_credito_fiscal, tipo (comida rápida, criollo, pastelería, cafetería, bar), modos_atencion (mesas, mostrador o ambos), modo_por_defecto_caja, zona horaria, días de operación por mes, hora de cierre del día de operación (por defecto 04:00: una venta a la 1:00 a. m. cuenta para el día anterior).
- tasas_impuesto con vigencia. Seed como dato de ejemplo: 2026 → IGV 8 % + IPM 2.5 %; desde el 1 de enero de 2027 → IGV 12 % + IPM 3 %. Muestra en la pantalla el aviso "Confirma esta tasa con tu contador" y anótalo en PENDIENTES.md. Opción de tasa 0 % para negocios no afectos.
- canales: salon, mostrador, para_llevar, delivery_propio, pedidosya, rappi. Cada uno con comisión %, comisión fija, entra_a_caja_fisica y activo. PedidosYa y Rappi no entran a caja física. Sus comisiones se cargan como dato de ejemplo hasta tener el contrato del cliente.
- medios_pago: efectivo, yape, plin, tarjeta, transferencia, liquidacion_app. Comisión % y si requiere código de operación (Yape y Plin sí).
- estaciones (cocina caliente, cocina fría, barra, pastelería), con su ticketera asignada (nombre, conexión red o USB, IP): solo se guarda la configuración; la impresión llega en el siguiente prompt.
- zonas y mesas: editor visual simple del mapa (cuadrícula, arrastrar mesas, número y capacidad).
- cargos_adicionales (movilidad, empaque…): precio por defecto, editable, insumo asociado opcional.
- motivos por tipo (anulación, merma, cortesía, descuento, ajuste), con una lista inicial razonable.
- umbrales: food cost máximo 35 %, alerta de cocina 15 y 25 minutos, días sin rotación 7, subida de costo de insumo 10 %.
- Pantalla Configuración con pestañas para todo lo anterior, solo para admin y soporte.

2.4 Bitácora
- Tabla bitacora solo de inserción: sin UPDATE ni DELETE para nadie (revócalo y pruébalo).
- Un trigger genérico que registre usuario, rol, acción, tabla, id, valor antes, valor después (jsonb) y fecha, aplicado a todas las tablas de configuración y de carta.
- Los cambios de precio y de receta exigen un motivo opcional que se guarda en la bitácora.
- Pantalla Bitácora (admin y soporte): filtros por usuario, fecha, tabla y tipo de acción. Cada registro muestra el antes y el después en lenguaje claro ("Precio de Hamburguesa clásica en Rappi: S/ 18.90 → S/ 19.90").

2.5 Pruebas del Bloque A (deben pasar)
- Un usuario del restaurante 1 no puede leer ni escribir nada del restaurante 2.
- Un mozo no puede cambiar precios ni ver la configuración, ni por la interfaz ni llamando directo a la base.
- La bitácora no se puede modificar ni borrar.
- El PIN se bloquea al quinto intento fallido.
- El componente de autorización del admin rechaza un PIN que no es de un admin.

====================================================================
BLOQUE 3 · BLOQUE B DEL PLAN: CARTA Y COSTEO
====================================================================
3.1 Tablas (documento, sección 5.2)
unidades, proveedores, insumos, insumo_alias, historial_costos, subrecetas, subreceta_items, categorias_carta, productos, producto_items, producto_precios (un precio por canal, con vigencia), grupos_modificadores, modificadores (con ajuste de receta), producto_modificadores, combo_componentes.
- productos.tipo: plato, bebida, combo, menu (menú del día; solo el tipo por ahora).
- Validación de ciclos en sub-recetas (una sub-receta no puede contenerse a sí misma) y profundidad máxima de 3 niveles.
- Conversión de unidades: g↔kg, ml↔l, und; cada insumo con su unidad de compra, unidad de uso y factor de conversión.

3.2 Cálculos (documento, secciones 6.1 a 6.6). Hazlos en funciones SQL y repítelos en TypeScript solo para mostrar en vivo mientras se edita; las pruebas deben demostrar que ambos dan lo mismo.
- costo por unidad de uso = precio de compra neto / (cantidad comprada × factor) / (rendimiento / 100).
- Neto sin IGV si el restaurante usa crédito fiscal; con IGV si no.
- Costo actual del insumo = último costo confirmado; cada cambio guarda una fila en historial_costos.
- costo de sub-receta por unidad = suma de sus ítems / rendimiento de la tanda (recursivo hasta 3 niveles).
- costo de producto = suma de sus ítems + ajustes de modificadores elegidos + costo de cargos con insumo.
- precio neto = precio con impuestos / (1 + IGV + IPM), con la tasa vigente en la fecha consultada.
- margen por canal = precio neto − costo − precio × comisión % del canal − comisión fija del canal − precio × comisión % del medio de pago de referencia (configurable por canal; por defecto efectivo en salón y mostrador, liquidacion_app en PedidosYa y Rappi).
- food cost % = costo / precio neto × 100.
- Vista v_costeo: una fila por producto y canal con precio, precio neto, costo, comisiones, margen en soles, margen % y food cost %.
- Prueba obligatoria con el ejemplo del documento: saco de papa de 50 kg a S/ 75 con rendimiento 80 % = S/ 0.001875 por gramo aprovechable.

3.3 Pantallas
- Insumos: lista con buscador, categoría, unidad, costo actual, rendimiento y stock mínimo. Ficha con historial de costos en un gráfico de línea simple y la lista de productos que lo usan.
- Proveedores: lista y ficha básica.
- Sub-recetas: editor de ítems con el costo calculado en vivo y el rendimiento de la tanda.
- Carta: categorías y productos. Editor de receta del producto con el costo en vivo, sus modificadores, combos y una cuadrícula de precios por canal.
- Costeo (la pantalla estrella de este prompt): tabla de productos por canal con precio, costo, margen en soles, margen % y food cost %, con semáforo frente al umbral, filtros por categoría y canal y orden por cualquier columna. Arriba, 4 tarjetas: food cost promedio de la carta, productos sobre el umbral, el producto con mejor margen y el de peor margen. Al tocar un producto se ve su receta desglosada: qué insumo pesa más en su costo.
- Los precios y las recetas solo los cambian admin y soporte.

3.4 Importación y exportación con Excel (documento, sección 7.1)
- Botón "Descargar plantilla": genera un .xlsx con las hojas Insumos, Subrecetas, Productos, Recetas, Precios por canal, Modificadores, Mesas y Gastos fijos. Cada hoja con encabezados claros, una fila de ejemplo y una hoja "Instrucciones" en lenguaje simple.
- Subir el archivo: validación fila por fila con errores en español claro ("Hoja Recetas, fila 14: la unidad 'kgs' no existe; usa kg"). Ninguna fila se guarda si hay errores, pero se muestran todos juntos.
- Vista previa antes de confirmar, con el costo y el food cost que tendrá cada producto.
- Reimportar no duplica: la clave es el nombre normalizado (minúsculas, sin tildes ni espacios dobles). Los cambios entran como actualizaciones y quedan en la bitácora.
- Botón "Exportar carta y costeo" a .xlsx con el mismo formato de la plantilla (exportar y volver a importar el mismo archivo no debe cambiar nada).
- La hoja Gastos fijos se guarda en una tabla gastos_fijos simple (categoría, monto mensual, vigente desde): solo almacenamiento por ahora.
- Archivos de prueba en fixtures/: uno correcto y otro con al menos 8 errores distintos a propósito.

3.5 Datos de ejemplo (es_ejemplo = true)
- Un restaurante "Restaurante Demo" de comida rápida en Chiclayo, con modos mostrador y mesas, y otro "Restaurante Demo 2" vacío para probar el aislamiento.
- Unos 40 insumos con precios de compra realistas de Chiclayo (papa, pollo, carne molida, pan de hamburguesa, queso, tocino, lechuga, tomate, cebolla, limón, aceite, salsas, gaseosas, chicha, empaques, etc.) y sus rendimientos.
- Unas 6 sub-recetas (salsa de la casa, cremas, chicha preparada, aderezo, etc.).
- Unos 25 productos: hamburguesas, salchipapas, alitas, broaster, combos, bebidas y un postre, con modificadores (extra queso, sin cebolla, término) y precios distintos en salón, PedidosYa y Rappi.
- Usuarios de ejemplo: un admin, un cajero, dos mozos y cocina, cada uno con su PIN, más soporte de Luvio.

3.6 Pruebas del Bloque B (deben pasar)
- Cálculos SQL y TypeScript dan el mismo resultado al céntimo en todos los productos de ejemplo.
- Cambiar el costo de un insumo actualiza el costo y el food cost de todos los productos que lo usan, directa o indirectamente (a través de sub-recetas).
- Una sub-receta con ciclo se rechaza con un mensaje claro.
- El archivo con errores muestra todos sus errores; el correcto se importa; reimportarlo no duplica nada.
- Un cambio de precio queda en la bitácora con el antes y el después.

====================================================================
BLOQUE 4 · REVISIÓN Y AUDITORÍA 25 %
====================================================================
- Corre todas las pruebas (Vitest y Playwright) y deja todo en verde.
- Recorre como admin, cajero y mozo todas las pantallas construidas, con capturas en 1440, 1024 y 390 px. Corrige lo que se vea mal.
- break-ui en Costeo, Insumos, Carta e Importación.
- Escribe en AUDITORIA.md la auditoría del 25 % de la Fase 1, revisando bajo dos miradas a la vez (ingeniero de software y administrador de restaurante): qué funciona, qué riesgos ves, qué del documento técnico no quedó claro o conviene cambiar antes del siguiente prompt (ventas, mostrador, caja y comandas impresas).
- Actualiza RESUMEN.md y PENDIENTES.md.

====================================================================
BLOQUE 5 · PUBLICACIÓN (aquí sí me pides, en UN solo mensaje)
====================================================================
- Si trabajaste con Supabase local, pídeme autorizar npx supabase login y crea el proyecto "luvio-restaurantes" en luviostudio-org (si el plan gratis no lo permite, dime las opciones y espera). Aplica las migraciones y el seed de ejemplo en el proyecto en la nube.
- Crea el repositorio PRIVADO de GitHub "sistema-restaurantes" y sube el código, revisando antes que no haya ningún secreto.
- Publica una versión de prueba en Vercel conectada al proyecto de Supabase, con las variables de entorno cargadas solo en Vercel.
- Crea los usuarios de ejemplo con contraseñas aleatorias que me muestras una sola vez y guardas en CREDENCIALES-TEMPORALES.txt (en .gitignore).
- Dime en un mensaje corto: el enlace de prueba, qué funcionó, qué no y qué necesitas de mí para el siguiente prompt.

====================================================================
NO HAGAS EN ESTE PROMPT
====================================================================
Ventas, mesas en operación, mostrador, caja, comandas e impresión, inventario y compras, gastos y resultados, asistente de IA, Telegram, Google Drive, facturación electrónica ni integraciones con PedidosYa, Rappi o Yape. El modelo de datos de este prompt debe quedar listo para todo eso según el documento técnico, sin construirlo todavía.
