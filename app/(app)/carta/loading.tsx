import { EsqueletoPagina, EsqueletoFiltros, EsqueletoLista } from "@/components/esqueleto";

export default function Cargando() {
  return (
    <EsqueletoPagina etiqueta="la carta">
      <EsqueletoFiltros />
      <EsqueletoLista filas={10} />
    </EsqueletoPagina>
  );
}
