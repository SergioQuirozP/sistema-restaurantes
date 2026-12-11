/** Enlaces a WhatsApp (wa.me). Sin teléfono, WhatsApp deja elegir a quién enviarlo. */
export function telefonoWhatsApp(telefono: string | null | undefined): string | null {
  const d = String(telefono ?? "").replace(/\D/g, "");
  if (!d) return null;
  if (d.length === 9 && d.startsWith("9")) return `51${d}`; // celular peruano sin código de país
  if (d.length >= 10 && d.length <= 15) return d;
  return null;
}

export function enlaceWhatsApp(texto: string, telefono?: string | null): string {
  const n = telefonoWhatsApp(telefono);
  return `https://wa.me/${n ?? ""}?text=${encodeURIComponent(texto)}`;
}