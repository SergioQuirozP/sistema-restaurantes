import { EsqueletoPagina, EsqueletoLista } from "@/components/esqueleto";

export default function Cargando() {
  return (
    <EsqueletoPagina etiqueta="la pantalla">
      <EsqueletoLista filas={6} />
    </EsqueletoPagina>
  );
}
