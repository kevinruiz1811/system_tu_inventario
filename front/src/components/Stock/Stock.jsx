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
import { Chip, Tooltip, Stack } from "@mui/material";
import BoxAdmin from "../BoxAdmin/BoxAdmin";
import Swal from "sweetalert2";
import ExistenciasResumen from "../existencias/ExistenciasResumen";
import { api, extractValidationMessage } from "../../utils/api";

const UMBRAL_FALLBACK = 5;

function resolveMinimo(row, productos) {
  const byCode = productos.find(
    (p) => p.codigo && row.codigo && String(p.codigo) === String(row.codigo),
  );
  if (byCode && byCode.stock_minimo !== "" && byCode.stock_minimo != null) {
    const n = Number(byCode.stock_minimo);
    if (!Number.isNaN(n) && n > 0) return n;
  }
  return UMBRAL_FALLBACK;
}

function estadoStock(row, productos) {
  const cant = Number(row.cantidad) || 0;
  const minimo = resolveMinimo(row, productos);
  if (cant === 0) return { label: "Agotado", color: "error", min: minimo };
  if (cant <= minimo) return { label: `Bajo (≤${minimo})`, color: "warning", min: minimo };
  return { label: "OK", color: "success", min: minimo };
}

const defaultStock = {
  id: null,
  nombre: "",
  codigo: "",
  categoria: "",
  cantidad: "",
  precio: "",
};

