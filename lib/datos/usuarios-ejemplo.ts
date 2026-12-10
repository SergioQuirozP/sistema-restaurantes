/** Cuentas de ejemplo. Las contraseñas se generan al azar en cada siembra y se guardan
 * solo en CREDENCIALES-TEMPORALES.txt (ignorado por git). Los PIN son de ejemplo. */
export const RESTAURANTE_DEMO = "11111111-1111-4111-8111-111111111111";
export const RESTAURANTE_DEMO_2 = "22222222-2222-4222-8222-222222222222";

export interface UsuarioEjemplo {
  clave: string;
  email: string;
  nombre: string;
  rol: "admin" | "cajero" | "mozo" | "cocina" | "soporte";
  pin: string;
}

export const USUARIOS_EJEMPLO: UsuarioEjemplo[] = [
  { clave: "admin", email: "admin@restaurante-demo.test", nombre: "Rosa Chávez", rol: "admin", pin: "1111" },
  { clave: "cajero", email: "cajero@restaurante-demo.test", nombre: "Luis Vílchez", rol: "cajero", pin: "2222" },
  { clave: "mozo1", email: "mozo1@restaurante-demo.test", nombre: "Ana Sandoval", rol: "mozo", pin: "3333" },
  { clave: "mozo2", email: "mozo2@restaurante-demo.test", nombre: "Jorge Puicón", rol: "mozo", pin: "4444" },
  { clave: "cocina", email: "cocina@restaurante-demo.test", nombre: "Carmen Llontop", rol: "cocina", pin: "5555" },
  { clave: "soporte", email: "soporte@luvio.test", nombre: "Soporte Luvio", rol: "soporte", pin: "9999" },
  { clave: "admin2", email: "admin@restaurante-demo2.test", nombre: "Admin Demo 2", rol: "admin", pin: "1212" },
];
