import { requerirOperador, MINUTOS_INACTIVIDAD } from "@/lib/auth/contexto";
import { menuPara } from "@/lib/navegacion";
import { puedeVerCosteo } from "@/lib/auth/permisos";
import { hayDatosEjemplo } from "@/lib/datos/cache";
import { BarraSuperior, MenuLateral } from "@/components/menu-lateral";
import { BarraEjemplo } from "@/components/barra-ejemplo";
import { GuardiaInactividad } from "@/components/guardia-inactividad";
import { ContenidoPrincipal } from "@/components/contenido";

const FECHA = new Intl.DateTimeFormat("es-PE", { weekday: "long", day: "numeric", month: "long", timeZone: "America/Lima" });

export default async function LayoutApp({ children }: LayoutProps<"/">) {
  const { restaurante, operador } = await requerirOperador();
  const esAdmin = puedeVerCosteo(operador.rol);
  const ejemplos = esAdmin ? await hayDatosEjemplo(operador.userId, restaurante.id) : null;
  const datosOperador = { nombre: operador.nombre, rol: operador.rol, avatar: operador.avatar };
  return (
    <div className="flex min-h-dvh flex-col lg:flex-row lg:bg-[linear-gradient(to_right,#fff_250px,transparent_250px)]">
      <MenuLateral items={menuPara(operador.rol)} restaurante={restaurante.nombre} operador={datosOperador} />
      <div className="flex min-w-0 flex-1 flex-col">
        <BarraSuperior restaurante={restaurante.nombre} fecha={FECHA.format(new Date())} operador={datosOperador} />
        <ContenidoPrincipal>
          {ejemplos?.hay && <BarraEjemplo puedeBorrar={esAdmin} simulando={ejemplos.simulando} />}
          {children}
        </ContenidoPrincipal>
      </div>
      <GuardiaInactividad minutos={MINUTOS_INACTIVIDAD} />
    </div>
  );
}
