SISTEMA PARA RESTAURANTES · LUVIO STUDIO
PROMPT 2 DE CLAUDE CODE · BLOQUES C (VENTAS Y COCINA) Y D (CAJA)

Eres el equipo de producto, diseño e ingeniería de Luvio Studio. Ya existe la base del sistema (prompt 1: roles con PIN, configuración, bitácora, carta, costeo e importación Excel). Este prompt construye lo que el restaurante usa todos los días: tomar pedidos en mesa, mostrador, para llevar, delivery y apps; que la comanda salga sola en la ticketera de cada estación; y cobrar y cerrar la caja al céntimo. Inventario, compras, resultados, IA, Telegram y Drive vienen en prompts siguientes: no los construyas, pero deja el modelo listo para ellos.

La fuente de verdad sigue siendo docs/DOCUMENTO-TECNICO.md (secciones 3, 4, 5.3, 5.4, 6.3, 6.4, 6.5, 6.12, 6.13 y 7.2 a 7.7). Léelo de nuevo antes de empezar, junto con RESUMEN.md, PENDIENTES.md, AUDITORIA.md y DESIGN.md. Si este prompt y el documento se contradicen, manda este prompt y anota la diferencia en PENDIENTES.md.

====================================================================
UBICACIÓN Y FORMA DE TRABAJO (OBLIGATORIO)
====================================================================
- El proyecto ya existe en D:\LUVIO\sistema-restaurantes. Todo sigue en el disco D: nada se guarda en C. Antes de cada comando carga el entorno con: . D:\LUVIO\sistema-restaurantes\.tools\env.ps1
- Trabaja de forma autónoma de principio a fin. No me pidas nada antes del BLOQUE 6. Si algo depende de mí, déjalo funcionando con datos de ejemplo, anótalo en PENDIENTES.md y sigue.
- Para desarrollar y correr las pruebas usa la base local (PGlite): renombra .env.local a .env.local.off mientras trabajas y devuélvele su nombre en el BLOQUE 6. No toques el proyecto de Supabase en la nube antes del BLOQUE 6.
- Las 60 pruebas actuales deben seguir en verde al cerrar cada bloque. Haz un commit claro al terminar cada bloque.
- Mantén al día RESUMEN.md, PENDIENTES.md y AUDITORIA.md.
- Nunca escribas claves en el código, en los logs ni en el repositorio. Los archivos CREDENCIALES-TEMPORALES*.txt y .env* nunca se suben.
- Interfaz 100 % en español peruano, con "tú" (nunca "vos", "tenés", "dejá" ni formas argentinas).
- Respeta todo lo de DESIGN.md: liquid glass sobre fondo claro blanco y celeste, píldoras y tarjetas redondeadas, resaltado azul en la frase clave, cuerpo de 16 px como mínimo, cifras tabulares, botones táctiles de 48 px como mínimo, una línea que explica para qué sirve cada pantalla con un ejemplo. Aquí la velocidad manda: un mozo en hora punta debe tomar un pedido de 3 platos con modificadores en menos de 20 segundos.

====================================================================
SKILLS (CÁRGALAS CON LA HERRAMIENTA SKILL ANTES DE CADA PARTE)
====================================================================
- Tablas, funciones, triggers, RLS o migraciones: supabase y supabase-postgres-best-practices.
- Pantallas: impeccable, emil-design-eng, apple-design, ui-ux-pro-max.
- Cronómetros, tarjetas de totales y cualquier número grande: dataviz.
- Movimiento: animate y animation-performance (solo transform y opacity, respeta prefers-reduced-motion). Nada de animaciones en acciones que se repiten cientos de veces al día (agregar un ítem, teclear el PIN).
- Al cerrar cada pantalla: break-ui (mesa con 40 ítems, nota de cocina de 300 caracteres, 30 pedidos en curso, cuenta de S/ 9,999.90 dividida en 7, pagos de S/ 0.10, nombres de cliente larguísimos).
- PDF del cierre de caja: pdf.
Si alguna skill no está instalada, sigue con las demás y anótalo en PENDIENTES.md.

