/**
 * Definición declarativa de las tablas de configuración editables desde la app.
 * El servidor solo acepta los campos listados aquí (lista blanca) y RLS decide quién puede.
 */
export type TipoCampo = "texto" | "numero" | "entero" | "pct" | "dinero" | "bool" | "opcion" | "fecha" | "hora" | "ref";

export interface DefCampo {
  campo: string;
  etiqueta: string;
  tipo: TipoCampo;
  ayuda?: string;
  requerido?: boolean;
  min?: number;
  max?: number;
  opciones?: { valor: string; texto: string }[];
  /** Para tipo "ref": tabla y columna a mostrar. */
  ref?: { tabla: string; texto: string; filtro?: string };
  soloCrear?: boolean;
  enLista?: boolean;
  ancho?: "corto" | "medio" | "largo";
}

export interface DefTabla {
  tabla: string;
  titulo: string;
  singular: string;
  descripcion: string;
  campos: DefCampo[];
  orden: string;
  crear: boolean;
  columnaNombre: string;
}

export const OPCIONES_CANAL = [
  { valor: "salon", texto: "Salón" },
  { valor: "mostrador", texto: "Mostrador" },
  { valor: "para_llevar", texto: "Para llevar" },
  { valor: "delivery_propio", texto: "Delivery propio" },
  { valor: "pedidosya", texto: "PedidosYa" },
  { valor: "rappi", texto: "Rappi" },
];

export const OPCIONES_MEDIO = [
  { valor: "efectivo", texto: "Efectivo" },
  { valor: "yape", texto: "Yape" },
  { valor: "plin", texto: "Plin" },
  { valor: "tarjeta", texto: "Tarjeta" },
  { valor: "transferencia", texto: "Transferencia" },
  { valor: "liquidacion_app", texto: "Liquidación de app" },
];

export const OPCIONES_MOTIVO = [
  { valor: "anulacion", texto: "Anulación" },
  { valor: "merma", texto: "Merma" },
  { valor: "cortesia", texto: "Cortesía" },
  { valor: "descuento", texto: "Descuento" },
  { valor: "ajuste", texto: "Ajuste de inventario" },
];

export const OPCIONES_MOMENTO = [
  { valor: "apertura", texto: "Apertura" },
  { valor: "cierre", texto: "Cierre" },
];

export const OPCIONES_AREA = [
  { valor: "cocina", texto: "Cocina" },
  { valor: "barra", texto: "Barra" },
  { valor: "salon", texto: "Salón" },
  { valor: "banos", texto: "Baños" },
  { valor: "caja", texto: "Caja" },
  { valor: "almacen", texto: "Almacén" },
];

