import { requerirOperador, MINUTOS_INACTIVIDAD } from "@/lib/auth/contexto";
import { menuPara } from "@/lib/navegacion";
import { puedeVerCosteo } from "@/lib/auth/permisos";
import { hayDatosEjemplo } from "@/lib/datos/cache";
import { MenuLateral } from "@/components/menu-lateral";
import { BarraEjemplo } from "@/components/barra-ejemplo";
import { GuardiaInactividad } from "@/components/guardia-inactividad";

export default async function LayoutApp({ children }: LayoutProps<"/">) {
  const { restaurante, operador } = await requerirOperador();
  const esAdmin = puedeVerCosteo(operador.rol);
  const conEjemplos = esAdmin && (await hayDatosEjemplo(operador.userId, restaurante.id));
  return (
    <div className="mx-auto flex w-full max-w-[1500px] flex-col gap-4 p-3 sm:p-4 lg:flex-row lg:gap-6">
      <MenuLateral
        items={menuPara(operador.rol)}
        restaurante={restaurante.nombre}
        operador={{ nombre: operador.nombre, rol: operador.rol, avatar: operador.avatar }}
      />
      <main id="contenido" className="min-w-0 flex-1 px-1 pt-4 pb-16 sm:px-3 lg:pt-8">
        {conEjemplos && <BarraEjemplo puedeBorrar={esAdmin} />}
        {children}
      </main>
      <GuardiaInactividad minutos={MINUTOS_INACTIVIDAD} />
    </div>
  );
}
