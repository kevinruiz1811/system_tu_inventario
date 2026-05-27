import React, { useState, useEffect } from "react";
import {
  Box,
  Typography,
  Button,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Paper,
  TablePagination,
  IconButton,
  Skeleton,
  TextField,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
} from "@mui/material";
import VisibilityIcon from "@mui/icons-material/Visibility";
import EditIcon from "@mui/icons-material/Edit";
import FirstPageIcon from "@mui/icons-material/FirstPage";
import LastPageIcon from "@mui/icons-material/LastPage";
import WarningAmberIcon from "@mui/icons-material/WarningAmber";
import AddIcon from "@mui/icons-material/Add";
import RemoveIcon from "@mui/icons-material/Remove";
import { Chip, Stack, Tooltip } from "@mui/material";
import BoxAdmin from "../BoxAdmin/BoxAdmin";
import Swal from "sweetalert2";
import { formatMoney } from "../../utils/ventasFinance";

const LOCAL_STORAGE_KEY = "productos_data";
const LEGACY_STOCK_KEY = "stock_data";

const defaultProduct = {
  id: null,
  nombre: "",
  codigo: "",
  categoria: "",
  cantidad: "",
  precio: "",
  stock_minimo: "5",
};

function stockEstado(producto) {
  const cant = Number(producto.cantidad) || 0;
  const minimo = Number(producto.stock_minimo) || 0;
  if (cant === 0) return { label: "Agotado", color: "error" };
  if (minimo > 0 && cant <= minimo)
    return { label: `Stock bajo (≤${minimo})`, color: "warning" };
  return { label: "OK", color: "success" };
}

/** Mezcla productos del catálogo viejo (stock_data) en productos_data una sola vez. */
function migrarLegacyStock() {
  try {
    const legacyRaw = localStorage.getItem(LEGACY_STOCK_KEY);
    if (!legacyRaw) return null;
    const legacy = JSON.parse(legacyRaw);
    if (!Array.isArray(legacy) || legacy.length === 0) {
      localStorage.removeItem(LEGACY_STOCK_KEY);
      return null;
    }
    const currentRaw = localStorage.getItem(LOCAL_STORAGE_KEY);
    const current = currentRaw ? JSON.parse(currentRaw) : [];
    const byCode = new Map();
    for (const p of current) {
      if (p && p.codigo) byCode.set(String(p.codigo), p);
    }
    let added = 0;
    let mergedQty = 0;
    for (const row of legacy) {
      const code = row.codigo ? String(row.codigo) : null;
      if (code && byCode.has(code)) {
        const existing = byCode.get(code);
        existing.cantidad =
          (Number(existing.cantidad) || 0) + (Number(row.cantidad) || 0);
        mergedQty += 1;
      } else {
        current.push({
          id: row.id ?? Date.now() + Math.random(),
          nombre: row.nombre || "",
          codigo: row.codigo || "",
          categoria: row.categoria || "",
          cantidad: row.cantidad ?? "",
          precio: row.precio ?? "",
          stock_minimo: row.stock_minimo ?? "5",
        });
        added += 1;
      }
    }
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(current));
    localStorage.removeItem(LEGACY_STOCK_KEY);
    return { added, mergedQty };
  } catch {
    return null;
  }
}

