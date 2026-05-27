/**
 * Operaciones de stock vinculadas a ventas.
 * Toca directamente localStorage para que cualquier vista que lea productos_data
 * después vea la cantidad actualizada.
 */

const PRODUCTS_KEY = "productos_data";

function leerProductos() {
  try {
    const raw = localStorage.getItem(PRODUCTS_KEY);
    const data = raw ? JSON.parse(raw) : [];
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

function escribirProductos(productos) {
  localStorage.setItem(PRODUCTS_KEY, JSON.stringify(productos));
}

/**
 * Verifica que cada item de tipo "producto" tenga stock suficiente.
 * Devuelve { ok: true } o { ok: false, errores: [string] }.
 */
export function validarStockParaItems(items) {
  const productos = leerProductos();
  const errores = [];
  // Acumulamos por producto_id (por si el mismo producto aparece en varias líneas).
  const requerido = new Map();
  for (const it of items || []) {
    if (it.tipo !== "producto" || !it.producto_id) continue;
    const k = String(it.producto_id);
    requerido.set(k, (requerido.get(k) || 0) + (Number(it.cantidad) || 0));
  }
  for (const [pid, cantTotal] of requerido.entries()) {
    const p = productos.find((x) => String(x.id) === pid);
    if (!p) {
      errores.push(`Producto con id ${pid} no existe en el catálogo.`);
      continue;
    }
    const disponible = Number(p.cantidad) || 0;
    if (cantTotal > disponible) {
      errores.push(
        `${p.nombre}: necesitas ${cantTotal} y solo hay ${disponible} en stock.`,
      );
    }
  }
  return errores.length === 0 ? { ok: true } : { ok: false, errores };
}

/**
 * Descuenta del catálogo las cantidades de cada item de tipo "producto".
 * Asume que ya se validó con validarStockParaItems.
 */
export function descontarStockPorVenta(items) {
  if (!Array.isArray(items) || items.length === 0) return;
  const productos = leerProductos();
  for (const it of items) {
    if (it.tipo !== "producto" || !it.producto_id) continue;
    const idx = productos.findIndex((p) => String(p.id) === String(it.producto_id));
    if (idx === -1) continue;
    const actual = Number(productos[idx].cantidad) || 0;
    const restante = Math.max(0, actual - (Number(it.cantidad) || 0));
    productos[idx] = { ...productos[idx], cantidad: String(restante) };
  }
  escribirProductos(productos);
  // Notifica a otras pestañas / componentes que escuchan storage
  try {
    window.dispatchEvent(new Event("productos:update"));
  } catch {
    // ignore
  }
}

/**
 * Devuelve al catálogo las cantidades de items (cuando se elimina una venta).
 * Útil si en algún momento agregamos eliminación de ventas.
 */
export function devolverStockPorVenta(items) {
  if (!Array.isArray(items) || items.length === 0) return;
  const productos = leerProductos();
  for (const it of items) {
    if (it.tipo !== "producto" || !it.producto_id) continue;
    const idx = productos.findIndex((p) => String(p.id) === String(it.producto_id));
    if (idx === -1) continue;
    const actual = Number(productos[idx].cantidad) || 0;
    productos[idx] = {
      ...productos[idx],
      cantidad: String(actual + (Number(it.cantidad) || 0)),
    };
  }
  escribirProductos(productos);
  try {
    window.dispatchEvent(new Event("productos:update"));
  } catch {
    // ignore
  }
}
