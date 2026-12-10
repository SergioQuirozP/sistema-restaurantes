import { EsqueletoPagina, EsqueletoFiltros, EsqueletoLista } from "@/components/esqueleto";

export default function Cargando() {
  return (
    <EsqueletoPagina etiqueta="la bitácora">
      <EsqueletoFiltros />
      <EsqueletoLista filas={10} columnas={1} />
    </EsqueletoPagina>
  );
}
