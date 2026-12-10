import Image from "next/image";

export default function LayoutAcceso({ children }: LayoutProps<"/">) {
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-6xl flex-col px-5 py-6 sm:px-8 sm:py-10">
      <div className="flex items-center gap-3">
        <Image src="/iconos/icono.svg" alt="" width={44} height={44} className="rounded-[14px]" priority />
        <div className="leading-tight">
          <p className="font-[family-name:var(--font-titulo)] text-[19px] font-bold tracking-[-0.02em]">Sistema Restaurantes</p>
          <p className="text-[14px] text-tinta-2">por Luvio Studio</p>
        </div>
      </div>
      <main className="flex flex-1 flex-col justify-center py-8">{children}</main>
    </div>
  );
}
