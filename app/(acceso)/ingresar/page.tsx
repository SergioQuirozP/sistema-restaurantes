import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { leerDispositivo } from "@/lib/auth/contexto";
import FormIngreso from "./form-ingreso";

export const metadata: Metadata = { title: "Ingresar" };

export default async function PaginaIngresar({ searchParams }: PageProps<"/ingresar">) {
  const sp = await searchParams;
  const disp = await leerDispositivo();
  if (disp && !sp.sin) redirect("/quien-eres");
  return (
    <div className="grid items-center gap-10 lg:grid-cols-[1.1fr_1fr] lg:gap-16">
      <div className="entrada max-w-xl">
        <h1 className="text-[44px] leading-[1.02] font-bold tracking-[-0.035em] sm:text-[60px]">Tu restaurante, en orden</h1>
        <p className="mt-5 text-[19px] leading-relaxed text-tinta-2">
          Ingresa con el correo del local <span className="resaltado font-semibold">una sola vez en este equipo</span>. Después, cada
          persona entra con su PIN de 4 dígitos. Ej.: la tablet de caja queda abierta y el mozo solo toca su foto.
        </p>
      </div>
      <div className="entrada-2 vidrio-fuerte w-full max-w-md rounded-[32px] p-6 sm:p-8 lg:justify-self-end">
        {sp.sin ? (
          <p role="alert" className="mb-5 rounded-[18px] bg-atento-suave px-4 py-3 font-medium text-atento">
            Este correo no tiene ningún restaurante activo. Pídele acceso al admin.
          </p>
        ) : null}
        <FormIngreso />
      </div>
    </div>
  );
}