export const TABLAS: Record<string, DefTabla> = {
  tareas: {
    tabla: "tareas",
    titulo: "Tareas de apertura y cierre",
    singular: "tarea",
    descripcion: "Lo que se revisa todos los días al abrir y al cerrar. En \"Cómo se hace\" escribe el estándar, así todos lo hacen igual.",
    orden: "momento, area, orden, texto",
    crear: true,
    columnaNombre: "texto",
    campos: [
      { campo: "momento", etiqueta: "Cuándo", tipo: "opcion", opciones: OPCIONES_MOMENTO, requerido: true, enLista: true, ancho: "corto" },
      { campo: "area", etiqueta: "Área", tipo: "opcion", opciones: OPCIONES_AREA, requerido: true, enLista: true, ancho: "corto" },
      { campo: "texto", etiqueta: "Tarea", tipo: "texto", requerido: true, ayuda: "Corta. Ej.: Baños limpios y con insumos", enLista: true, ancho: "largo" },
      { campo: "estandar", etiqueta: "Cómo se hace", tipo: "texto", ayuda: "El estándar del local. Ej.: Espejo sin manchas, piso seco, papel y jabón llenos.", ancho: "largo" },
      { campo: "orden", etiqueta: "Orden", tipo: "entero", min: 0, max: 999, ayuda: "Posición dentro del área.", ancho: "corto" },
    ],
  },
  tasas_impuesto: {
    tabla: "tasas_impuesto",
    titulo: "Tasas de impuesto",
    singular: "tasa",
    descripcion:
      "IGV e IPM que se descuentan del precio de venta para calcular tu ganancia real. Cada tasa rige desde una fecha. Ej.: 2026 con IGV 8 % + IPM 2.5 % para MYPE de restaurantes.",
    orden: "vigente_desde desc",
    crear: true,
    columnaNombre: "nombre",
    campos: [
      { campo: "nombre", etiqueta: "Nombre", tipo: "texto", requerido: true, ayuda: "Para reconocerla. Ej.: Régimen MYPE 2026", enLista: true, ancho: "largo" },
      { campo: "tasa_igv", etiqueta: "IGV", tipo: "pct", requerido: true, min: 0, max: 100, ayuda: "Porcentaje de IGV. Pon 0 si no aplica.", enLista: true, ancho: "corto" },
      { campo: "tasa_ipm", etiqueta: "IPM", tipo: "pct", requerido: true, min: 0, max: 100, ayuda: "Impuesto de Promoción Municipal. Ej.: 2.5", enLista: true, ancho: "corto" },
      { campo: "vigente_desde", etiqueta: "Rige desde", tipo: "fecha", requerido: true, ayuda: "Primer día en que se aplica.", enLista: true, ancho: "medio" },
      { campo: "vigente_hasta", etiqueta: "Rige hasta", tipo: "fecha", ayuda: "Déjalo vacío si no tiene fecha de fin.", enLista: true, ancho: "medio" },
      { campo: "por_confirmar", etiqueta: "Por confirmar con el contador", tipo: "bool", ayuda: "Mientras esté marcado, verás el aviso \"Confirma esta tasa con tu contador\".", enLista: true },
    ],
  },
  canales: {
    tabla: "canales",
    titulo: "Canales de venta",
    singular: "canal",
    descripcion:
      "Por dónde vendes y cuánto te cobra cada uno. Ej.: Rappi se queda con 30 % del precio y ese dinero no entra a tu caja física.",
    orden: "orden, nombre",
    crear: true,
    columnaNombre: "nombre",
    campos: [
      { campo: "codigo", etiqueta: "Tipo de canal", tipo: "opcion", opciones: OPCIONES_CANAL, requerido: true, soloCrear: true, ayuda: "No se puede cambiar después.", ancho: "medio" },
      { campo: "nombre", etiqueta: "Nombre", tipo: "texto", requerido: true, ayuda: "Como lo llaman en el local. Ej.: Salón", enLista: true, ancho: "medio" },
      { campo: "comision_pct", etiqueta: "Comisión", tipo: "pct", min: 0, max: 100, ayuda: "Porcentaje del precio que se queda la app. Ej.: 30", enLista: true, ancho: "corto" },
      { campo: "comision_fija", etiqueta: "Comisión fija", tipo: "dinero", min: 0, ayuda: "Monto fijo por pedido, si cobran uno. Ej.: S/ 1.00", enLista: true, ancho: "corto" },
      { campo: "entra_a_caja_fisica", etiqueta: "El dinero entra a la caja del local", tipo: "bool", ayuda: "Desmárcalo para PedidosYa y Rappi: te pagan por liquidación.", enLista: true },
      { campo: "medio_pago_referencia_id", etiqueta: "Medio de pago para el margen", tipo: "ref", ref: { tabla: "medios_pago", texto: "nombre" }, ayuda: "Su comisión se resta al calcular el margen. Ej.: Efectivo en salón.", ancho: "medio" },
      { campo: "por_confirmar", etiqueta: "Comisión por confirmar", tipo: "bool", ayuda: "Márcalo mientras no tengas el contrato firmado.", enLista: true },
      { campo: "orden", etiqueta: "Orden", tipo: "entero", min: 0, max: 999, ayuda: "Posición en las listas. 1 va primero.", ancho: "corto" },
    ],
  },
  medios_pago: {
    tabla: "medios_pago",
    titulo: "Medios de pago",
    singular: "medio de pago",
    descripcion: "Cómo te pagan y cuánto cuesta cobrar así. Ej.: la tarjeta cobra 3.44 % y Yape pide el código de operación.",
    orden: "orden, nombre",
    crear: true,
    columnaNombre: "nombre",
    campos: [
      { campo: "codigo", etiqueta: "Tipo", tipo: "opcion", opciones: OPCIONES_MEDIO, requerido: true, soloCrear: true, ayuda: "No se puede cambiar después.", ancho: "medio" },
      { campo: "nombre", etiqueta: "Nombre", tipo: "texto", requerido: true, ayuda: "Ej.: Tarjeta (POS Niubiz)", enLista: true, ancho: "medio" },
      { campo: "comision_pct", etiqueta: "Comisión", tipo: "pct", min: 0, max: 100, ayuda: "Lo que te descuenta el banco o la app. Ej.: 3.44", enLista: true, ancho: "corto" },
      { campo: "requiere_codigo_operacion", etiqueta: "Pide código de operación", tipo: "bool", ayuda: "Para Yape y Plin: el cajero anota el número de operación.", enLista: true },
      { campo: "datos_cobro", etiqueta: "Datos para que te paguen", tipo: "texto", ayuda: "Se le muestran al cajero al cobrar. Ej.: Yape al 987 654 321 a nombre de Pollería Rosita", ancho: "largo" },
      { campo: "orden", etiqueta: "Orden", tipo: "entero", min: 0, max: 999, ayuda: "Posición en las listas.", ancho: "corto" },
    ],
  },
  estaciones: {
    tabla: "estaciones",
    titulo: "Estaciones de cocina",
    singular: "estación",
    descripcion: "Dónde se prepara cada cosa y a qué ticketera va la comanda. Ej.: Cocina caliente imprime en la ticketera de la plancha.",
    orden: "orden, nombre",
    crear: true,
    columnaNombre: "nombre",
    campos: [
      { campo: "nombre", etiqueta: "Nombre", tipo: "texto", requerido: true, ayuda: "Ej.: Bar, Cocina fría", enLista: true, ancho: "medio" },
      { campo: "ticketera_nombre", etiqueta: "Ticketera", tipo: "texto", ayuda: "Nombre de la impresora. Ej.: Epson TM-T20 cocina", enLista: true, ancho: "medio" },
      {
        campo: "ticketera_conexion",
        etiqueta: "Conexión",
        tipo: "opcion",
        opciones: [
          { valor: "red", texto: "Red (cable o wifi)" },
          { valor: "usb", texto: "USB" },
        ],
        ayuda: "Cómo se conecta la ticketera.",
        enLista: true,
        ancho: "medio",
      },
      { campo: "ticketera_ip", etiqueta: "Dirección IP", tipo: "texto", ayuda: "Solo si es por red. Ej.: 192.168.1.50:9100", ancho: "medio" },
      { campo: "orden", etiqueta: "Orden", tipo: "entero", min: 0, max: 999, ayuda: "Posición en las listas.", ancho: "corto" },
    ],
  },
  zonas: {
    tabla: "zonas",
    titulo: "Zonas",
    singular: "zona",
    descripcion: "Áreas del local donde hay mesas. Ej.: Salón y Terraza.",
    orden: "orden, nombre",
    crear: true,
    columnaNombre: "nombre",
    campos: [
      { campo: "nombre", etiqueta: "Nombre", tipo: "texto", requerido: true, ayuda: "Ej.: Segundo piso", enLista: true, ancho: "medio" },
      { campo: "orden", etiqueta: "Orden", tipo: "entero", min: 0, max: 999, ayuda: "Posición en las pestañas.", enLista: true, ancho: "corto" },
    ],
  },
  cargos_adicionales: {
    tabla: "cargos_adicionales",
    titulo: "Cargos adicionales",
    singular: "cargo",
    descripcion: "Lo que se suma a la cuenta aparte de los platos. Ej.: Movilidad S/ 5.00 para delivery o Empaque S/ 1.00 para llevar.",
    orden: "nombre",
    crear: true,
    columnaNombre: "nombre",
    campos: [
      { campo: "nombre", etiqueta: "Nombre", tipo: "texto", requerido: true, ayuda: "Ej.: Táper para llevar", enLista: true, ancho: "medio" },
      { campo: "precio_defecto", etiqueta: "Precio", tipo: "dinero", min: 0, requerido: true, ayuda: "Lo que se cobra normalmente.", enLista: true, ancho: "corto" },
      { campo: "editable", etiqueta: "El cajero puede cambiar el monto", tipo: "bool", ayuda: "Útil para movilidad, que cambia según la distancia.", enLista: true },
      { campo: "insumo_id", etiqueta: "Insumo que consume", tipo: "ref", ref: { tabla: "insumos", texto: "nombre" }, ayuda: "Opcional. Ej.: Bolsa kraft, para que su costo cuente.", ancho: "medio" },
      { campo: "cantidad_insumo", etiqueta: "Cantidad del insumo", tipo: "numero", min: 0.001, ayuda: "En la unidad de uso del insumo. Ej.: 1", ancho: "corto" },
    ],
  },
  proveedores: {
    tabla: "proveedores",
    titulo: "Proveedores",
    singular: "proveedor",
    descripcion: "A quién le compras. Ej.: Avícola San Fernando para el pollo, con su teléfono para pedir rápido.",
    orden: "nombre",
    crear: true,
    columnaNombre: "nombre",
    campos: [
      { campo: "nombre", etiqueta: "Nombre", tipo: "texto", requerido: true, ayuda: "Como lo conoces. Ej.: Mercado Moshoqueque, puesto 14", enLista: true, ancho: "largo" },
      { campo: "ruc", etiqueta: "RUC", tipo: "texto", ayuda: "11 dígitos, si te da factura.", enLista: true, ancho: "medio" },
      { campo: "telefono", etiqueta: "Teléfono o WhatsApp", tipo: "texto", ayuda: "Ej.: 987 654 321", enLista: true, ancho: "medio" },
      { campo: "notas", etiqueta: "Notas", tipo: "texto", ayuda: "Días de reparto, forma de pago, etc. Ej.: Reparte martes y viernes", enLista: true, ancho: "largo" },
    ],
  },
  motivos: {
    tabla: "motivos",
    titulo: "Motivos",
    singular: "motivo",
    descripcion: "Las razones que se eligen al anular, regalar o ajustar. Ej.: \"El cliente cambió de pedido\". Así nadie escribe lo que quiere.",
    orden: "tipo, orden, texto",
    crear: true,
    columnaNombre: "texto",
    campos: [
      { campo: "tipo", etiqueta: "Para qué se usa", tipo: "opcion", opciones: OPCIONES_MOTIVO, requerido: true, enLista: true, ayuda: "En qué momento aparece este motivo.", ancho: "medio" },
      { campo: "texto", etiqueta: "Motivo", tipo: "texto", requerido: true, ayuda: "Corto y claro. Ej.: Plato frío", enLista: true, ancho: "largo" },
      { campo: "orden", etiqueta: "Orden", tipo: "entero", min: 0, max: 999, ayuda: "Posición en la lista.", ancho: "corto" },
    ],
  },
  gastos_fijos: {
    tabla: "gastos_fijos",
    titulo: "Gastos fijos del mes",
    singular: "gasto",
    descripcion: "Lo que pagas cada mes aunque no vendas nada. Ej.: alquiler S/ 3,500.00, planilla, luz y agua. Sirve para saber cuánto necesitas vender para cubrirlos.",
    orden: "categoria, descripcion",
    crear: true,
    columnaNombre: "descripcion",
    campos: [
      {
        campo: "categoria",
        etiqueta: "Tipo",
        tipo: "opcion",
        requerido: true,
        enLista: true,
        ancho: "medio",
        opciones: [
          { valor: "alquiler", texto: "Alquiler" },
          { valor: "planilla", texto: "Planilla" },
          { valor: "servicios", texto: "Luz, agua, gas e internet" },
          { valor: "marketing", texto: "Publicidad" },
          { valor: "contador", texto: "Contador" },
          { valor: "software", texto: "Sistemas y licencias" },
          { valor: "otros", texto: "Otros" },
        ],
      },
      { campo: "descripcion", etiqueta: "Detalle", tipo: "texto", ayuda: "Ej.: Local de la avenida Balta", enLista: true, ancho: "largo" },
      { campo: "monto_mensual", etiqueta: "Monto al mes", tipo: "dinero", requerido: true, min: 0, max: 9999999, enLista: true, ancho: "corto" },
      { campo: "vigente_desde", etiqueta: "Desde", tipo: "fecha", requerido: true, ancho: "corto" },
    ],
  },
};