import { Pestanas } from "@/components/pestanas";

export function PestanasInicio({ activa }: { activa: "resumen" | "analisis" }) {
  return (
    <Pestanas
      etiqueta="Secciones del inicio"
      activa={activa}
      items={[
        { id: "resumen", texto: "Resumen", href: "/inicio" },
        { id: "analisis", texto: "Análisis del negocio", href: "/inicio/analisis" },
      ]}
    />
  );
}
