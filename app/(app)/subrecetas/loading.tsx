import { EsqueletoPagina, EsqueletoLista } from "@/components/esqueleto";

export default function Cargando() {
  return (
    <EsqueletoPagina etiqueta="las sub-recetas">
      <EsqueletoLista filas={6} columnas={3} />
    </EsqueletoPagina>
  );
}