export const ProductsGestion = () => {
  const [productos, setProductos] = useState([]);
  const [filteredProductos, setFilteredProductos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(5);
  const [open, setOpen] = useState(false);
  const [openEditar, setOpenEditar] = useState(false);
  const [selectedProductId, setSelectedProductId] = useState(null);
  const [openVer, setOpenVer] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [formProduct, setFormProduct] = useState(defaultProduct);
  const [loaded, setLoaded] = useState(false);
  const [openMovimiento, setOpenMovimiento] = useState(null); // { tipo: 'entrada'|'salida', producto }
  const [movimientoForm, setMovimientoForm] = useState({ cantidad: "", nota: "" });

  useEffect(() => {
    const migration = migrarLegacyStock();
    try {
      const stored = localStorage.getItem(LOCAL_STORAGE_KEY);
      if (stored) {
        const data = JSON.parse(stored);
        if (Array.isArray(data)) {
          setProductos(data);
          setFilteredProductos(data);
        }
      }
    } catch {
      // ignore
    }
    setLoaded(true);
    setLoading(false);
    if (migration && (migration.added > 0 || migration.mergedQty > 0)) {
      Swal.fire({
        icon: "info",
        title: "Datos antiguos migrados",
        html: `Se unificó tu antigua sección de Existencias en el catálogo de productos.<br/><br/>
              <b>${migration.added}</b> productos nuevos importados.<br/>
              <b>${migration.mergedQty}</b> productos existentes recibieron cantidad sumada.`,
      });
    }
  }, []);

  useEffect(() => {
    if (!loaded) return;
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(productos));
  }, [productos, loaded]);

  useEffect(() => {
    setFilteredProductos(
      productos.filter(
        (producto) =>
          producto.nombre.toLowerCase().includes(searchTerm) ||
          producto.codigo.toLowerCase().includes(searchTerm) ||
          producto.categoria.toLowerCase().includes(searchTerm),
      ),
    );
    setPage(0);
  }, [searchTerm, productos]);

  const handleChangePage = (event, newPage) => {
    setPage(newPage);
  };

  const handleChangeRowsPerPage = (event) => {
    setRowsPerPage(+event.target.value);
    setPage(0);
  };

  const handleFirstPageButtonClick = () => {
    setPage(0);
  };

  const handleLastPageButtonClick = () => {
    setPage(Math.max(0, Math.ceil(filteredProductos.length / rowsPerPage) - 1));
  };

  const handleOpen = () => {
    setFormProduct(defaultProduct);
    setOpen(true);
  };

  const handleClose = () => {
    setOpen(false);
    setFormProduct(defaultProduct);
  };

  const handleOpenEditar = (productId) => {
    const prod = productos.find((p) => p.id === productId);
    setFormProduct(prod || defaultProduct);
    setSelectedProductId(productId);
    setOpenEditar(true);
  };

  const handleCloseEditar = () => {
    setOpenEditar(false);
    setSelectedProductId(null);
    setFormProduct(defaultProduct);
  };

  const handleOpenVer = (productId) => {
    const prod = productos.find((p) => p.id === productId);
    setFormProduct(prod || defaultProduct);
    setOpenVer(true);
  };

  const handleCloseVer = () => {
    setOpenVer(false);
    setFormProduct(defaultProduct);
  };

  const handleSearchChange = (event) => {
    const value = event.target.value.toLowerCase();
    setSearchTerm(value);
  };

  const handleFormChange = (e) => {
    setFormProduct({ ...formProduct, [e.target.name]: e.target.value });
  };

  const handleAddProduct = () => {
    if (
      !formProduct.nombre ||
      !formProduct.codigo ||
      !formProduct.categoria ||
      formProduct.cantidad === "" ||
      formProduct.precio === ""
    ) {
      Swal.fire({
        icon: "warning",
        title: "Campos incompletos",
        text: "Completa todos los campos antes de guardar.",
      });
      return;
    }
    const newProduct = {
      ...formProduct,
      id: Date.now(),
    };
    setProductos([newProduct, ...productos]);
    handleClose();
  };

  const handleOpenMovimiento = (producto, tipo) => {
    setOpenMovimiento({ producto, tipo });
    setMovimientoForm({ cantidad: "", nota: "" });
  };

  const handleCloseMovimiento = () => {
    setOpenMovimiento(null);
    setMovimientoForm({ cantidad: "", nota: "" });
  };

  const handleSaveMovimiento = () => {
    if (!openMovimiento) return;
    const { producto, tipo } = openMovimiento;
    const cant = Number(movimientoForm.cantidad);
    if (Number.isNaN(cant) || cant <= 0) {
      Swal.fire({
        icon: "warning",
        title: "Cantidad inválida",
        text: "Indica un número mayor a cero.",
      });
      return;
    }
    const actual = Number(producto.cantidad) || 0;
    const nueva = tipo === "entrada" ? actual + cant : actual - cant;
    if (nueva < 0) {
      Swal.fire({
        icon: "warning",
        title: "No alcanza el stock",
        text: `Stock actual: ${actual}. No puedes registrar una salida de ${cant}.`,
      });
      return;
    }
    setProductos(
      productos.map((p) =>
        p.id === producto.id ? { ...p, cantidad: String(nueva) } : p,
      ),
    );
    Swal.fire({
      icon: "success",
      title: tipo === "entrada" ? "Entrada registrada" : "Salida registrada",
      text: `${producto.nombre}: ${actual} → ${nueva}`,
      toast: true,
      position: "top-end",
      timer: 2200,
      showConfirmButton: false,
    });
    handleCloseMovimiento();
  };

  const handleEditProduct = () => {
    if (
      !formProduct.nombre ||
      !formProduct.codigo ||
      !formProduct.categoria ||
      formProduct.cantidad === "" ||
      formProduct.precio === ""
    ) {
      Swal.fire({
        icon: "warning",
        title: "Campos incompletos",
        text: "Completa todos los campos antes de guardar.",
      });
      return;
    }
    setProductos(
      productos.map((p) =>
        p.id === selectedProductId
          ? { ...formProduct, id: selectedProductId }
          : p,
      ),
    );
    handleCloseEditar();
  };

  return (
    <Box p={{ xs: 2, sm: 4 }}>
      <Box
        display="flex"
        justifyContent="space-between"
        alignItems="center"
        mb={4}
      >
        <Button variant="contained" color="primary" onClick={handleOpen}>
          Registrar producto
        </Button>
        <Typography variant="h4" component="h1">
          Catálogo de productos
        </Typography>
        <TextField
          variant="outlined"
          size="small"
          placeholder="Buscar producto"
          value={searchTerm}
          onChange={handleSearchChange}
        />
      </Box>
      <TableContainer component={Paper}>
        <Table>
          <TableHead>
            <TableRow>
              <TableCell>Nombre</TableCell>
              <TableCell>Código</TableCell>
              <TableCell>Categoría</TableCell>
              <TableCell align="right">Cantidad</TableCell>
              <TableCell align="right">Precio</TableCell>
              <TableCell>Estado</TableCell>
              <TableCell align="right">Acciones</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {loading
              ? Array.from(new Array(5)).map((_, index) => (
                  <TableRow key={index}>
                    <TableCell colSpan={7}>
                      <Skeleton />
                    </TableCell>
                  </TableRow>
                ))
              : filteredProductos
                  .slice(page * rowsPerPage, page * rowsPerPage + rowsPerPage)
                  .map((producto) => {
                    const estado = stockEstado(producto);
                    return (
                      <TableRow key={producto.id} hover>
                        <TableCell>{producto.nombre}</TableCell>
                        <TableCell>{producto.codigo}</TableCell>
                        <TableCell>{producto.categoria}</TableCell>
                        <TableCell align="right">
                          <Stack direction="row" alignItems="center" justifyContent="flex-end" spacing={0.5}>
                            {estado.color !== "success" && (
                              <Tooltip title={estado.label}>
                                <WarningAmberIcon fontSize="small" color={estado.color} />
                              </Tooltip>
                            )}
                            <span>{producto.cantidad}</span>
                          </Stack>
                        </TableCell>
                        <TableCell align="right">{producto.precio}</TableCell>
                        <TableCell>
                          <Chip
                            size="small"
                            label={estado.label}
                            color={estado.color}
                            variant={estado.color === "success" ? "outlined" : "filled"}
                          />
                        </TableCell>
                        <TableCell align="right">
                          <Tooltip title="Sumar stock (entrada)">
                            <IconButton
                              color="success"
                              size="small"
                              onClick={() => handleOpenMovimiento(producto, "entrada")}
                            >
                              <AddIcon fontSize="small" />
                            </IconButton>
                          </Tooltip>
                          <Tooltip title="Restar stock (salida)">
                            <IconButton
                              color="warning"
                              size="small"
                              onClick={() => handleOpenMovimiento(producto, "salida")}
                            >
                              <RemoveIcon fontSize="small" />
                            </IconButton>
                          </Tooltip>
                          <IconButton
                            color="primary"
                            size="small"
                            onClick={() => handleOpenVer(producto.id)}
                          >
                            <VisibilityIcon fontSize="small" />
                          </IconButton>
                          <IconButton
                            color="secondary"
                            size="small"
                            onClick={() => handleOpenEditar(producto.id)}
                          >
                            <EditIcon fontSize="small" />
                          </IconButton>
                        </TableCell>
                      </TableRow>
                    );
                  })}
          </TableBody>
        </Table>
      </TableContainer>
      <Box display="flex" justifyContent="flex-end" alignItems="center">
        <IconButton
          onClick={handleFirstPageButtonClick}
          disabled={page === 0}
          aria-label="first page"
        >
          <FirstPageIcon />
        </IconButton>
        <TablePagination
          rowsPerPageOptions={[5, 10, 25]}
          component="div"
          count={filteredProductos.length}
          rowsPerPage={rowsPerPage}
          page={page}
          onPageChange={handleChangePage}
          onRowsPerPageChange={handleChangeRowsPerPage}
          labelRowsPerPage="Filas por página:"
        />
        <IconButton
          onClick={handleLastPageButtonClick}
          disabled={
            page >= Math.ceil(filteredProductos.length / rowsPerPage) - 1
          }
          aria-label="last page"
        >
          <LastPageIcon />
        </IconButton>
      </Box>

      <Dialog open={open} onClose={handleClose} fullWidth maxWidth="sm">
        <DialogTitle>Registrar Producto</DialogTitle>
        <DialogContent>
          <TextField
            margin="dense"
            label="Nombre"
            name="nombre"
            fullWidth
            value={formProduct.nombre}
            onChange={handleFormChange}
          />
          <TextField
            margin="dense"
            label="Código"
            name="codigo"
            fullWidth
            value={formProduct.codigo}
            onChange={handleFormChange}
          />
          <TextField
            margin="dense"
            label="Categoría"
            name="categoria"
            fullWidth
            value={formProduct.categoria}
            onChange={handleFormChange}
          />
          <TextField
            margin="dense"
            label="Cantidad"
            name="cantidad"
            type="number"
            fullWidth
            value={formProduct.cantidad}
            onChange={handleFormChange}
          />
          <TextField
            margin="dense"
            label="Precio"
            name="precio"
            type="number"
            fullWidth
            value={formProduct.precio}
            onChange={handleFormChange}
          />
          <TextField
            margin="dense"
            label="Stock mínimo (alerta cuando baje a este valor)"
            name="stock_minimo"
            type="number"
            fullWidth
            value={formProduct.stock_minimo}
            onChange={handleFormChange}
            helperText="Por debajo de este número se mostrará alerta naranja."
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={handleClose}>Cancelar</Button>
          <Button onClick={handleAddProduct} variant="contained" color="primary">
            Guardar
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={openEditar} onClose={handleCloseEditar} fullWidth maxWidth="sm">
        <DialogTitle>Editar Producto</DialogTitle>
        <DialogContent>
          <TextField
            margin="dense"
            label="Nombre"
            name="nombre"
            fullWidth
            value={formProduct.nombre}
            onChange={handleFormChange}
          />
          <TextField
            margin="dense"
            label="Código"
            name="codigo"
            fullWidth
            value={formProduct.codigo}
            onChange={handleFormChange}
          />
          <TextField
            margin="dense"
            label="Categoría"
            name="categoria"
            fullWidth
            value={formProduct.categoria}
            onChange={handleFormChange}
          />
          <TextField
            margin="dense"
            label="Cantidad"
            name="cantidad"
            type="number"
            fullWidth
            value={formProduct.cantidad}
            onChange={handleFormChange}
          />
          <TextField
            margin="dense"
            label="Precio"
            name="precio"
            type="number"
            fullWidth
            value={formProduct.precio}
            onChange={handleFormChange}
          />
          <TextField
            margin="dense"
            label="Stock mínimo (alerta cuando baje a este valor)"
            name="stock_minimo"
            type="number"
            fullWidth
            value={formProduct.stock_minimo}
            onChange={handleFormChange}
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={handleCloseEditar}>Cancelar</Button>
          <Button onClick={handleEditProduct} variant="contained" color="primary">
            Guardar Cambios
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={openVer} onClose={handleCloseVer} fullWidth maxWidth="sm">
        <DialogTitle>Detalle del Producto</DialogTitle>
        <DialogContent>
          <Typography><b>Nombre:</b> {formProduct.nombre}</Typography>
          <Typography><b>Código:</b> {formProduct.codigo}</Typography>
          <Typography><b>Categoría:</b> {formProduct.categoria}</Typography>
          <Typography><b>Cantidad:</b> {formProduct.cantidad}</Typography>
          <Typography><b>Precio:</b> {formProduct.precio}</Typography>
          <Typography><b>Stock mínimo:</b> {formProduct.stock_minimo || "—"}</Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={handleCloseVer}>Cerrar</Button>
        </DialogActions>
      </Dialog>

      <Dialog
        open={!!openMovimiento}
        onClose={handleCloseMovimiento}
        fullWidth
        maxWidth="xs"
      >
        <DialogTitle>
          {openMovimiento?.tipo === "entrada" ? "Entrada de stock" : "Salida de stock"}
          {openMovimiento ? ` — ${openMovimiento.producto.nombre}` : ""}
        </DialogTitle>
        <DialogContent>
          {openMovimiento && (
            <Box sx={{ mb: 2 }}>
              <Typography variant="body2" color="text.secondary">
                Stock actual: <b>{openMovimiento.producto.cantidad}</b>
                {openMovimiento.producto.precio
                  ? ` · Precio: ${formatMoney(openMovimiento.producto.precio)}`
                  : ""}
              </Typography>
            </Box>
          )}
          <TextField
            autoFocus
            margin="dense"
            label={openMovimiento?.tipo === "entrada" ? "Cantidad que ingresa" : "Cantidad que sale"}
            type="number"
            fullWidth
            value={movimientoForm.cantidad}
            onChange={(e) =>
              setMovimientoForm({ ...movimientoForm, cantidad: e.target.value })
            }
            inputProps={{ min: 1 }}
          />
          <TextField
            margin="dense"
            label="Nota (opcional)"
            fullWidth
            value={movimientoForm.nota}
            onChange={(e) =>
              setMovimientoForm({ ...movimientoForm, nota: e.target.value })
            }
            placeholder={
              openMovimiento?.tipo === "entrada"
                ? "Ej: compra a proveedor, devolución"
                : "Ej: venta directa, ajuste por daño"
            }
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={handleCloseMovimiento}>Cancelar</Button>
          <Button
            onClick={handleSaveMovimiento}
            variant="contained"
            color={openMovimiento?.tipo === "entrada" ? "success" : "warning"}
          >
            {openMovimiento?.tipo === "entrada" ? "Sumar al stock" : "Restar del stock"}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default function Products() {
  return <BoxAdmin content={<ProductsGestion />} />;
}
