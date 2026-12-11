import { requerirOperador, MINUTOS_INACTIVIDAD } from "@/lib/auth/contexto";
import { menuPara } from "@/lib/navegacion";
import { puedeVerCosteo } from "@/lib/auth/permisos";
import { hayDatosEjemplo } from "@/lib/datos/cache";
import { BarraSuperior, MenuLateral } from "@/components/menu-lateral";
import { BarraEjemplo } from "@/components/barra-ejemplo";
import { GuardiaInactividad } from "@/components/guardia-inactividad";

const FECHA = new Intl.DateTimeFormat("es-PE", { weekday: "long", day: "numeric", month: "long", timeZone: "America/Lima" });

export default async function LayoutApp({ children }: LayoutProps<"/">) {
  const { restaurante, operador } = await requerirOperador();
  const esAdmin = puedeVerCosteo(operador.rol);
  const conEjemplos = esAdmin && (await hayDatosEjemplo(operador.userId, restaurante.id));
  const datosOperador = { nombre: operador.nombre, rol: operador.rol, avatar: operador.avatar };
  return (
    <div className="flex min-h-dvh flex-col lg:flex-row lg:bg-[linear-gradient(to_right,#fff_250px,transparent_250px)]">
      <MenuLateral items={menuPara(operador.rol)} restaurante={restaurante.nombre} operador={datosOperador} />
      <div className="flex min-w-0 flex-1 flex-col">
        <BarraSuperior restaurante={restaurante.nombre} fecha={FECHA.format(new Date())} operador={datosOperador} />
        <main id="contenido" className="mx-auto w-full max-w-[1280px] min-w-0 flex-1 px-4 pt-6 pb-16 sm:px-6 lg:px-10 lg:pt-8">
          {conEjemplos && <BarraEjemplo puedeBorrar={esAdmin} />}
          {children}
        </main>
      </div>
      <GuardiaInactividad minutos={MINUTOS_INACTIVIDAD} />
    </div>
  );
}
