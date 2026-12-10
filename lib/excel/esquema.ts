/** Formato de la plantilla de Luvio. Lo usan la plantilla, la importación y la exportación. */

export interface Columna {
  clave: string;
  titulo: string;
  ayuda: string;
  ejemplo: string;
  ancho: number;
  obligatoria?: boolean;
  lista?: string[]; // valores permitidos (se arma una lista desplegable)
}

export interface Hoja {
  nombre: string;
  descripcion: string;
  columnas: Columna[];
}

export const UNIDADES = ["g", "kg", "oz", "ml", "l", "und"] as const;
export const SI_NO = ["Sí", "No"];
export const TIPOS_PRODUCTO = ["plato", "bebida", "combo", "menu"];
export const FORMAS_MESA = ["cuadrada", "redonda"];
export const CATEGORIAS_GASTO = ["alquiler", "planilla", "servicios", "marketing", "contador", "software", "otros"];

export const HOJAS: Hoja[] = [
  {
    nombre: "Insumos",
    descripcion: "Todo lo que compras. Una fila por insumo.",
    columnas: [
      { clave: "nombre", titulo: "Nombre", ayuda: "Como lo compras.", ejemplo: "Papa amarilla", ancho: 30, obligatoria: true },
      { clave: "categoria", titulo: "Categoría", ayuda: "Para ordenar la lista.", ejemplo: "Verduras", ancho: 18, obligatoria: true },
      { clave: "unidad_compra", titulo: "Unidad de compra", ayuda: "g, kg, oz, ml, l o und.", ejemplo: "kg", ancho: 12, obligatoria: true, lista: [...UNIDADES] },
      { clave: "cantidad_compra", titulo: "Cantidad que compras", ayuda: "Cuánto trae lo que compras.", ejemplo: "25", ancho: 12, obligatoria: true },
      { clave: "precio_compra", titulo: "Precio de compra (S/)", ayuda: "Lo que pagas por esa cantidad.", ejemplo: "45.00", ancho: 14, obligatoria: true },
      { clave: "precio_incluye_igv", titulo: "Precio incluye IGV", ayuda: "Sí o No. Si lo dejas vacío, se toma Sí.", ejemplo: "Sí", ancho: 10, lista: SI_NO },
      { clave: "unidad_uso", titulo: "Unidad de uso", ayuda: "La que usas en las recetas.", ejemplo: "g", ancho: 10, obligatoria: true, lista: [...UNIDADES] },
      {
        clave: "factor_conversion",
        titulo: "Equivalencia",
        ayuda: "Cuántas unidades de uso trae 1 unidad de compra. Solo si son de distinto tipo (ej.: 1 und de pollo = 1800 g). Si no, déjalo vacío.",
        ejemplo: "",
        ancho: 12,
      },
      { clave: "rendimiento_pct", titulo: "Rendimiento %", ayuda: "Lo que aprovechas después de pelar o limpiar. Vacío = 100.", ejemplo: "80", ancho: 12 },
      { clave: "proveedor", titulo: "Proveedor", ayuda: "Opcional. Si no existe, se crea.", ejemplo: "Mercado Moshoqueque", ancho: 24 },
      { clave: "stock_minimo", titulo: "Stock mínimo", ayuda: "En la unidad de uso. Opcional.", ejemplo: "5000", ancho: 12 },
      { clave: "perecible", titulo: "Perecible", ayuda: "Sí o No. Vacío = No.", ejemplo: "Sí", ancho: 10, lista: SI_NO },
    ],
  },
  {
    nombre: "Subrecetas",
    descripcion: "Preparaciones base. Una fila por ingrediente; repite el nombre de la sub-receta en cada fila.",
    columnas: [
      { clave: "subreceta", titulo: "Sub-receta", ayuda: "Nombre de la preparación.", ejemplo: "Salsa de la casa", ancho: 26, obligatoria: true },
      { clave: "rinde", titulo: "Rinde", ayuda: "Cuánto sale en total. Basta en la primera fila.", ejemplo: "1000", ancho: 10 },
      { clave: "unidad_rinde", titulo: "Unidad que rinde", ayuda: "g, kg, ml, l o und.", ejemplo: "g", ancho: 12, lista: [...UNIDADES] },
      { clave: "componente", titulo: "Ingrediente", ayuda: "Un insumo u otra sub-receta.", ejemplo: "Mayonesa (balde)", ancho: 26, obligatoria: true },
      { clave: "cantidad", titulo: "Cantidad", ayuda: "Hasta 3 decimales.", ejemplo: "800", ancho: 10, obligatoria: true },
      { clave: "unidad", titulo: "Unidad", ayuda: "g, kg, oz, ml, l o und.", ejemplo: "g", ancho: 10, obligatoria: true, lista: [...UNIDADES] },
    ],
  },
  {
    nombre: "Productos",
    descripcion: "Lo que vendes. Una fila por producto.",
    columnas: [
      { clave: "nombre", titulo: "Nombre", ayuda: "Como aparece en la carta.", ejemplo: "Hamburguesa clásica", ancho: 30, obligatoria: true },
      { clave: "categoria", titulo: "Categoría", ayuda: "Si no existe, se crea.", ejemplo: "Hamburguesas", ancho: 18, obligatoria: true },
      { clave: "tipo", titulo: "Tipo", ayuda: "plato, bebida, combo o menu.", ejemplo: "plato", ancho: 10, obligatoria: true, lista: TIPOS_PRODUCTO },
      { clave: "estacion", titulo: "Estación", ayuda: "Dónde se prepara. Debe existir en Configuración. Opcional.", ejemplo: "Plancha", ancho: 14 },
      { clave: "descripcion", titulo: "Descripción", ayuda: "Opcional.", ejemplo: "Con papas y ensalada", ancho: 30 },
    ],
  },
  {
    nombre: "Recetas",
    descripcion: "Qué lleva cada producto. Una fila por ingrediente. En un combo, el ingrediente puede ser otro producto.",
    columnas: [
      { clave: "producto", titulo: "Producto", ayuda: "Nombre del producto.", ejemplo: "Hamburguesa clásica", ancho: 30, obligatoria: true },
      { clave: "componente", titulo: "Ingrediente", ayuda: "Un insumo, una sub-receta o (en combos) un producto.", ejemplo: "Carne molida especial", ancho: 28, obligatoria: true },
      { clave: "cantidad", titulo: "Cantidad", ayuda: "Hasta 3 decimales.", ejemplo: "120", ancho: 10, obligatoria: true },
      { clave: "unidad", titulo: "Unidad", ayuda: "g, kg, oz, ml, l o und.", ejemplo: "g", ancho: 10, obligatoria: true, lista: [...UNIDADES] },
    ],
  },
  {
    nombre: "Precios por canal",
    descripcion: "A cuánto vendes cada producto en cada canal, con IGV.",
    columnas: [
      { clave: "producto", titulo: "Producto", ayuda: "Nombre del producto.", ejemplo: "Hamburguesa clásica", ancho: 30, obligatoria: true },
      { clave: "canal", titulo: "Canal", ayuda: "Salón, Mostrador, Para llevar, Delivery propio, PedidosYa o Rappi.", ejemplo: "Rappi", ancho: 18, obligatoria: true },
      { clave: "precio", titulo: "Precio (S/)", ayuda: "Lo que paga el cliente.", ejemplo: "18.90", ancho: 12, obligatoria: true },
    ],
  },
  {
    nombre: "Modificadores",
    descripcion: "Extras y opciones. Una fila por opción; repite el grupo en cada fila.",
    columnas: [
      { clave: "grupo", titulo: "Grupo", ayuda: "Ej.: Cremas, Término de la carne.", ejemplo: "Cremas", ancho: 20, obligatoria: true },
      { clave: "minimo", titulo: "Mínimo", ayuda: "Cuántas debe elegir como mínimo. Vacío = 0.", ejemplo: "0", ancho: 9 },
      { clave: "maximo", titulo: "Máximo", ayuda: "Cuántas puede elegir. Vacío = 1.", ejemplo: "2", ancho: 9 },
      { clave: "opcion", titulo: "Opción", ayuda: "Nombre de la opción.", ejemplo: "Crema de ají extra", ancho: 24, obligatoria: true },
      { clave: "precio_extra", titulo: "Precio extra (S/)", ayuda: "Vacío = 0.", ejemplo: "0.50", ancho: 12 },
      { clave: "productos", titulo: "Productos", ayuda: "En qué productos aparece, separados por punto y coma. Basta en la primera fila del grupo.", ejemplo: "Hamburguesa clásica; Cheeseburger", ancho: 40 },
    ],
  },
  {
    nombre: "Mesas",
    descripcion: "Zonas y mesas del salón. Una fila por mesa.",
    columnas: [
      { clave: "zona", titulo: "Zona", ayuda: "Si no existe, se crea.", ejemplo: "Salón principal", ancho: 20, obligatoria: true },
      { clave: "mesa", titulo: "Mesa", ayuda: "Número o nombre corto.", ejemplo: "1", ancho: 8, obligatoria: true },
      { clave: "personas", titulo: "Personas", ayuda: "Vacío = 4.", ejemplo: "4", ancho: 10 },
      { clave: "forma", titulo: "Forma", ayuda: "cuadrada o redonda. Vacío = cuadrada.", ejemplo: "cuadrada", ancho: 11, lista: FORMAS_MESA },
    ],
  },
  {
    nombre: "Gastos fijos",
    descripcion: "Lo que pagas cada mes sí o sí.",
    columnas: [
      { clave: "categoria", titulo: "Categoría", ayuda: CATEGORIAS_GASTO.join(", ") + ".", ejemplo: "alquiler", ancho: 14, obligatoria: true, lista: CATEGORIAS_GASTO },
      { clave: "descripcion", titulo: "Descripción", ayuda: "Ej.: Alquiler del local.", ejemplo: "Alquiler del local", ancho: 30, obligatoria: true },
      { clave: "monto", titulo: "Monto mensual (S/)", ayuda: "Lo que pagas al mes.", ejemplo: "2500.00", ancho: 14, obligatoria: true },
    ],
  },
];

export const HOJA = Object.fromEntries(HOJAS.map((h) => [h.nombre, h])) as Record<string, Hoja>;

/** Igual que public.normalizar() en la base. */
export function normalizar(t: string): string {
  const desde = "áéíóúüàèìòùäëïöâêîôû";
  const hacia = "aeiouuaeiouaeioaeiou";
  let s = (t ?? "").toLowerCase();
  s = [...s].map((ch) => {
    const i = desde.indexOf(ch);
    return i >= 0 ? hacia[i] : ch;
  }).join("");
  return s.trim().replace(/\s+/g, " ");
}