====================================================================
DECISIONES YA TOMADAS (no las vuelvas a discutir)
====================================================================
1. Impresión: agente de impresión local en la PC de caja (documento, sección 4). El navegador no puede hablar con la IP de la ticketera, así que la web nunca imprime directo a la ticketera. El agente es un programa Node pequeño que corre en Windows, pide los trabajos de impresión al servidor y los manda por ESC/POS a cada ticketera (red, puerto 9100; USB queda anotado para el piloto). Si el agente no está, la caja puede imprimir la precuenta y el voucher del cliente con el diálogo del navegador en formato de 80 mm, pero las comandas de cocina siempre van por el agente.
2. Una sola caja abierta por restaurante en la Fase 1. Cambio de cajero = cerrar su turno y abrir otro. Las mesas abiertas al cerrar un turno pasan al siguiente turno y el cierre lo avisa ("Quedan 3 mesas abiertas con S/ 214.50").
3. El costo y el precio se congelan en cada línea de venta al enviarla a cocina (en mostrador, al confirmar el pago). Incluye los ajustes de receta de los modificadores ("extra queso" suma su insumo; "sin cebolla" lo resta). Si mañana sube el pollo, la venta de ayer conserva su costo.
4. El descuento de stock NO se construye aquí (es el Bloque E). Deja una tabla movimientos_inventario vacía con su modelo según la sección 6.7 y un punto único en el código donde se generarán, con una prueba marcada como pendiente.
5. Sin internet (Bloque H): no construyas la cola local todavía, pero deja todo listo para ella. Los UUID se generan en el dispositivo, cada acción de venta y de pago es idempotente (reenviarla dos veces no duplica nada; pruébalo) y hay un indicador de conexión visible.
6. Comprobantes: en la Fase 1 solo se registra el tipo y número emitido en el sistema actual del cliente. No emitas nada a SUNAT.
7. La comisión del medio de pago se descuenta por venta con el medio real con que se cobró. En la mezcla de pagos mixtos se reparte en proporción al monto de cada medio.

====================================================================
BLOQUE 1 · MODELO DE VENTAS Y CAJA
====================================================================
- Migraciones nuevas (nunca edites las anteriores) con las tablas de las secciones 5.3 y 5.4: turnos_caja, cuentas, cuenta_items, cuenta_cargos, delivery_detalle, ajustes_cuenta, pagos, pago_items, comprobantes, movimientos_caja, arqueos, cierres_caja. Agrega trabajos_impresion (restaurante, estación o "caja", tipo: comanda, agregado, anular, precuenta, voucher, cierre; contenido en json, estado: pendiente, impreso, error; intentos; es_copia; creado e impreso en) y dispositivos_impresion (nombre, token guardado como hash, último contacto, activo).
- Mismas convenciones del prompt 1: uuid, numeric(12,2) para montos, numeric(12,3) para cantidades, timestamptz, nada se borra (activo o anulado), restaurante_id y RLS en todo, es_ejemplo en los datos de ejemplo.
- Número correlativo de cuenta y número de llamado del mostrador por día de operación (respeta la hora de cierre del día configurada; una venta a la 1:00 a. m. es del día anterior). Sin huecos ni duplicados aunque dos dispositivos creen pedidos al mismo tiempo: pruébalo con concurrencia.
- Toda escritura de dinero o de estado de cocina pasa por funciones en la base con validaciones (no desde el navegador directo). Matriz de permisos de la sección 3, en la base y en la interfaz.
- La bitácora del prompt 1 se extiende a ventas, ajustes, anulaciones, pagos y movimientos de caja.
- Funciones de cálculo con sus pruebas: total de cuenta, precio neto con la tasa vigente en la fecha de la venta, margen por línea con la comisión del canal y del medio real, cuadre de caja (6.12) y tiempos (6.13).

====================================================================
BLOQUE 2 · BLOQUE C DEL PLAN: VENTAS Y COCINA
====================================================================
2.1 Salón, mozo en el celular (7.2)
- Mapa de mesas por zona con estado (libre, ocupada, precuenta) y cronómetro de color según el pedido más antiguo sin entregar (verde, ámbar y rojo con los umbrales configurados).
- Abrir mesa con comensales obligatorios. Tomar pedido con buscador, categorías y botones grandes; modificadores en una hoja inferior con mínimo y máximo de cada grupo; nota para cocina por ítem. Los agotados aparecen deshabilitados.
- Enviar a cocina agrupado por estación. Lo no enviado se quita sin motivo. Lo agregado después sale como comanda "AGREGADO".
- Mover la cuenta a otra mesa, juntar mesas y transferir ítems entre cuentas, todo en la bitácora.
- Precuenta en pantalla e impresa.

