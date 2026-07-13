/** Utilidades compartidas para ventas a crédito. */

export function sumAbonos(abonos) {
  if (!Array.isArray(abonos)) return 0;
  return abonos.reduce((s, a) => s + (Number(a.monto) || 0), 0);
}

/**
 * Devuelve el saldo pendiente de una venta.
 *
 * Si `venta.saldo` viene del back (Fase 3+, calculado por el accessor que
 * conoce cuotas e intereses), lo usamos como fuente de verdad. Si no, caemos
 * al modelo antiguo: `monto_a_pagar - sum(abonos)` (que para ventas legacy
 * equivale a `valor_total - sum(abonos)` porque monto_interes_total = 0).
 */
export function getSaldo(venta) {
  if (venta?.saldo != null && venta.saldo !== "") {
    const n = Number(venta.saldo);
    if (Number.isFinite(n)) return Math.max(0, n);
  }
  const total = Number(venta?.monto_a_pagar ?? venta?.valor_total) || 0;
  return Math.max(0, total - sumAbonos(venta?.abonos));
}

/** Total derivado de los items (si existen) o el valor_total explícito. */
export function totalDesdeItems(items) {
  if (!Array.isArray(items)) return 0;
  return items.reduce(
    (s, it) => s + (Number(it.cantidad) || 0) * (Number(it.precio_unitario) || 0),
    0,
  );
}

/** Resumen legible de items (para listados y compatibilidad con descripcion libre). */
export function describirItems(items) {
  if (!Array.isArray(items) || items.length === 0) return "";
  return items
    .map((it) => {
      const cant = Number(it.cantidad) || 0;
      const nombre = it.nombre || it.descripcion || "ítem";
      return cant > 1 ? `${cant}× ${nombre}` : nombre;
    })
    .join(", ");
}

/** Normaliza un item de venta (producto del catálogo o concepto libre). */
export function normalizeItem(raw, idx = 0, ventaId = "x") {
  const tipo = raw.tipo === "libre" || !raw.producto_id ? "libre" : "producto";
  const cantidad = Math.max(1, Number(raw.cantidad) || 1);
  const precio = Math.max(0, Number(raw.precio_unitario) || 0);
  return {
    id: raw.id ?? `${ventaId}-it${idx}`,
    tipo,
    producto_id: tipo === "producto" ? (raw.producto_id != null ? String(raw.producto_id) : null) : null,
    codigo: raw.codigo ?? "",
    nombre: raw.nombre ?? raw.descripcion ?? "",
    descripcion: raw.descripcion ?? "",
    cantidad,
    precio_unitario: precio,
    subtotal: cantidad * precio,
  };
}

export function normalizeVenta(v) {
  const abonosArr = Array.isArray(v.abonos)
    ? v.abonos.map((a, idx) => ({
        id: a.id ?? `${v.id}-ab${idx}`,
        fecha: a.fecha || "",
        monto: Number(a.monto) || 0,
        registrado_por: a.registrado_por ?? null,
      }))
    : (() => {
        const monto = Number(v.abono) || 0;
        return monto > 0
          ? [{ id: `${v.id}-legacy`, fecha: v.fecha || "", monto }]
          : [];
      })();

  const items = Array.isArray(v.items)
    ? v.items.map((it, idx) => normalizeItem(it, idx, v.id))
    : [];

  // Si vienen items, el total se calcula desde ellos.
  const totalCalculado = items.length > 0 ? totalDesdeItems(items) : Number(v.valor_total) || 0;

  // La descripción "visible" se deriva de los items si existen.
  const descripcion =
    items.length > 0 ? describirItems(items) : v.descripcion ?? "";

  // Datos de Fase 3 (cuotas / financiamiento). Se conservan tal cual los devuelve
  // el back; null/0 cuando es una venta legacy sin plan de cuotas.
  const cuotas = Array.isArray(v.cuotas) ? v.cuotas : [];
  const montoInteresTotal = Number(v.monto_interes_total) || 0;
  // Si el back devuelve monto_a_pagar (con cuotas), lo usamos; si no, fallback al
  // capital calculado de items (ventas legacy donde no hay interés).
  const montoAPagar =
    v.monto_a_pagar != null && v.monto_a_pagar !== ""
      ? Number(v.monto_a_pagar)
      : totalCalculado;
  // saldo según el back si está disponible (cuotas), si no recalculamos a partir de abonos.
  const saldoDelBack = v.saldo != null && v.saldo !== "" ? Number(v.saldo) : null;
  const saldoCalculado =
    saldoDelBack != null
      ? saldoDelBack
      : Math.max(0, montoAPagar - sumAbonos(abonosArr));

  return {
    id: v.id,
    cliente_id: v.cliente_id != null && v.cliente_id !== "" ? v.cliente_id : null,
    cliente: v.cliente ?? "",
    items,
    descripcion,
    valor_total: totalCalculado,
    fecha: v.fecha ?? "",
    abonos: abonosArr,
    saldo: saldoCalculado,
    registrado_por: v.registrado_por ?? null,
    // Fase 3
    cuotas,
    numero_cuotas: v.numero_cuotas ?? null,
    tasa_interes_ea:
      v.tasa_interes_ea != null ? Number(v.tasa_interes_ea) : null,
    tasa_interes_mensual:
      v.tasa_interes_mensual != null ? Number(v.tasa_interes_mensual) : null,
    monto_interes_total: montoInteresTotal,
    monto_a_pagar: montoAPagar,
    tiene_mora: Boolean(v.tiene_mora),
    // Mora (calculada en vivo por el back).
    interes_mora: Number(v.interes_mora) || 0,
    dias_mora: Number(v.dias_mora) || 0,
    // Fase 5 (factura): si el back no incluye número, lo dejamos null para que
    // descargarFacturaVenta() detecte y llame al endpoint emitir.
    numero_factura: v.numero_factura ?? null,
    factura: v.factura ?? null,
  };
}

export function resolveClienteNombre(venta, clientes) {
  if (venta.cliente_id != null && venta.cliente_id !== "") {
    const c = clientes.find((x) => String(x.id) === String(venta.cliente_id));
    if (c) return `${c.nombre} · ${c.documento}`;
  }
  if (venta.cliente) return venta.cliente;
  return "—";
}

export function formatMoney(value) {
  const n = Number(value);
  if (Number.isNaN(n)) return "—";
  return n.toLocaleString("es-CO", {
    style: "currency",
    currency: "COP",
    maximumFractionDigits: 0,
  });
}
