import { requerirOperador } from "@/lib/auth/contexto";
import { puede } from "@/lib/auth/permisos";
import { crearLibro } from "@/lib/excel/escribir";

export async function GET() {
  const ctx = await requerirOperador();
  if (!puede(ctx.operador.rol, "cambiar_carta")) return new Response("No tienes permiso.", { status: 403 });
  const archivo = await crearLibro();
  return new Response(new Uint8Array(archivo), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": 'attachment; filename="plantilla-luvio.xlsx"',
      "Cache-Control": "no-store",
    },
  });
}
