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
import DeleteIcon from "@mui/icons-material/Delete";
import FirstPageIcon from "@mui/icons-material/FirstPage";
import LastPageIcon from "@mui/icons-material/LastPage";
import WarningAmberIcon from "@mui/icons-material/WarningAmber";
import { Chip, Stack, Tooltip } from "@mui/material";
import BoxAdmin from "../BoxAdmin/BoxAdmin";
import ExistenciasResumen from "../existencias/ExistenciasResumen";
import InventarioEstadisticas from "../inventario/InventarioEstadisticas";
import Swal from "sweetalert2";
import { api, extractValidationMessage } from "../../utils/api";
import { formatMoney } from "../../utils/ventasFinance";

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
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const data = await api.get("/productos");
        if (cancelled) return;
        const list = Array.isArray(data) ? data : [];
        setProductos(list);
        setFilteredProductos(list);
      } catch (err) {
        Swal.fire({
          icon: "error",
          title: "No se pudieron cargar productos",
          text: extractValidationMessage(err),
        });
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    setFilteredProductos(
      productos.filter(
        (producto) =>
          String(producto.nombre || "").toLowerCase().includes(searchTerm) ||
          String(producto.codigo || "").toLowerCase().includes(searchTerm) ||
          String(producto.categoria || "").toLowerCase().includes(searchTerm),
      ),
    );
    setPage(0);
  }, [searchTerm, productos]);

  const handleChangePage = (event, newPage) => setPage(newPage);
  const handleChangeRowsPerPage = (event) => {
    setRowsPerPage(+event.target.value);
    setPage(0);
  };
  const handleFirstPageButtonClick = () => setPage(0);
  const handleLastPageButtonClick = () =>
    setPage(Math.max(0, Math.ceil(filteredProductos.length / rowsPerPage) - 1));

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
    setSearchTerm(event.target.value.toLowerCase());
  };
  const handleFormChange = (e) => {
    setFormProduct({ ...formProduct, [e.target.name]: e.target.value });
  };

  const buildPayload = () => ({
    nombre: formProduct.nombre,
    codigo: formProduct.codigo,
    categoria: formProduct.categoria,
    cantidad: Number(formProduct.cantidad),
    precio: Number(formProduct.precio),
    stock_minimo:
      formProduct.stock_minimo === "" || formProduct.stock_minimo == null
        ? null
        : Number(formProduct.stock_minimo),
  });

  const handleAddProduct = async () => {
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
    setSaving(true);
    try {
      const created = await api.post("/productos", buildPayload());
      setProductos((prev) => [created, ...prev]);
      handleClose();
    } catch (err) {
      Swal.fire({
        icon: "error",
        title: "No se pudo crear",
        text: extractValidationMessage(err),
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteProduct = async (producto) => {
    const ok = await Swal.fire({
      icon: "warning",
      title: "¿Eliminar producto?",
      html: `Se eliminará <b>${producto.nombre}</b> del catálogo. ` +
        `Las ventas anteriores que lo incluían se conservan, pero el producto ` +
        `dejará de aparecer en su detalle. Esta acción no se puede deshacer.`,
      showCancelButton: true,
      confirmButtonText: "Sí, eliminar",
      cancelButtonText: "Cancelar",
      confirmButtonColor: "#d33",
    });
    if (!ok.isConfirmed) return;
    setSaving(true);
    try {
      await api.del(`/productos/${producto.id}`);
      setProductos((prev) => prev.filter((p) => p.id !== producto.id));
      Swal.fire({
        icon: "success",
        title: "Producto eliminado",
        toast: true,
        position: "top-end",
        timer: 2200,
        showConfirmButton: false,
      });
    } catch (err) {
      Swal.fire({
        icon: "error",
        title: "No se pudo eliminar",
        text: extractValidationMessage(err),
      });
    } finally {
      setSaving(false);
    }
  };

  const handleEditProduct = async () => {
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
    setSaving(true);
    try {
      const updated = await api.put(
        `/productos/${selectedProductId}`,
        buildPayload(),
      );
      setProductos((prev) =>
        prev.map((p) => (p.id === selectedProductId ? updated : p)),
      );
      handleCloseEditar();
    } catch (err) {
      Swal.fire({
        icon: "error",
        title: "No se pudo actualizar",
        text: extractValidationMessage(err),
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Box p={{ xs: 2, sm: 4 }}>
      <ExistenciasResumen stockList={productos} />
      <InventarioEstadisticas />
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
                        <TableCell align="right">{formatMoney(producto.precio)}</TableCell>
                        <TableCell>
                          <Chip
                            size="small"
                            label={estado.label}
                            color={estado.color}
                            variant={estado.color === "success" ? "outlined" : "filled"}
                          />
                        </TableCell>
                        <TableCell align="right">
                          <IconButton
                            color="primary"
                            onClick={() => handleOpenVer(producto.id)}
                          >
                            <VisibilityIcon />
                          </IconButton>
                          <IconButton
                            color="secondary"
                            onClick={() => handleOpenEditar(producto.id)}
                          >
                            <EditIcon />
                          </IconButton>
                          <Tooltip title="Eliminar producto">
                            <span>
                              <IconButton
                                color="error"
                                onClick={() => handleDeleteProduct(producto)}
                                disabled={saving}
                              >
                                <DeleteIcon />
                              </IconButton>
                            </span>
                          </Tooltip>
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
          <TextField margin="dense" label="Nombre" name="nombre" fullWidth value={formProduct.nombre} onChange={handleFormChange} />
          <TextField margin="dense" label="Código" name="codigo" fullWidth value={formProduct.codigo} onChange={handleFormChange} />
          <TextField margin="dense" label="Categoría" name="categoria" fullWidth value={formProduct.categoria} onChange={handleFormChange} />
          <TextField margin="dense" label="Cantidad" name="cantidad" type="number" fullWidth value={formProduct.cantidad} onChange={handleFormChange} />
          <TextField margin="dense" label="Precio" name="precio" type="number" fullWidth value={formProduct.precio} onChange={handleFormChange} />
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
          <Button onClick={handleAddProduct} variant="contained" color="primary" disabled={saving}>
            Guardar
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={openEditar} onClose={handleCloseEditar} fullWidth maxWidth="sm">
        <DialogTitle>Editar Producto</DialogTitle>
        <DialogContent>
          <TextField margin="dense" label="Nombre" name="nombre" fullWidth value={formProduct.nombre} onChange={handleFormChange} />
          <TextField margin="dense" label="Código" name="codigo" fullWidth value={formProduct.codigo} onChange={handleFormChange} />
          <TextField margin="dense" label="Categoría" name="categoria" fullWidth value={formProduct.categoria} onChange={handleFormChange} />
          <TextField margin="dense" label="Cantidad" name="cantidad" type="number" fullWidth value={formProduct.cantidad} onChange={handleFormChange} />
          <TextField margin="dense" label="Precio" name="precio" type="number" fullWidth value={formProduct.precio} onChange={handleFormChange} />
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
          <Button onClick={handleEditProduct} variant="contained" color="primary" disabled={saving}>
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
          <Typography><b>Precio:</b> {formatMoney(formProduct.precio)}</Typography>
          <Typography><b>Stock mínimo:</b> {formProduct.stock_minimo || "—"}</Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={handleCloseVer}>Cerrar</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default function Products() {
  return <BoxAdmin content={<ProductsGestion />} />;
}
