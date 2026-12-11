import { redirect } from "next/navigation";

/** El costeo ahora vive dentro de Carta y Costos. */
export default function Costeo() {
  redirect("/carta");
}