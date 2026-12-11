export interface MedioResumen {
  codigo: string;
  nombre: string;
  esperado: string | number;
  ventas: string | number;
  contado: string | number | null;
}
export interface ResumenTurno {
  turno_id: string;
  estado: "abierto" | "cerrado";
  dia_operacion: string;
  abierto_por: string;
  abierto_en: string;
  cerrado_por: string | null;
  cerrado_en: string | null;
  monto_inicial: string | number;
  ingresos: string | number;
  egresos: string | number;
  ventas: string | number;
  pedidos: number;
  anulados: number;
  medios: MedioResumen[];
  movimientos: { tipo: "ingreso" | "egreso"; monto: string | number; motivo: string; por: string; en: string }[];
}