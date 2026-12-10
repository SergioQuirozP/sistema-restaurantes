import { EsqueletoPagina, EsqueletoFiltros, EsqueletoIndicadores, EsqueletoTabla } from "@/components/esqueleto";

export default function Cargando() {
  return (
    <EsqueletoPagina etiqueta="el costeo">
      <EsqueletoIndicadores />
      <EsqueletoFiltros />
      <EsqueletoTabla />
    </EsqueletoPagina>
  );
}
