import { EsqueletoPagina, EsqueletoLista } from "@/components/esqueleto";

export default function Cargando() {
  return (
    <EsqueletoPagina etiqueta="los proveedores">
      <EsqueletoLista filas={6} columnas={1} />
    </EsqueletoPagina>
  );
}
