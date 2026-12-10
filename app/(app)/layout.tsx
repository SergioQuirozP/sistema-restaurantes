import { requerirOperador, MINUTOS_INACTIVIDAD } from "@/lib/auth/contexto";
import { menuPara } from "@/lib/navegacion";
import { MenuLateral } from "@/components/menu-lateral";
import { GuardiaInactividad } from "@/components/guardia-inactividad";

export default async function LayoutApp({ children }: LayoutProps<"/">) {
  const { restaurante, operador } = await requerirOperador();
  return (
    <div className="mx-auto flex w-full max-w-[1500px] flex-col gap-4 p-3 sm:p-4 lg:flex-row lg:gap-6">
      <MenuLateral
        items={menuPara(operador.rol)}
        restaurante={restaurante.nombre}
        esEjemplo={restaurante.es_ejemplo}
        operador={{ nombre: operador.nombre, rol: operador.rol, avatar: operador.avatar }}
      />
      <main id="contenido" className="min-w-0 flex-1 px-1 pt-4 pb-16 sm:px-3 lg:pt-8">
        {children}
      </main>
      <GuardiaInactividad minutos={MINUTOS_INACTIVIDAD} />
    </div>
  );
}
