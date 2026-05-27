import { getSaldo, formatMoney } from "./ventasFinance";

/** Normaliza el teléfono colombiano a formato wa.me (con código país 57). */
export function buildWaPhone(raw) {
  if (!raw) return null;
  const digits = String(raw).replace(/\D/g, "");
  if (!digits) return null;
  if (digits.startsWith("57") && digits.length >= 12) return digits;
  if (digits.length === 10) return `57${digits}`;
  return digits;
}

/** Construye el mensaje de cobro para WhatsApp. */
export function buildResumenDeudaMessage(cliente, ventas) {
  const deuda = ventas.reduce((s, v) => s + getSaldo(v), 0);
  const pendientes = ventas.filter((v) => getSaldo(v) > 0);
  const fecha = new Date().toLocaleDateString("es-CO", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  });

  const lineas = [
    `Hola ${cliente.nombre?.split(" ")[0] || cliente.nombre || ""} 👋`,
    "",
    `Te escribimos de *SurtiHogar* con el resumen de tu cuenta al ${fecha}:`,
    "",
    `💰 *Saldo pendiente:* ${formatMoney(deuda)}`,
    `🧾 *Ventas pendientes:* ${pendientes.length}`,
    "",
  ];

  if (pendientes.length > 0) {
    lineas.push("*Detalle:*");
    pendientes
      .slice()
      .sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)))
      .forEach((v) => {
        lineas.push(
          `• ${v.fecha || "—"} · ${v.descripcion || "venta"} — ${formatMoney(getSaldo(v))}`,
        );
      });
    lineas.push("");
  }
  lineas.push("Cualquier abono nos ayuda. ¡Gracias por tu compra! 🙌");

  return lineas.join("\n");
}

/** Abre WhatsApp Web/App con el mensaje pre-cargado. */
export function abrirWhatsappCobro(cliente, ventas) {
  const phone = buildWaPhone(cliente.telefono);
  if (!phone) {
    return { ok: false, error: "Este cliente no tiene teléfono registrado." };
  }
  const msg = buildResumenDeudaMessage(cliente, ventas);
  const url = `https://wa.me/${phone}?text=${encodeURIComponent(msg)}`;
  window.open(url, "_blank", "noopener,noreferrer");
  return { ok: true };
}
