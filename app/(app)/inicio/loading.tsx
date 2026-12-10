import { EsqueletoPagina, EsqueletoIndicadores, EsqueletoLista } from "@/components/esqueleto";

export default function Cargando() {
  return (
    <EsqueletoPagina etiqueta="el inicio">
      <EsqueletoIndicadores />
      <EsqueletoLista filas={6} columnas={1} />
    </EsqueletoPagina>
  );
}