2.2 Mostrador (7.2.1)
- En la caja, dos botones grandes: "Mostrador" y "Mesas" (el modo por defecto sale de la configuración).
- Pedido, "Para comer aquí" o "Para llevar", nombre opcional, cobro primero. Al confirmar el pago: número de llamado del día, voucher del cliente con el número en grande y comanda por estación con el mismo número.
- Lista "Pedidos en curso" con el tiempo de cada número y su color; "Listo" y "Entregado" en un toque.
- Toda anulación en mostrador es "después de cobrar": motivo, PIN del admin, devolución con su medio y comanda "ANULAR" si ya salió.

2.3 Para llevar y delivery propio (7.3)
- Buscar al cliente por teléfono (autocompleta nombre y dirección) o crearlo, con la casilla de consentimiento de marketing apagada por defecto (Ley 29733).
- Cargos de movilidad y empaque con monto editable; el empaque se aplica por pedido.
- Estados recibido, en cocina, listo, en camino y entregado con la hora de cada uno, repartidor y costo de movilidad pagado para que el margen del delivery sea real.

2.4 PedidosYa y Rappi manual (7.4)
- Botón del canal, número de pedido de la app obligatorio y único por canal, precio y comisión de ese canal, medio liquidacion_app que no entra a caja física.
- Pantalla "Liquidaciones de apps": pedidos del periodo, monto esperado, marcar la liquidación recibida con su monto real y señalar diferencias.

2.5 Agente de impresión (sección 4 y 7.5)
- Carpeta agente-impresion/ en el mismo repositorio: programa Node con su propio package.json y su README en lenguaje simple ("Cómo instalarlo en la PC de caja", paso a paso, con capturas).
- Se vincula una sola vez con un código de 6 dígitos que el admin genera en Configuración → Impresión; el servidor le entrega un token que se guarda hasheado. Sin claves de Supabase en el agente.
- Pide los trabajos pendientes al servidor cada segundo (o con una conexión que el servidor mantiene abierta), los imprime por ESC/POS en la ticketera de su estación y los marca como impresos. Reintenta; si la ticketera no responde o no tiene papel, el trabajo queda en error y la caja muestra la alerta con "Reimprimir".
- Formato de comanda de 80 mm: mesa o número de llamado y canal muy grandes, mozo, hora, ítems con cantidad, modificadores y notas en letra grande; etiquetas "AGREGADO", "ANULAR" y "COPIA" cuando correspondan. Precuenta, voucher del cliente y voucher interno del cierre.
- Modo simulador: un comando que levanta ticketeras falsas en el puerto 9100 de la propia PC y guarda lo que reciben como texto y como imagen en .cache/impresiones, para probar sin hardware.
- Prueba obligatoria: un pedido enviado desde el celular del mozo llega impreso a la ticketera falsa de la estación correcta en menos de 3 segundos, y los ítems de barra no salen en cocina.
- Pantalla de estado en Configuración → Impresión: agentes vinculados, último contacto, ticketeras, cola de trabajos y botón "Imprimir prueba".

2.6 Pantalla de cocina, KDS opcional (7.5)
- Una pantalla por estación o una con filtro; tarjetas en orden de llegada con mesa o canal, ítems, modificadores, notas y tiempo en grande; "En preparación" → "Listo"; el mozo y la caja ven "Listo" en menos de 2 segundos; sonido al llegar un pedido; ámbar y rojo según umbrales; botón "Agotado"; etiqueta de color por canal. Si solo hay papel, el tiempo de cocina se registra cuando el mozo marca "Entregado".

2.7 Anulaciones antes de cobrar (7.7)
- Antes de enviar: sin requisito. Enviado y no preparado: motivo. Ya preparado: motivo, la caja lo hace y queda como merma valorizada (solo el registro; el stock es del Bloque E). Todo en la bitácora y con comanda "ANULAR" a la estación.

====================================================================
BLOQUE 3 · BLOQUE D DEL PLAN: CAJA
====================================================================
- Apertura de turno con fondo inicial y conteo opcional por denominación (billetes y monedas de soles).
- Cobrar: dividir por ítems, en partes iguales o por montos libres; pago mixto; vuelto calculado; propina separada de la venta; Yape y Plin con código de operación obligatorio (nunca se acepta una captura); descuento o cortesía con motivo y PIN del admin usando el componente de autorización del prompt 1; registro del comprobante emitido en su sistema actual.
- Anular después de cobrar: solo admin, con motivo y PIN, aviso "Emite la nota de crédito en tu sistema" y devolución con su medio.
- Caja chica: egresos e ingresos con concepto y foto opcional (Supabase Storage en la nube; carpeta local en desarrollo).
- Cierre ciego (6.12): el cajero cuenta y declara el efectivo antes de ver el esperado; recién después se muestra la diferencia; observación obligatoria si hay diferencia; cada medio digital listado para marcarlo como conciliado; totales por medio y por canal; aviso de mesas abiertas.
- PDF del cierre guardado en Storage y voucher interno impreso por el agente. Telegram y Drive van en el Bloque G: deja el punto de salida listo.
- Pantalla "Turnos anteriores" para admin: cada cierre con su diferencia y su PDF.