export const StockGestion = () => {
  const [stock, setStock] = useState([]);
  const [productos, setProductos] = useState([]);
  const [filteredStock, setFilteredStock] = useState([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(5);
  const [open, setOpen] = useState(false);
  const [openEditar, setOpenEditar] = useState(false);
  const [selectedStockId, setSelectedStockId] = useState(null);
  const [openVer, setOpenVer] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [formStock, setFormStock] = useState(defaultStock);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [stockData, productosData] = await Promise.all([
          api.get("/stock"),
          api.get("/productos"),
        ]);
        if (cancelled) return;
        const sl = Array.isArray(stockData) ? stockData : [];
        setStock(sl);
        setFilteredStock(sl);
        setProductos(Array.isArray(productosData) ? productosData : []);
      } catch (err) {
        Swal.fire({
          icon: "error",
          title: "No se pudo cargar existencias",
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
    setFilteredStock(
      stock.filter(
        (item) =>
          String(item.nombre || "").toLowerCase().includes(searchTerm) ||
          String(item.codigo || "").toLowerCase().includes(searchTerm) ||
          String(item.categoria || "").toLowerCase().includes(searchTerm),
      ),
    );
    setPage(0);
  }, [searchTerm, stock]);

  const handleChangePage = (event, newPage) => setPage(newPage);
  const handleChangeRowsPerPage = (event) => {
    setRowsPerPage(+event.target.value);
    setPage(0);
  };
  const handleFirstPageButtonClick = () => setPage(0);
  const handleLastPageButtonClick = () =>
    setPage(Math.max(0, Math.ceil(filteredStock.length / rowsPerPage) - 1));

  const handleOpen = () => {
    setFormStock(defaultStock);
    setOpen(true);
  };
  const handleClose = () => {
    setOpen(false);
    setFormStock(defaultStock);
  };
  const handleOpenEditar = (stockId) => {
    const item = stock.find((p) => p.id === stockId);
    setFormStock(item || defaultStock);
    setSelectedStockId(stockId);
    setOpenEditar(true);
  };
  const handleCloseEditar = () => {
    setOpenEditar(false);
    setSelectedStockId(null);
    setFormStock(defaultStock);
  };
  const handleOpenVer = (stockId) => {
    const item = stock.find((p) => p.id === stockId);
    setFormStock(item || defaultStock);
    setOpenVer(true);
  };
  const handleCloseVer = () => {
    setOpenVer(false);
    setFormStock(defaultStock);
  };

  const handleSearchChange = (event) => {
    setSearchTerm(event.target.value.toLowerCase());
  };

  const handleFormChange = (e) => {
    setFormStock({ ...formStock, [e.target.name]: e.target.value });
  };

  const buildPayload = () => ({
    nombre: formStock.nombre,
    codigo: formStock.codigo,
    categoria: formStock.categoria,
    cantidad: Number(formStock.cantidad),
    precio: Number(formStock.precio),
  });

  const handleAddStock = async () => {
    if (
      !formStock.nombre ||
      !formStock.codigo ||
      !formStock.categoria ||
      formStock.cantidad === "" ||
      formStock.precio === ""
    ) {
      Swal.fire({
        icon: "warning",
        title: "Campos incompletos",
        text: "Completa todos los campos.",
      });
      return;
    }
    setSaving(true);
    try {
      const created = await api.post("/stock", buildPayload());
      setStock((prev) => [created, ...prev]);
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

  const handleEditStock = async () => {
    setSaving(true);
    try {
      const updated = await api.put(`/stock/${selectedStockId}`, buildPayload());
      setStock((prev) =>
        prev.map((p) => (p.id === selectedStockId ? updated : p)),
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
      <ExistenciasResumen stockList={stock} />
      <Box
        display="flex"
        justifyContent="space-between"
        alignItems="center"
        mb={4}
      >
        <Button variant="contained" color="primary" onClick={handleOpen}>
          Registrar movimiento
        </Button>
        <Typography variant="h4" component="h1">
          Existencias
        </Typography>
        <TextField
          variant="outlined"
          size="small"
          placeholder="Buscar stock"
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
              ? Array.from({ length: 5 }).map((_, index) => (
                  <TableRow key={index}>
                    <TableCell colSpan={7}>
                      <Skeleton />
                    </TableCell>
                  </TableRow>
                ))
              : filteredStock
                  .slice(page * rowsPerPage, page * rowsPerPage + rowsPerPage)
                  .map((item) => {
                    const estado = estadoStock(item, productos);
                    return (
                      <TableRow key={item.id} hover>
                        <TableCell>{item.nombre}</TableCell>
                        <TableCell>{item.codigo}</TableCell>
                        <TableCell>{item.categoria}</TableCell>
                        <TableCell align="right">
                          <Stack direction="row" alignItems="center" justifyContent="flex-end" spacing={0.5}>
                            {estado.color !== "success" && (
                              <Tooltip title={estado.label}>
                                <WarningAmberIcon fontSize="small" color={estado.color} />
                              </Tooltip>
                            )}
                            <span>{item.cantidad}</span>
                          </Stack>
                        </TableCell>
                        <TableCell align="right">{item.precio}</TableCell>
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
                            onClick={() => handleOpenVer(item.id)}
                          >
                            <VisibilityIcon />
                          </IconButton>
                          <IconButton
                            color="secondary"
                            onClick={() => handleOpenEditar(item.id)}
                          >
                            <EditIcon />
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
          count={filteredStock.length}
          rowsPerPage={rowsPerPage}
          page={page}
          onPageChange={handleChangePage}
          onRowsPerPageChange={handleChangeRowsPerPage}
          labelRowsPerPage="Filas por página:"
        />
        <IconButton
          onClick={handleLastPageButtonClick}
          disabled={
            page >= Math.ceil(filteredStock.length / rowsPerPage) - 1
          }
          aria-label="last page"
        >
          <LastPageIcon />
        </IconButton>
      </Box>

      <Dialog open={open} onClose={handleClose} fullWidth maxWidth="sm">
        <DialogTitle>Registrar Stock</DialogTitle>
        <DialogContent>
          <TextField margin="dense" label="Nombre" name="nombre" fullWidth value={formStock.nombre} onChange={handleFormChange} />
          <TextField margin="dense" label="Código" name="codigo" fullWidth value={formStock.codigo} onChange={handleFormChange} />
          <TextField margin="dense" label="Categoría" name="categoria" fullWidth value={formStock.categoria} onChange={handleFormChange} />
          <TextField margin="dense" label="Cantidad" name="cantidad" type="number" fullWidth value={formStock.cantidad} onChange={handleFormChange} />
          <TextField margin="dense" label="Precio" name="precio" type="number" fullWidth value={formStock.precio} onChange={handleFormChange} />
        </DialogContent>
        <DialogActions>
          <Button onClick={handleClose}>Cancelar</Button>
          <Button onClick={handleAddStock} variant="contained" color="primary" disabled={saving}>
            Guardar
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={openEditar} onClose={handleCloseEditar} fullWidth maxWidth="sm">
        <DialogTitle>Editar Stock</DialogTitle>
        <DialogContent>
          <TextField margin="dense" label="Nombre" name="nombre" fullWidth value={formStock.nombre} onChange={handleFormChange} />
          <TextField margin="dense" label="Código" name="codigo" fullWidth value={formStock.codigo} onChange={handleFormChange} />
          <TextField margin="dense" label="Categoría" name="categoria" fullWidth value={formStock.categoria} onChange={handleFormChange} />
          <TextField margin="dense" label="Cantidad" name="cantidad" type="number" fullWidth value={formStock.cantidad} onChange={handleFormChange} />
          <TextField margin="dense" label="Precio" name="precio" type="number" fullWidth value={formStock.precio} onChange={handleFormChange} />
        </DialogContent>
        <DialogActions>
          <Button onClick={handleCloseEditar}>Cancelar</Button>
          <Button onClick={handleEditStock} variant="contained" color="primary" disabled={saving}>
            Guardar Cambios
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={openVer} onClose={handleCloseVer} fullWidth maxWidth="sm">
        <DialogTitle>Detalle del Stock</DialogTitle>
        <DialogContent>
          <Typography><b>Nombre:</b> {formStock.nombre}</Typography>
          <Typography><b>Código:</b> {formStock.codigo}</Typography>
          <Typography><b>Categoría:</b> {formStock.categoria}</Typography>
          <Typography><b>Cantidad:</b> {formStock.cantidad}</Typography>
          <Typography><b>Precio:</b> {formStock.precio}</Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={handleCloseVer}>Cerrar</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default function Stock() {
  return <BoxAdmin content={<StockGestion />} />;
}
