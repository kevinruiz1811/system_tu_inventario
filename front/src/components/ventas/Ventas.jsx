import React, { useState, useEffect, useMemo } from "react";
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
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Chip,
  Alert,
  Stack,
  List,
  ListItem,
  ListItemText,
  Divider,
} from "@mui/material";
import VisibilityIcon from "@mui/icons-material/Visibility";
import EditIcon from "@mui/icons-material/Edit";
import FirstPageIcon from "@mui/icons-material/FirstPage";
import LastPageIcon from "@mui/icons-material/LastPage";
import AddCardIcon from "@mui/icons-material/AddCard";
import AddIcon from "@mui/icons-material/Add";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";
import Inventory2Icon from "@mui/icons-material/Inventory2";
import NoteAddIcon from "@mui/icons-material/NoteAdd";
import { Link, useLocation } from "react-router-dom";
import BoxAdmin from "../BoxAdmin/BoxAdmin";
import Swal from "sweetalert2";
import {
  sumAbonos,
  getSaldo,
  normalizeVenta,
  resolveClienteNombre,
  formatMoney,
  totalDesdeItems,
} from "../../utils/ventasFinance";
import {
  validarStockParaItems,
  descontarStockPorVenta,
} from "../../utils/stockMovimientos";

const VENTAS_KEY = "ventas_credito_data";
const CLIENTES_KEY = "clientes_data";
const PRODUCTS_KEY = "productos_data";

const defaultCreate = {
  cliente_id: "",
  items: [],
  abono_inicial: "",
  fecha: "",
};

function makeItemProducto(producto) {
  return {
    _key: Math.random().toString(36).slice(2),
    tipo: "producto",
    producto_id: String(producto.id),
    codigo: producto.codigo || "",
    nombre: producto.nombre || "",
    descripcion: producto.nombre || "",
    cantidad: 1,
    precio_unitario: Number(producto.precio) || 0,
  };
}

function makeItemLibre() {
  return {
    _key: Math.random().toString(36).slice(2),
    tipo: "libre",
    producto_id: null,
    codigo: "",
    nombre: "",
    descripcion: "",
    cantidad: 1,
    precio_unitario: 0,
  };
}

function todayISO() {
  return new Date().toISOString().slice(0, 10);
}

function deudaOtrosCredito(clienteId, ventas, excludeId) {
  if (clienteId == null || clienteId === "") return 0;
  return ventas
    .filter((v) => String(v.cliente_id) === String(clienteId) && v.id !== excludeId)
    .reduce((s, v) => s + getSaldo(v), 0);
}