====================================================================
BLOQUE 4 · DATOS DE EJEMPLO Y DÍA SIMULADO
====================================================================
- Amplía el seed del Restaurante Demo (es_ejemplo = true): 2 zonas y 12 mesas, estaciones cocina caliente y barra con su ticketera falsa, un turno de caja cerrado con un día completo y otro abierto con mesas en curso.
- Script npm run dia-simulado: genera un día de operación realista de Chiclayo (unas 120 cuentas entre salón, mostrador, para llevar, delivery propio, PedidosYa y Rappi; pagos en efectivo, Yape, Plin, tarjeta y mixtos; 3 descuentos, 2 cortesías, 4 anulaciones en distintos momentos, egresos de caja chica y un cierre con una diferencia de S/ 2.50).
- Prueba obligatoria: el día simulado cuadra al céntimo: total vendido, totales por medio y por canal, efectivo esperado, margen total y diferencia del cierre, comparados contra un cálculo independiente hecho en la prueba.

====================================================================
BLOQUE 5 · REVISIÓN Y AUDITORÍA 50 %
====================================================================
- Corre todas las pruebas (Vitest y Playwright) y deja todo en verde.
- Pruebas de punta a punta obligatorias: mozo abre mesa, pide, envía, agrega, cocina marca listo, caja divide y cobra mixto; mostrador cobra y entrega por número; delivery completo; pedido de Rappi con liquidación; anulación en cada uno de los cuatro momentos; cierre ciego con diferencia.
- Recorre como admin, cajero, mozo y cocina todas las pantallas nuevas, con capturas en 1440, 1024 y 390 px en docs/capturas. Corrige lo que se vea mal.
- break-ui en mapa de mesas, toma de pedido, pedidos en curso, cobro, cierre y KDS.
- Mide y anota: tiempo de registrar un cobro (meta: menos de 2 segundos), de que un pedido llegue a cocina (meta: menos de 2 segundos con conexión) y de que salga impreso (meta: menos de 3 segundos).
- Escribe en AUDITORIA.md la auditoría del 50 % con las dos miradas (ingeniero de software y administrador de restaurante): qué funciona, riesgos y qué conviene aclarar antes del Bloque E (inventario y compras).
- Actualiza RESUMEN.md y PENDIENTES.md.

====================================================================
BLOQUE 6 · PUBLICACIÓN (aquí sí me pides, en UN solo mensaje)
====================================================================
- Devuélvele su nombre a .env.local. Aplica las migraciones nuevas en el proyecto "luvio-restaurantes" de Supabase con npm run db:migrar (usa la DATABASE_URL de .env.local). No vuelvas a sembrar los datos de ejemplo de la nube sin preguntarme, porque cambia las contraseñas.
- Sube el código a GitHub (SergioQuirozP/sistema-restaurantes), revisando antes que no haya ningún secreto.
- Publica en Vercel (equipo LUVIO, proyecto sistema-restaurantes) desde una copia limpia sin .git, como dice RESUMEN.md, porque el plan gratis bloquea los despliegues de otro autor de commit.
- Prueba en https://sistema-restaurantes-silk.vercel.app un pedido de punta a punta con el agente en modo simulador apuntando a esa dirección.
- Dime en un mensaje corto: qué funcionó, qué no y qué necesito comprar o pedirle al restaurante piloto para probar con una ticketera real (marca, modelo, red o USB).

====================================================================
NO HAGAS EN ESTE PROMPT
====================================================================
Descuento de stock, compras, producción, mermas de inventario, conteos, gastos y resultados, panel del dueño, asistente de IA, reporte mensual, Telegram, Google Drive, facturación electrónica, integración automática con PedidosYa, Rappi o Yape, varias cajas simultáneas y la cola sin conexión. El modelo de este prompt debe quedar listo para todo eso según el documento técnico, sin construirlo todavía.
