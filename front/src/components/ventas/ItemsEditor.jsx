import React from "react";
import {
  Box,
  Paper,
  Typography,
  Stack,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  TextField,
  IconButton,
  Button,
  Tooltip,
} from "@mui/material";
import DeleteIcon from "@mui/icons-material/Delete";
import AddIcon from "@mui/icons-material/Add";
import { totalDesdeItems, formatMoney } from "../../utils/ventasFinance";

export const emptyItem = () => ({
  producto_id: "",
  nombre: "",
  codigo: "",
  cantidad: 1,
  precio_unitario: 0,
  stockDisponible: null,
});

/**
 * Editor de items para una venta.
 * Cada fila: producto del catálogo (o concepto libre), cantidad, precio, subtotal.
 *
 * Props:
 * - items: array de items (ver emptyItem para shape)
 * - productos: array de productos del back
 * - onChange(newItems): callback cuando cambia la lista
 */
export default function ItemsEditor({ items, productos, onChange }) {
  const updateItem = (idx, patch) => {
    onChange(items.map((it, i) => (i === idx ? { ...it, ...patch } : it)));
  };
  const removeItem = (idx) => {
    onChange(items.filter((_, i) => i !== idx));
  };
  const addItem = () => onChange([...items, emptyItem()]);

  const handleSelectProducto = (idx, productoId) => {
    if (!productoId) {
      // Concepto libre
      updateItem(idx, {
        producto_id: "",
        nombre: "",
        codigo: "",
        precio_unitario: 0,
        stockDisponible: null,
      });
      return;
    }
    const p = productos.find((x) => String(x.id) === String(productoId));
    if (!p) return;
    updateItem(idx, {
      producto_id: p.id,
      nombre: p.nombre,
      codigo: p.codigo,
      precio_unitario: Number(p.precio) || 0,
      stockDisponible: Number(p.cantidad) || 0,
    });
  };

  const total = totalDesdeItems(items);

  return (
    <Box sx={{ mt: 1 }}>
      <Typography variant="subtitle2" fontWeight={700} sx={{ mb: 1 }}>
        Productos / conceptos
      </Typography>
      <Stack spacing={1.25}>
        {items.map((it, idx) => {
          const subtotal =
            (Number(it.cantidad) || 0) * (Number(it.precio_unitario) || 0);
          const excedeStock =
            it.producto_id &&
            it.stockDisponible != null &&
            Number(it.cantidad) > it.stockDisponible;
          return (
            <Paper
              key={idx}
              variant="outlined"
              sx={{ p: 1.25, borderRadius: 2 }}
            >
              <Stack
                direction={{ xs: "column", md: "row" }}
                spacing={1}
                alignItems="stretch"
              >
                <FormControl sx={{ flex: 2, minWidth: 200 }} size="small">
                  <InputLabel id={`prod-${idx}`}>Producto</InputLabel>
                  <Select
                    labelId={`prod-${idx}`}
                    label="Producto"
                    value={it.producto_id || ""}
                    onChange={(e) => handleSelectProducto(idx, e.target.value)}
                  >
                    <MenuItem value="">
                      <em>Concepto libre (sin producto del catálogo)</em>
                    </MenuItem>
                    {productos.map((p) => {
                      const agot = (Number(p.cantidad) || 0) === 0;
                      return (
                        <MenuItem key={p.id} value={p.id} disabled={agot}>
                          {p.nombre} {p.codigo ? `· ${p.codigo}` : ""} (stock: {p.cantidad})
                          {agot ? " — agotado" : ""}
                        </MenuItem>
                      );
                    })}
                  </Select>
                </FormControl>
                {!it.producto_id && (
                  <TextField
                    size="small"
                    label="Nombre del concepto"
                    value={it.nombre}
                    onChange={(e) => updateItem(idx, { nombre: e.target.value })}
                    sx={{ flex: 2, minWidth: 160 }}
                  />
                )}
                <TextField
                  size="small"
                  label="Cantidad"
                  type="number"
                  inputProps={{ min: 1 }}
                  value={it.cantidad}
                  onChange={(e) => updateItem(idx, { cantidad: e.target.value })}
                  sx={{ width: { xs: "100%", md: 110 } }}
                  error={Boolean(excedeStock)}
                  helperText={
                    excedeStock
                      ? `Solo hay ${it.stockDisponible}`
                      : it.stockDisponible != null
                        ? `Stock: ${it.stockDisponible}`
                        : ""
                  }
                />
                <TextField
                  size="small"
                  label="Precio unit."
                  type="number"
                  inputProps={{ min: 0, step: "0.01" }}
                  value={it.precio_unitario}
                  onChange={(e) =>
                    updateItem(idx, { precio_unitario: e.target.value })
                  }
                  sx={{ width: { xs: "100%", md: 140 } }}
                />
                <Box
                  sx={{
                    minWidth: 120,
                    display: "flex",
                    flexDirection: "column",
                    justifyContent: "center",
                  }}
                >
                  <Typography variant="caption" color="text.secondary">
                    Subtotal
                  </Typography>
                  <Typography variant="body2" fontWeight={700}>
                    {formatMoney(subtotal)}
                  </Typography>
                </Box>
                <Tooltip title="Eliminar fila">
                  <span>
                    <IconButton
                      onClick={() => removeItem(idx)}
                      color="error"
                      disabled={items.length === 1}
                      size="small"
                    >
                      <DeleteIcon />
                    </IconButton>
                  </span>
                </Tooltip>
              </Stack>
            </Paper>
          );
        })}
      </Stack>
      <Stack
        direction="row"
        alignItems="center"
        justifyContent="space-between"
        sx={{ mt: 1.5 }}
      >
        <Button
          size="small"
          startIcon={<AddIcon />}
          onClick={addItem}
          variant="outlined"
        >
          Agregar fila
        </Button>
        <Box sx={{ textAlign: "right" }}>
          <Typography variant="caption" color="text.secondary" display="block">
            Total de la venta
          </Typography>
          <Typography variant="h6" fontWeight={800}>
            {formatMoney(total)}
          </Typography>
        </Box>
      </Stack>
    </Box>
  );
}

/**
 * Valida un array de items. Devuelve { ok: true } o { ok: false, message: string }.
 */
export function validateItems(items) {
  if (!items || items.length === 0) {
    return { ok: false, message: "Agrega al menos un producto o concepto a la venta." };
  }
  for (const [i, it] of items.entries()) {
    const cant = Number(it.cantidad);
    const precio = Number(it.precio_unitario);
    if (!it.nombre && !it.producto_id) {
      return { ok: false, message: `Fila ${i + 1}: selecciona un producto o escribe un nombre.` };
    }
    if (!Number.isFinite(cant) || cant < 1) {
      return { ok: false, message: `Fila ${i + 1}: cantidad inválida.` };
    }
    if (!Number.isFinite(precio) || precio < 0) {
      return { ok: false, message: `Fila ${i + 1}: precio inválido.` };
    }
    if (it.producto_id && it.stockDisponible != null && cant > it.stockDisponible) {
      return {
        ok: false,
        message: `«${it.nombre}» solo tiene ${it.stockDisponible} unidades.`,
      };
    }
  }
  const total = totalDesdeItems(items);
  if (total <= 0) {
    return { ok: false, message: "El total debe ser mayor que cero." };
  }
  return { ok: true, total };
}

export function itemsToPayload(items) {
  return items.map((it) => ({
    producto_id: it.producto_id || null,
    nombre: it.nombre,
    cantidad: Number(it.cantidad),
    precio_unitario: Number(it.precio_unitario),
  }));
}
