import { EsqueletoPagina, EsqueletoFormulario, EsqueletoPestanas } from "@/components/esqueleto";

export default function Cargando() {
  return (
    <EsqueletoPagina etiqueta="la configuración">
      <EsqueletoPestanas />
      <EsqueletoFormulario />
    </EsqueletoPagina>
  );
}
