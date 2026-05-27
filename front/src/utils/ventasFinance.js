/** Utilidades compartidas para ventas a crédito. */

export function sumAbonos(abonos) {
  if (!Array.isArray(abonos)) return 0;
  return abonos.reduce((s, a) => s + (Number(a.monto) || 0), 0);
}

export function getSaldo(venta) {
  const total = Number(venta.valor_total) || 0;
  return Math.max(0, total - sumAbonos(venta.abonos));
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

  return {
    id: v.id,
    cliente_id: v.cliente_id != null && v.cliente_id !== "" ? v.cliente_id : null,
    cliente: v.cliente ?? "",
    items,
    descripcion,
    valor_total: totalCalculado,
    fecha: v.fecha ?? "",
    abonos: abonosArr,
    saldo: Math.max(0, totalCalculado - sumAbonos(abonosArr)),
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