const VentasGestion = () => {
  const location = useLocation();
  const [items, setItems] = useState([]);
  const [clientes, setClientes] = useState([]);
  const [productos, setProductos] = useState([]);
  const [filtered, setFiltered] = useState([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(5);
  const [openCreate, setOpenCreate] = useState(false);
  const [openEdit, setOpenEdit] = useState(false);
  const [openVer, setOpenVer] = useState(false);
  const [openAbono, setOpenAbono] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [createForm, setCreateForm] = useState(defaultCreate);
  const [editForm, setEditForm] = useState(null);
  const [viewVenta, setViewVenta] = useState(null);
  const [abonoForm, setAbonoForm] = useState({ fecha: todayISO(), monto: "" });

  useEffect(() => {
    const stored = localStorage.getItem(VENTAS_KEY);
    if (!stored) {
      setLoading(false);
      return;
    }
    try {
      let data = JSON.parse(stored);
      if (!Array.isArray(data)) data = [];
      const needsMigrate = data.some((v) => !Array.isArray(v.abonos));
      const normalized = data.map(normalizeVenta);
      setItems(normalized);
      if (needsMigrate) {
        localStorage.setItem(VENTAS_KEY, JSON.stringify(normalized));
      }
    } catch {
      setItems([]);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    try {
      const c = localStorage.getItem(CLIENTES_KEY);
      setClientes(c ? JSON.parse(c) : []);
    } catch {
      setClientes([]);
    }
  }, [location.pathname]);

  const refrescarProductos = React.useCallback(() => {
    try {
      const raw = localStorage.getItem(PRODUCTS_KEY);
      const data = raw ? JSON.parse(raw) : [];
      setProductos(Array.isArray(data) ? data : []);
    } catch {
      setProductos([]);
    }
  }, []);

  useEffect(() => {
    refrescarProductos();
    window.addEventListener("productos:update", refrescarProductos);
    window.addEventListener("focus", refrescarProductos);
    return () => {
      window.removeEventListener("productos:update", refrescarProductos);
      window.removeEventListener("focus", refrescarProductos);
    };
  }, [refrescarProductos]);

  useEffect(() => {
    if (loading) return;
    localStorage.setItem(VENTAS_KEY, JSON.stringify(items));
  }, [items, loading]);

  useEffect(() => {
    const q = searchTerm.toLowerCase();
    setFiltered(
      items.filter((v) => {
        const nombre = resolveClienteNombre(v, clientes).toLowerCase();
        return (
          nombre.includes(q) ||
          String(v.descripcion).toLowerCase().includes(q) ||
          String(v.fecha).toLowerCase().includes(q)
        );
      }),
    );
    setPage(0);
  }, [searchTerm, items, clientes]);

  const resumen = useMemo(() => {
    const cartera = items.reduce((s, v) => s + getSaldo(v), 0);
    const conSaldo = items.filter((v) => getSaldo(v) > 0).length;
    const totalAbonado = items.reduce((s, v) => s + sumAbonos(v.abonos), 0);
    return { cartera, conSaldo, totalAbonado };
  }, [items]);

  const handleChangePage = (_, newPage) => setPage(newPage);
  const handleChangeRowsPerPage = (e) => {
    setRowsPerPage(+e.target.value);
    setPage(0);
  };
  const handleFirst = () => setPage(0);
  const handleLast = () =>
    setPage(Math.max(0, Math.ceil(filtered.length / rowsPerPage) - 1));

  const totalCreate = totalDesdeItems(createForm.items);

  const validateCreate = () => {
    const abonoIni = createForm.abono_inicial === "" ? 0 : Number(createForm.abono_inicial);
    if (!createForm.cliente_id || !createForm.fecha) {
      Swal.fire({
        icon: "warning",
        title: "Campos incompletos",
        text: "Selecciona un cliente y la fecha.",
      });
      return false;
    }
    if (!Array.isArray(createForm.items) || createForm.items.length === 0) {
      Swal.fire({
        icon: "warning",
        title: "Agrega al menos un ítem",
        text: "La venta debe tener al menos un producto o concepto.",
      });
      return false;
    }
    for (const it of createForm.items) {
      if (it.tipo === "producto" && !it.producto_id) {
        Swal.fire({
          icon: "warning",
          title: "Selecciona el producto",
          text: "Una de las líneas no tiene producto seleccionado.",
        });
        return false;
      }
      if (it.tipo === "libre" && !String(it.descripcion || "").trim()) {
        Swal.fire({
          icon: "warning",
          title: "Concepto vacío",
          text: "Las líneas libres necesitan una descripción.",
        });
        return false;
      }
      if (!(Number(it.cantidad) > 0)) {
        Swal.fire({ icon: "warning", title: "Cantidad inválida en una línea" });
        return false;
      }
      if (!(Number(it.precio_unitario) >= 0)) {
        Swal.fire({ icon: "warning", title: "Precio inválido en una línea" });
        return false;
      }
    }
    const total = totalDesdeItems(createForm.items);
    if (total <= 0) {
      Swal.fire({ icon: "warning", title: "El total debe ser mayor a 0" });
      return false;
    }
    if (abonoIni < 0 || abonoIni > total) {
      Swal.fire({
        icon: "warning",
        title: "Abono inicial inválido",
        text: "Debe estar entre 0 y el total.",
      });
      return false;
    }
    const check = validarStockParaItems(createForm.items);
    if (!check.ok) {
      Swal.fire({
        icon: "error",
        title: "Stock insuficiente",
        html: check.errores.map((e) => `• ${e}`).join("<br/>"),
      });
      return false;
    }
    return true;
  };

  const addItemProducto = () => {
    setCreateForm({
      ...createForm,
      items: [...createForm.items, { ...makeItemLibre(), tipo: "producto", producto_id: "" }],
    });
  };

  const addItemLibre = () => {
    setCreateForm({
      ...createForm,
      items: [...createForm.items, makeItemLibre()],
    });
  };

  const removeItem = (key) => {
    setCreateForm({
      ...createForm,
      items: createForm.items.filter((it) => it._key !== key),
    });
  };

  const updateItem = (key, patch) => {
    setCreateForm({
      ...createForm,
      items: createForm.items.map((it) => {
        if (it._key !== key) return it;
        const merged = { ...it, ...patch };
        if (patch.producto_id !== undefined) {
          const prod = productos.find((p) => String(p.id) === String(patch.producto_id));
          if (prod) {
            merged.codigo = prod.codigo || "";
            merged.nombre = prod.nombre || "";
            merged.descripcion = prod.nombre || "";
            // sugerencia de precio: solo si está vacío o se acaba de cambiar producto
            if (!merged.precio_unitario || it.producto_id !== patch.producto_id) {
              merged.precio_unitario = Number(prod.precio) || 0;
            }
          }
        }
        return merged;
      }),
    });
  };

  const warnCupo = (clienteId, nuevoTotal, abonoIni, excludeId) => {
    const c = clientes.find((x) => String(x.id) === String(clienteId));
    if (!c) return;
    const cupo = Number(c.cupo_credito);
    if (Number.isNaN(cupo)) return;
    const saldoNueva = Number(nuevoTotal) - abonoIni;
    const otra = deudaOtrosCredito(clienteId, items, excludeId);
    if (otra + saldoNueva > cupo) {
      Swal.fire({
        icon: "info",
        title: "Atención: cupo de crédito",
        html: `La deuda total estimada del cliente (<b>${formatMoney(otra + saldoNueva)}</b>) supera su cupo registrado (<b>${formatMoney(cupo)}</b>). Puedes continuar, pero conviene revisar el dato en <b>Clientes</b>.`,
      });
    }
  };

  const handleAdd = () => {
    if (!validateCreate()) return;
    const total = totalDesdeItems(createForm.items);
    const abonoIni = createForm.abono_inicial === "" ? 0 : Number(createForm.abono_inicial);
    warnCupo(createForm.cliente_id, total, abonoIni, null);
    const abonos =
      abonoIni > 0
        ? [{ id: Date.now(), fecha: createForm.fecha, monto: abonoIni }]
        : [];
    const ventaId = Date.now();
    const row = normalizeVenta({
      id: ventaId,
      cliente_id: createForm.cliente_id,
      items: createForm.items.map((it) => ({
        ...it,
        id: undefined, // se regenera dentro de normalizeItem
      })),
      fecha: createForm.fecha,
      abonos,
    });
    // Descontar del catálogo
    descontarStockPorVenta(row.items);
    refrescarProductos();
    setItems([row, ...items]);
    setOpenCreate(false);
    setCreateForm(defaultCreate);
    Swal.fire({
      icon: "success",
      title: "Venta registrada",
      toast: true,
      position: "top-end",
      timer: 2200,
      showConfirmButton: false,
    });
  };

  const validateEdit = () => {
    if (!editForm) return false;
    const pagado = sumAbonos(editForm.abonos);
    if (!editForm.cliente_id || !editForm.fecha) {
      Swal.fire({ icon: "warning", title: "Completa cliente y fecha." });
      return false;
    }
    // Las ventas legacy (sin items) sí permiten editar valor_total y descripción.
    if (!editForm.hasItems) {
      const total = Number(editForm.valor_total);
      if (Number.isNaN(total) || total <= 0) {
        Swal.fire({ icon: "warning", title: "Valor total inválido" });
        return false;
      }
      if (total + 1e-9 < pagado) {
        Swal.fire({
          icon: "warning",
          title: "Valor total insuficiente",
          text: `Ya hay abonos por ${formatMoney(pagado)}; el total no puede ser menor.`,
        });
        return false;
      }
    }
    return true;
  };

  const handleEditSave = () => {
    if (!validateEdit() || !editForm) return;
    const original = items.find((v) => v.id === editForm.id);
    if (!original) return;
    const total = editForm.hasItems ? original.valor_total : Number(editForm.valor_total);
    warnCupo(editForm.cliente_id, total, 0, editForm.id);
    // Preservamos items y abonos del original, solo cambiamos cliente_id, fecha
    // (y descripción/valor_total si es venta legacy sin items).
    const updated = normalizeVenta({
      ...original,
      cliente_id: editForm.cliente_id,
      fecha: editForm.fecha,
      descripcion: editForm.hasItems ? original.descripcion : editForm.descripcion,
      valor_total: editForm.hasItems ? undefined : editForm.valor_total,
      items: editForm.hasItems ? original.items : [],
      abonos: original.abonos,
    });
    setItems(items.map((v) => (v.id === updated.id ? updated : v)));
    setOpenEdit(false);
    setEditForm(null);
  };

  const openDetalle = (v) => {
    setViewVenta({ ...v, abonos: [...(v.abonos || [])] });
    setOpenVer(true);
  };

  const handleRegistrarAbono = () => {
    const monto = Number(abonoForm.monto);
    if (!abonoForm.fecha || !viewVenta) {
      Swal.fire({ icon: "warning", title: "Indica fecha y monto del abono." });
      return;
    }
    if (Number.isNaN(monto) || monto <= 0) {
      Swal.fire({ icon: "warning", title: "Monto inválido" });
      return;
    }
    const actual = items.find((i) => i.id === viewVenta.id);
    if (!actual) return;
    const saldoActual = getSaldo(actual);
    if (monto > saldoActual + 0.0001) {
      Swal.fire({
        icon: "warning",
        title: "Abono demasiado alto",
        text: `El saldo pendiente es ${formatMoney(saldoActual)}.`,
      });
      return;
    }
    const nuevo = {
      ...actual,
      abonos: [...(actual.abonos || []), { id: Date.now(), fecha: abonoForm.fecha, monto }],
    };
    const norm = normalizeVenta(nuevo);
    setItems(items.map((i) => (i.id === norm.id ? norm : i)));
    setViewVenta(norm);
    setOpenAbono(false);
    setAbonoForm({ fecha: todayISO(), monto: "" });
    Swal.fire({
      icon: "success",
      title: "Abono registrado",
      toast: true,
      position: "top-end",
      timer: 2200,
      showConfirmButton: false,
    });
  };

  const abonosOrdenados = (abonos) =>
    [...(abonos || [])].sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)));

  return (
    <Box p={{ xs: 2, sm: 4 }}>
      <Stack direction={{ xs: "column", sm: "row" }} spacing={2} sx={{ mb: 3 }}>
        <Paper sx={{ p: 2, flex: 1 }}>
          <Typography variant="caption" color="text.secondary">
            Cartera pendiente
          </Typography>
          <Typography variant="h6">{formatMoney(resumen.cartera)}</Typography>
        </Paper>
        <Paper sx={{ p: 2, flex: 1 }}>
          <Typography variant="caption" color="text.secondary">
            Ventas con saldo &gt; 0
          </Typography>
          <Typography variant="h6">{resumen.conSaldo}</Typography>
        </Paper>
        <Paper sx={{ p: 2, flex: 1 }}>
          <Typography variant="caption" color="text.secondary">
            Suma histórica de abonos
          </Typography>
          <Typography variant="h6">{formatMoney(resumen.totalAbonado)}</Typography>
        </Paper>
      </Stack>

      <Box
        display="flex"
        justifyContent="space-between"
        alignItems="center"
        mb={3}
        flexWrap="wrap"
        gap={2}
      >
        <Button
          variant="contained"
          color="primary"
          startIcon={<AddCardIcon />}
          onClick={() => {
            try {
              const c = localStorage.getItem(CLIENTES_KEY);
              setClientes(c ? JSON.parse(c) : []);
            } catch {
              setClientes([]);
            }
            setCreateForm({ ...defaultCreate, fecha: todayISO() });
            setOpenCreate(true);
          }}
        >
          Registrar venta
        </Button>
        <Typography variant="h4" component="h1">
          Ventas a crédito
        </Typography>
        <TextField
          variant="outlined"
          size="small"
          placeholder="Buscar cliente o concepto…"
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
        />
      </Box>

      {clientes.length === 0 && (
        <Alert severity="warning" sx={{ mb: 2 }}>
          Aún no hay clientes en el catálogo.{" "}
          <Link to="/clientes">Registra al menos un cliente</Link> para vincular ventas y
          validar cupos.
        </Alert>
      )}

      <TableContainer component={Paper}>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>Cliente</TableCell>
              <TableCell>Descripción</TableCell>
              <TableCell align="right">Total</TableCell>
              <TableCell align="right">Abonado</TableCell>
              <TableCell align="right">Saldo</TableCell>
              <TableCell>Estado</TableCell>
              <TableCell>Fecha</TableCell>
              <TableCell align="right">Acciones</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {loading
              ? Array.from({ length: 5 }).map((_, i) => (
                  <TableRow key={i}>
                    <TableCell colSpan={8}>
                      <Skeleton />
                    </TableCell>
                  </TableRow>
                ))
              : filtered
                  .slice(page * rowsPerPage, page * rowsPerPage + rowsPerPage)
                  .map((v) => {
                    const saldo = getSaldo(v);
                    const pagado = sumAbonos(v.abonos);
                    return (
                      <TableRow key={v.id} hover>
                        <TableCell>{resolveClienteNombre(v, clientes)}</TableCell>
                        <TableCell>{v.descripcion}</TableCell>
                        <TableCell align="right">{formatMoney(v.valor_total)}</TableCell>
                        <TableCell align="right">{formatMoney(pagado)}</TableCell>
                        <TableCell align="right">{formatMoney(saldo)}</TableCell>
                        <TableCell>
                          {saldo <= 0 ? (
                            <Chip size="small" label="Pagada" color="success" variant="outlined" />
                          ) : (
                            <Chip size="small" label="Pendiente" color="warning" variant="outlined" />
                          )}
                        </TableCell>
                        <TableCell>{v.fecha}</TableCell>
                        <TableCell align="right">
                          <IconButton color="primary" onClick={() => openDetalle(v)} aria-label="ver">
                            <VisibilityIcon />
                          </IconButton>
                          <IconButton
                            color="secondary"
                            onClick={() => {
                              setEditForm({
                                id: v.id,
                                cliente_id: v.cliente_id != null ? String(v.cliente_id) : "",
                                descripcion: v.descripcion,
                                valor_total: v.valor_total,
                                fecha: v.fecha,
                                abonos: [...(v.abonos || [])],
                                hasItems: Array.isArray(v.items) && v.items.length > 0,
                              });
                              setOpenEdit(true);
                            }}
                            aria-label="editar"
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
        <IconButton onClick={handleFirst} disabled={page === 0} aria-label="first page">
          <FirstPageIcon />
        </IconButton>
        <TablePagination
          rowsPerPageOptions={[5, 10, 25]}
          component="div"
          count={filtered.length}
          rowsPerPage={rowsPerPage}
          page={page}
          onPageChange={handleChangePage}
          onRowsPerPageChange={handleChangeRowsPerPage}
          labelRowsPerPage="Filas por página:"
        />
        <IconButton
          onClick={handleLast}
          disabled={page >= Math.ceil(filtered.length / rowsPerPage) - 1}
          aria-label="last page"
        >
          <LastPageIcon />
        </IconButton>
      </Box>

      <Dialog
        open={openCreate}
        onClose={() => setOpenCreate(false)}
        fullWidth
        maxWidth="md"
      >
        <DialogTitle>Nueva venta a crédito</DialogTitle>
        <DialogContent dividers>
          <FormControl fullWidth margin="dense" required>
            <InputLabel id="cli-venta">Cliente</InputLabel>
            <Select
              labelId="cli-venta"
              label="Cliente"
              value={createForm.cliente_id}
              onChange={(e) =>
                setCreateForm({ ...createForm, cliente_id: e.target.value })
              }
            >
              <MenuItem value="">
                <em>Seleccione un cliente</em>
              </MenuItem>
              {clientes.map((c) => (
                <MenuItem key={c.id} value={String(c.id)}>
                  {c.nombre} — {c.documento}
                </MenuItem>
              ))}
            </Select>
          </FormControl>

          <Box sx={{ mt: 2 }}>
            <Stack
              direction="row"
              justifyContent="space-between"
              alignItems="center"
              sx={{ mb: 1 }}
            >
              <Typography variant="subtitle2" fontWeight={700}>
                Items de la venta
              </Typography>
              <Stack direction="row" spacing={1}>
                <Button
                  size="small"
                  variant="outlined"
                  startIcon={<Inventory2Icon />}
                  onClick={addItemProducto}
                  disabled={productos.length === 0}
                >
                  Producto
                </Button>
                <Button
                  size="small"
                  variant="outlined"
                  startIcon={<NoteAddIcon />}
                  onClick={addItemLibre}
                >
                  Concepto libre
                </Button>
              </Stack>
            </Stack>

            {createForm.items.length === 0 && (
              <Alert severity="info" variant="outlined" sx={{ mb: 1 }}>
                Agrega al menos un producto del catálogo o un concepto libre
                (servicio, domicilio, etc.) para esta venta.
              </Alert>
            )}

            {productos.length === 0 && (
              <Alert severity="warning" variant="outlined" sx={{ mb: 1 }}>
                No tienes productos en el catálogo. Puedes seguir vendiendo con
                <b> conceptos libres</b>, o ir a <Link to="/inventario">Inventario</Link>
                {" "}a crear productos para descuento automático de stock.
              </Alert>
            )}

            <Stack spacing={1.5}>
              {createForm.items.map((it) => {
                const subtotal =
                  (Number(it.cantidad) || 0) * (Number(it.precio_unitario) || 0);
                const isProducto = it.tipo === "producto";
                const productoSel = isProducto
                  ? productos.find((p) => String(p.id) === String(it.producto_id))
                  : null;
                const stockDisp = productoSel ? Number(productoSel.cantidad) || 0 : null;
                const excedeStock =
                  isProducto && stockDisp != null && Number(it.cantidad) > stockDisp;
                return (
                  <Paper
                    key={it._key}
                    variant="outlined"
                    sx={{ p: 1.5, borderRadius: 2, bgcolor: "background.default" }}
                  >
                    <Stack
                      direction={{ xs: "column", sm: "row" }}
                      spacing={1}
                      alignItems={{ xs: "stretch", sm: "center" }}
                    >
                      {isProducto ? (
                        <FormControl size="small" sx={{ flex: 2, minWidth: 200 }}>
                          <InputLabel>Producto</InputLabel>
                          <Select
                            label="Producto"
                            value={it.producto_id || ""}
                            onChange={(e) =>
                              updateItem(it._key, { producto_id: e.target.value })
                            }
                          >
                            {productos.map((p) => (
                              <MenuItem key={p.id} value={String(p.id)}>
                                {p.nombre}
                                {p.codigo ? ` (${p.codigo})` : ""} — stock: {p.cantidad ?? 0}
                              </MenuItem>
                            ))}
                          </Select>
                        </FormControl>
                      ) : (
                        <TextField
                          size="small"
                          label="Descripción"
                          value={it.descripcion}
                          onChange={(e) =>
                            updateItem(it._key, { descripcion: e.target.value })
                          }
                          sx={{ flex: 2, minWidth: 200 }}
                        />
                      )}
                      <TextField
                        size="small"
                        label="Cant."
                        type="number"
                        value={it.cantidad}
                        onChange={(e) =>
                          updateItem(it._key, { cantidad: e.target.value })
                        }
                        inputProps={{ min: 1 }}
                        sx={{ width: 90 }}
                        error={excedeStock}
                        helperText={
                          excedeStock ? `Disp.: ${stockDisp}` : undefined
                        }
                      />
                      <TextField
                        size="small"
                        label="Precio unit."
                        type="number"
                        value={it.precio_unitario}
                        onChange={(e) =>
                          updateItem(it._key, { precio_unitario: e.target.value })
                        }
                        sx={{ width: 130 }}
                      />
                      <Box
                        sx={{
                          minWidth: 110,
                          textAlign: "right",
                          fontWeight: 700,
                          color: "text.primary",
                        }}
                      >
                        {formatMoney(subtotal)}
                      </Box>
                      <IconButton
                        color="error"
                        onClick={() => removeItem(it._key)}
                        aria-label="quitar item"
                      >
                        <DeleteOutlineIcon />
                      </IconButton>
                    </Stack>
                  </Paper>
                );
              })}
            </Stack>

            <Paper
              sx={{
                mt: 2,
                p: 1.5,
                borderRadius: 2,
                bgcolor: "primary.main",
                color: "primary.contrastText",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
              }}
            >
              <Typography variant="subtitle1" fontWeight={700}>
                Total
              </Typography>
              <Typography variant="h6" fontWeight={800}>
                {formatMoney(totalCreate)}
              </Typography>
            </Paper>
          </Box>

          <TextField
            margin="dense"
            label="Abono inicial (opcional)"
            type="number"
            fullWidth
            sx={{ mt: 2 }}
            helperText="Puedes dejarlo en 0 y registrar abonos después desde el detalle."
            value={createForm.abono_inicial}
            onChange={(e) =>
              setCreateForm({ ...createForm, abono_inicial: e.target.value })
            }
          />
          <TextField
            margin="dense"
            label="Fecha de la venta"
            type="date"
            fullWidth
            InputLabelProps={{ shrink: true }}
            value={createForm.fecha}
            onChange={(e) => setCreateForm({ ...createForm, fecha: e.target.value })}
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setOpenCreate(false)}>Cancelar</Button>
          <Button onClick={handleAdd} variant="contained" disabled={clientes.length === 0}>
            Guardar venta
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={openEdit} onClose={() => setOpenEdit(false)} fullWidth maxWidth="sm">
        <DialogTitle>Editar venta</DialogTitle>
        <DialogContent>
          {editForm && (
            <>
              {editForm.hasItems && (
                <Alert severity="info" sx={{ mb: 1 }} variant="outlined">
                  Los items y el total quedan congelados para mantener consistencia con el
                  stock. Solo se pueden cambiar cliente y fecha.
                </Alert>
              )}
              <FormControl fullWidth margin="dense">
                <InputLabel id="cli-edit">Cliente</InputLabel>
                <Select
                  labelId="cli-edit"
                  label="Cliente"
                  value={editForm.cliente_id}
                  onChange={(e) =>
                    setEditForm({ ...editForm, cliente_id: e.target.value })
                  }
                >
                  {clientes.map((c) => (
                    <MenuItem key={c.id} value={String(c.id)}>
                      {c.nombre} — {c.documento}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
              <TextField
                margin="dense"
                label="Descripción"
                fullWidth
                multiline
                minRows={2}
                value={editForm.descripcion}
                onChange={(e) =>
                  setEditForm({ ...editForm, descripcion: e.target.value })
                }
                disabled={editForm.hasItems}
              />
              <TextField
                margin="dense"
                label="Valor total"
                type="number"
                fullWidth
                value={editForm.valor_total}
                onChange={(e) =>
                  setEditForm({ ...editForm, valor_total: e.target.value })
                }
                disabled={editForm.hasItems}
              />
              <Typography variant="caption" color="text.secondary" display="block" sx={{ mt: 1 }}>
                Abonos registrados: {formatMoney(sumAbonos(editForm.abonos))} — edítalos desde
                &quot;Ver&quot; (nuevos abonos o historial).
              </Typography>
              <TextField
                margin="dense"
                label="Fecha"
                type="date"
                fullWidth
                InputLabelProps={{ shrink: true }}
                value={editForm.fecha}
                onChange={(e) => setEditForm({ ...editForm, fecha: e.target.value })}
              />
            </>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setOpenEdit(false)}>Cancelar</Button>
          <Button onClick={handleEditSave} variant="contained">
            Guardar cambios
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={openVer} onClose={() => setOpenVer(false)} fullWidth maxWidth="sm">
        <DialogTitle>Detalle y abonos</DialogTitle>
        <DialogContent>
          {viewVenta && (
            <>
              <Typography variant="subtitle2" gutterBottom>
                {resolveClienteNombre(viewVenta, clientes)}
              </Typography>

              {Array.isArray(viewVenta.items) && viewVenta.items.length > 0 ? (
                <TableContainer
                  component={Paper}
                  variant="outlined"
                  sx={{ mb: 2 }}
                >
                  <Table size="small">
                    <TableHead>
                      <TableRow>
                        <TableCell>Item</TableCell>
                        <TableCell align="right">Cant.</TableCell>
                        <TableCell align="right">Precio</TableCell>
                        <TableCell align="right">Subtotal</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {viewVenta.items.map((it) => (
                        <TableRow key={it.id}>
                          <TableCell>
                            {it.nombre || it.descripcion || "—"}
                            {it.tipo === "libre" && (
                              <Chip
                                size="small"
                                label="libre"
                                variant="outlined"
                                sx={{ ml: 1, height: 18, fontSize: 10 }}
                              />
                            )}
                          </TableCell>
                          <TableCell align="right">{it.cantidad}</TableCell>
                          <TableCell align="right">
                            {formatMoney(it.precio_unitario)}
                          </TableCell>
                          <TableCell align="right" sx={{ fontWeight: 700 }}>
                            {formatMoney(it.subtotal)}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </TableContainer>
              ) : (
                <Typography variant="body2" sx={{ mb: 1 }}>
                  <b>Concepto:</b> {viewVenta.descripcion}
                </Typography>
              )}

              <Stack direction="row" spacing={2} flexWrap="wrap" sx={{ mb: 2 }}>
                <Typography variant="body2">
                  <b>Total:</b> {formatMoney(viewVenta.valor_total)}
                </Typography>
                <Typography variant="body2">
                  <b>Abonado:</b> {formatMoney(sumAbonos(viewVenta.abonos))}
                </Typography>
                <Typography variant="body2" color={getSaldo(viewVenta) > 0 ? "warning.main" : "success.main"}>
                  <b>Saldo:</b> {formatMoney(getSaldo(viewVenta))}
                </Typography>
                <Typography variant="body2">
                  <b>Fecha venta:</b> {viewVenta.fecha}
                </Typography>
              </Stack>
              <Divider sx={{ my: 1 }} />
              <Typography variant="subtitle2" gutterBottom>
                Historial de abonos
              </Typography>
              {abonosOrdenados(viewVenta.abonos).length === 0 ? (
                <Typography variant="body2" color="text.secondary">
                  Sin abonos aún.
                </Typography>
              ) : (
                <List dense disablePadding>
                  {abonosOrdenados(viewVenta.abonos).map((a) => (
                    <ListItem key={a.id} disableGutters>
                      <ListItemText
                        primary={formatMoney(a.monto)}
                        secondary={a.fecha || "—"}
                      />
                    </ListItem>
                  ))}
                </List>
              )}
              <Box mt={2}>
                <Button
                  variant="outlined"
                  disabled={getSaldo(viewVenta) <= 0}
                  onClick={() => {
                    setAbonoForm({ fecha: todayISO(), monto: "" });
                    setOpenAbono(true);
                  }}
                >
                  Registrar abono
                </Button>
              </Box>
            </>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setOpenVer(false)}>Cerrar</Button>
        </DialogActions>
      </Dialog>

      <Dialog open={openAbono} onClose={() => setOpenAbono(false)} maxWidth="xs" fullWidth>
        <DialogTitle>Nuevo abono</DialogTitle>
        <DialogContent>
          <TextField
            margin="dense"
            label="Fecha del abono"
            type="date"
            fullWidth
            InputLabelProps={{ shrink: true }}
            value={abonoForm.fecha}
            onChange={(e) => setAbonoForm({ ...abonoForm, fecha: e.target.value })}
          />
          <TextField
            margin="dense"
            label="Monto"
            type="number"
            fullWidth
            value={abonoForm.monto}
            onChange={(e) => setAbonoForm({ ...abonoForm, monto: e.target.value })}
            helperText={
              viewVenta
                ? `Saldo actual: ${formatMoney(getSaldo(items.find((i) => i.id === viewVenta.id) || viewVenta))}`
                : ""
            }
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setOpenAbono(false)}>Cancelar</Button>
          <Button variant="contained" onClick={handleRegistrarAbono}>
            Registrar
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default function Ventas() {
  return <BoxAdmin content={<VentasGestion />} />;
}
