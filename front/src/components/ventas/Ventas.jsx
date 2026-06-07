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
  Tooltip,
} from "@mui/material";
import VisibilityIcon from "@mui/icons-material/Visibility";
import EditIcon from "@mui/icons-material/Edit";
import DeleteIcon from "@mui/icons-material/Delete";
import AddIcon from "@mui/icons-material/Add";
import FirstPageIcon from "@mui/icons-material/FirstPage";
import LastPageIcon from "@mui/icons-material/LastPage";
import AddCardIcon from "@mui/icons-material/AddCard";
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
import { api, extractValidationMessage } from "../../utils/api";
import ItemsEditor, {
  emptyItem,
  validateItems,
  itemsToPayload,
} from "./ItemsEditor";
import CuotasPlanPreview from "./CuotasPlanPreview";
import CuotasTable from "./CuotasTable";
import { usePlanPreview } from "./usePlanPreview";
import PictureAsPdfIcon from "@mui/icons-material/PictureAsPdf";
import { descargarFacturaVenta } from "../../utils/facturaVentaPDF";

const DEFAULT_NUMERO_CUOTAS = 12;

const defaultCreate = () => ({
  cliente_id: "",
  items: [emptyItem()],
  numero_cuotas: DEFAULT_NUMERO_CUOTAS,
  abono_inicial: "",
  fecha: todayISO(),
});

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
  const [createForm, setCreateForm] = useState(defaultCreate());
  const [editForm, setEditForm] = useState(null);
  const [viewVenta, setViewVenta] = useState(null);
  const [abonoForm, setAbonoForm] = useState({ fecha: todayISO(), monto: "" });
  const [saving, setSaving] = useState(false);

  // Capital del modal de creación: derivado de los items en vivo.
  const capitalCreate = useMemo(
    () => totalDesdeItems(createForm.items),
    [createForm.items],
  );
  // Plan de pago que se previsualiza mientras el admin digita.
  const { plan: planPreview, loading: planLoading } = usePlanPreview(
    capitalCreate,
    createForm.numero_cuotas,
    createForm.fecha,
  );

  const refetchAll = async () => {
    const [vData, cData, pData] = await Promise.all([
      api.get("/ventas"),
      api.get("/clientes"),
      api.get("/productos"),
    ]);
    const normalized = (Array.isArray(vData) ? vData : []).map(normalizeVenta);
    setItems(normalized);
    setClientes(Array.isArray(cData) ? cData : []);
    setProductos(Array.isArray(pData) ? pData : []);
  };

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        await refetchAll();
      } catch (err) {
        if (!cancelled) {
          Swal.fire({
            icon: "error",
            title: "No se pudo cargar la información",
            text: extractValidationMessage(err),
          });
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const c = await api.get("/clientes");
        if (!cancelled) setClientes(Array.isArray(c) ? c : []);
      } catch {
        /* sin red, seguimos con lo que ya hay */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [location.pathname]);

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

  // Clientes con al menos una venta en mora — no se les puede vender (regla del back).
  const clientesEnMora = useMemo(() => {
    const set = new Set();
    for (const v of items) {
      if (v.tiene_mora) set.add(String(v.cliente_id));
    }
    return set;
  }, [items]);

  const clienteSeleccionadoEnMora =
    createForm.cliente_id && clientesEnMora.has(String(createForm.cliente_id));

  const handleChangePage = (_, newPage) => setPage(newPage);
  const handleChangeRowsPerPage = (e) => {
    setRowsPerPage(+e.target.value);
    setPage(0);
  };
  const handleFirst = () => setPage(0);
  const handleLast = () =>
    setPage(Math.max(0, Math.ceil(filtered.length / rowsPerPage) - 1));

  const validateCreate = () => {
    if (!createForm.cliente_id || !createForm.fecha) {
      Swal.fire({
        icon: "warning",
        title: "Campos incompletos",
        text: "Selecciona un cliente y la fecha.",
      });
      return false;
    }
    const v = validateItems(createForm.items);
    if (!v.ok) {
      Swal.fire({ icon: "warning", title: "Revisa los productos", text: v.message });
      return false;
    }
    const abono = createForm.abono_inicial === "" ? 0 : Number(createForm.abono_inicial);
    if (abono < 0 || abono > v.total) {
      Swal.fire({
        icon: "warning",
        title: "Abono inicial inválido",
        text: "Debe estar entre 0 y el total de la venta.",
      });
      return false;
    }
    return true;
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
        html: `La deuda total estimada del cliente (<b>${formatMoney(otra + saldoNueva)}</b>) supera su cupo registrado (<b>${formatMoney(cupo)}</b>). Puedes continuar, pero conviene revisar.`,
      });
    }
  };

  const handleAdd = async () => {
    if (!validateCreate()) return;
    const total = totalDesdeItems(createForm.items);
    const abonoIni = createForm.abono_inicial === "" ? 0 : Number(createForm.abono_inicial);
    warnCupo(createForm.cliente_id, total, abonoIni, null);
    setSaving(true);
    try {
      const payload = {
        cliente_id: Number(createForm.cliente_id),
        fecha: createForm.fecha,
        numero_cuotas: Number(createForm.numero_cuotas) || DEFAULT_NUMERO_CUOTAS,
        abono_inicial: abonoIni > 0 ? abonoIni : 0,
        items: itemsToPayload(createForm.items),
      };
      await api.post("/ventas", payload);
      // Re-fetch productos + ventas para reflejar el descuento de stock.
      await refetchAll();
      setOpenCreate(false);
      setCreateForm(defaultCreate());
      Swal.fire({
        icon: "success",
        title: "Venta registrada",
        toast: true,
        position: "top-end",
        timer: 2200,
        showConfirmButton: false,
      });
    } catch (err) {
      Swal.fire({
        icon: "error",
        title: "No se pudo registrar la venta",
        text: extractValidationMessage(err),
      });
    } finally {
      setSaving(false);
    }
  };

  const validateEdit = () => {
    if (!editForm) return false;
    const total = Number(editForm.valor_total);
    if (!editForm.cliente_id || !editForm.fecha) {
      Swal.fire({ icon: "warning", title: "Completa cliente y fecha." });
      return false;
    }
    if (!editForm.hasItems) {
      // Solo se valida valor_total si la venta no tiene items
      const pagado = sumAbonos(editForm.abonos);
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

  const handleEditSave = async () => {
    if (!validateEdit() || !editForm) return;
    setSaving(true);
    try {
      const payload = {
        cliente_id: Number(editForm.cliente_id),
        fecha: editForm.fecha,
      };
      if (!editForm.hasItems) {
        payload.descripcion = editForm.descripcion;
        payload.valor_total = Number(editForm.valor_total);
      }
      const updated = await api.put(`/ventas/${editForm.id}`, payload);
      const norm = normalizeVenta(updated);
      setItems((prev) => prev.map((v) => (v.id === norm.id ? norm : v)));
      setOpenEdit(false);
      setEditForm(null);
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

  const handleCancelarVenta = async (v) => {
    const tieneItems = (v.items?.length || 0) > 0;
    const ok = await Swal.fire({
      icon: "warning",
      title: "¿Cancelar esta venta?",
      html: tieneItems
        ? `Se eliminará la venta <b>y se devolverá el stock</b> de los productos vendidos. Esta acción no se puede deshacer.`
        : `Se eliminará la venta. Esta acción no se puede deshacer.`,
      showCancelButton: true,
      confirmButtonText: "Sí, cancelar venta",
      cancelButtonText: "Volver",
      confirmButtonColor: "#d33",
    });
    if (!ok.isConfirmed) return;
    setSaving(true);
    try {
      await api.del(`/ventas/${v.id}`);
      await refetchAll();
      setOpenVer(false);
      Swal.fire({
        icon: "success",
        title: "Venta cancelada",
        toast: true,
        position: "top-end",
        timer: 2200,
        showConfirmButton: false,
      });
    } catch (err) {
      Swal.fire({
        icon: "error",
        title: "No se pudo cancelar",
        text: extractValidationMessage(err),
      });
    } finally {
      setSaving(false);
    }
  };

  const openDetalle = (v) => {
    setViewVenta({ ...v, abonos: [...(v.abonos || [])], items: [...(v.items || [])] });
    setOpenVer(true);
  };

  const handleRegistrarAbono = async () => {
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
    setSaving(true);
    try {
      const resp = await api.post(`/ventas/${viewVenta.id}/abonos`, {
        fecha: abonoForm.fecha,
        monto,
      });
      const norm = normalizeVenta(resp.venta);
      setItems((prev) => prev.map((i) => (i.id === norm.id ? norm : i)));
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
    } catch (err) {
      Swal.fire({
        icon: "error",
        title: "No se pudo registrar el abono",
        text: extractValidationMessage(err),
      });
    } finally {
      setSaving(false);
    }
  };

  const abonosOrdenados = (abonos) =>
    [...(abonos || [])].sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)));

  const openModalCreate = async () => {
    // Refresca productos/clientes al abrir el modal: trae el stock más reciente.
    try {
      const [c, p] = await Promise.all([api.get("/clientes"), api.get("/productos")]);
      setClientes(Array.isArray(c) ? c : []);
      setProductos(Array.isArray(p) ? p : []);
    } catch {
      /* sin red, seguimos */
    }
    setCreateForm(defaultCreate());
    setOpenCreate(true);
  };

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
          onClick={openModalCreate}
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
          <Link to="/clientes">Registra al menos un cliente</Link>.
        </Alert>
      )}
      {productos.length === 0 && (
        <Alert severity="info" sx={{ mb: 2 }}>
          Aún no hay productos en el inventario.{" "}
          <Link to="/inventario">Crea productos</Link> para poder asociarlos a una venta y que el stock se descuente automáticamente.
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
                          ) : v.tiene_mora ? (
                            <Chip size="small" label={`En mora · ${v.dias_mora}d`} color="error" />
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
                                hasItems: (v.items?.length || 0) > 0,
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

      {/* CREAR VENTA */}
      <Dialog
        open={openCreate}
        onClose={() => setOpenCreate(false)}
        fullWidth
        maxWidth="md"
      >
        <DialogTitle>Nueva venta a crédito</DialogTitle>
        <DialogContent>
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
              {clientes.map((c) => {
                const enMora = clientesEnMora.has(String(c.id));
                return (
                  <MenuItem key={c.id} value={String(c.id)} disabled={enMora}>
                    {c.nombre} — {c.documento}
                    {enMora ? " · EN MORA" : ""}
                  </MenuItem>
                );
              })}
            </Select>
          </FormControl>

          {clienteSeleccionadoEnMora && (
            <Alert severity="error" sx={{ mt: 1 }}>
              Este cliente tiene cuotas en mora. Debe ponerse al día antes de
              registrar una nueva venta.
            </Alert>
          )}

          <ItemsEditor
            items={createForm.items}
            productos={productos}
            onChange={(newItems) =>
              setCreateForm({ ...createForm, items: newItems })
            }
          />

          {/* Selector de cuotas + preview del plan en vivo */}
          <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5} sx={{ mt: 2 }}>
            <FormControl size="small" sx={{ minWidth: 180 }}>
              <InputLabel id="numero-cuotas-label">Número de cuotas</InputLabel>
              <Select
                labelId="numero-cuotas-label"
                label="Número de cuotas"
                value={createForm.numero_cuotas}
                onChange={(e) =>
                  setCreateForm({ ...createForm, numero_cuotas: Number(e.target.value) })
                }
              >
                {[1, 3, 6, 9, 12].map((n) => (
                  <MenuItem key={n} value={n}>
                    {n} {n === 1 ? "cuota" : "cuotas"}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
            <TextField
              size="small"
              label="Fecha de la venta"
              type="date"
              fullWidth
              InputLabelProps={{ shrink: true }}
              value={createForm.fecha}
              onChange={(e) => setCreateForm({ ...createForm, fecha: e.target.value })}
            />
          </Stack>

          <CuotasPlanPreview plan={planPreview} loading={planLoading} />

          <TextField
            margin="dense"
            label="Abono inicial (opcional)"
            type="number"
            fullWidth
            sx={{ mt: 2 }}
            helperText={
              planPreview
                ? `Si pagas algo al firmar. El saldo restante se divide en ${planPreview.numero_cuotas} cuotas.`
                : "Puedes dejarlo en 0 y registrar abonos después."
            }
            value={createForm.abono_inicial}
            onChange={(e) =>
              setCreateForm({ ...createForm, abono_inicial: e.target.value })
            }
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setOpenCreate(false)}>Cancelar</Button>
          <Button
            onClick={handleAdd}
            variant="contained"
            disabled={clientes.length === 0 || saving || clienteSeleccionadoEnMora}
          >
            Guardar
          </Button>
        </DialogActions>
      </Dialog>

      {/* EDITAR VENTA (metadata; los items quedan inmutables) */}
      <Dialog open={openEdit} onClose={() => setOpenEdit(false)} fullWidth maxWidth="sm">
        <DialogTitle>Editar venta</DialogTitle>
        <DialogContent>
          {editForm && (
            <>
              {editForm.hasItems && (
                <Alert severity="info" sx={{ mb: 1.5 }}>
                  Esta venta tiene productos asociados; para cambiar los productos o las
                  cantidades, <b>cancela la venta</b> (se devuelve el stock) y créala de nuevo.
                  Aquí solo se permite ajustar cliente y fecha.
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
              {!editForm.hasItems && (
                <>
                  <TextField
                    margin="dense"
                    label="Descripción"
                    fullWidth
                    multiline
                    minRows={2}
                    value={editForm.descripcion || ""}
                    onChange={(e) =>
                      setEditForm({ ...editForm, descripcion: e.target.value })
                    }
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
                  />
                  <Typography variant="caption" color="text.secondary" display="block" sx={{ mt: 1 }}>
                    Abonos registrados: {formatMoney(sumAbonos(editForm.abonos))}
                  </Typography>
                </>
              )}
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
          <Button onClick={handleEditSave} variant="contained" disabled={saving}>
            Guardar cambios
          </Button>
        </DialogActions>
      </Dialog>

      {/* DETALLE VENTA */}
      <Dialog open={openVer} onClose={() => setOpenVer(false)} fullWidth maxWidth="md">
        <DialogTitle>Detalle de la venta</DialogTitle>
        <DialogContent>
          {viewVenta && (
            <>
              <Typography variant="subtitle2" gutterBottom>
                {resolveClienteNombre(viewVenta, clientes)}
              </Typography>
              <Stack direction="row" spacing={2} flexWrap="wrap" sx={{ mb: 2 }}>
                <Typography variant="body2">
                  <b>Capital:</b> {formatMoney(viewVenta.valor_total)}
                </Typography>
                {Number(viewVenta.monto_interes_total) > 0 && (
                  <Typography variant="body2" color="warning.dark">
                    <b>Interés:</b> {formatMoney(viewVenta.monto_interes_total)}
                  </Typography>
                )}
                <Typography variant="body2">
                  <b>Total a pagar:</b> {formatMoney(viewVenta.monto_a_pagar)}
                </Typography>
                <Typography variant="body2">
                  <b>Abonado:</b> {formatMoney(sumAbonos(viewVenta.abonos))}
                </Typography>
                <Typography variant="body2" color={getSaldo(viewVenta) > 0 ? "warning.main" : "success.main"}>
                  <b>Saldo:</b> {formatMoney(getSaldo(viewVenta))}
                </Typography>
                <Typography variant="body2">
                  <b>Fecha:</b> {viewVenta.fecha}
                </Typography>
                {viewVenta.tiene_mora && (
                  <>
                    <Chip size="small" color="error" label={`En mora · ${viewVenta.dias_mora}d`} />
                    <Typography variant="body2" color="error.main" fontWeight={700}>
                      <b>Interés de mora:</b> {formatMoney(viewVenta.interes_mora)}
                    </Typography>
                  </>
                )}
                {viewVenta.registrado_por && (
                  <Typography variant="body2" color="text.secondary">
                    <b>Registrado por:</b> {viewVenta.registrado_por}
                  </Typography>
                )}
              </Stack>

              {/* Plan de cuotas: nuevo en Fase 3+. Las ventas legacy lo verán como "sin plan" */}
              <Divider sx={{ my: 1 }} />
              <Typography variant="subtitle2" gutterBottom>
                Plan de cuotas
                {viewVenta.numero_cuotas && (
                  <Typography component="span" variant="caption" color="text.secondary" sx={{ ml: 1 }}>
                    ({viewVenta.numero_cuotas} cuotas · tasa{" "}
                    {(Number(viewVenta.tasa_interes_ea) * 100).toFixed(2)}% E.A.)
                  </Typography>
                )}
              </Typography>
              <Box sx={{ mb: 2 }}>
                <CuotasTable cuotas={viewVenta.cuotas} />
              </Box>

              <Divider sx={{ my: 1 }} />
              <Typography variant="subtitle2" gutterBottom>
                Productos / conceptos
              </Typography>
              {(viewVenta.items?.length || 0) === 0 ? (
                <Typography variant="body2" color="text.secondary">
                  {viewVenta.descripcion || "Sin detalle de productos (venta de descripción libre)."}
                </Typography>
              ) : (
                <TableContainer component={Paper} variant="outlined" sx={{ mb: 2 }}>
                  <Table size="small">
                    <TableHead>
                      <TableRow>
                        <TableCell>Producto / concepto</TableCell>
                        <TableCell align="right">Cantidad</TableCell>
                        <TableCell align="right">Precio</TableCell>
                        <TableCell align="right">Subtotal</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {viewVenta.items.map((it) => (
                        <TableRow key={it.id}>
                          <TableCell>
                            {it.nombre}
                            {!it.producto_id && (
                              <Chip
                                size="small"
                                label="libre"
                                sx={{ ml: 1 }}
                                variant="outlined"
                              />
                            )}
                          </TableCell>
                          <TableCell align="right">{it.cantidad}</TableCell>
                          <TableCell align="right">{formatMoney(it.precio_unitario)}</TableCell>
                          <TableCell align="right">{formatMoney(it.subtotal)}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </TableContainer>
              )}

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
                        secondary={
                          (a.fecha || "—") +
                          (a.registrado_por ? ` · ${a.registrado_por}` : "")
                        }
                      />
                    </ListItem>
                  ))}
                </List>
              )}
              <Stack direction="row" spacing={1} sx={{ mt: 2 }} flexWrap="wrap" useFlexGap>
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
                <Button
                  variant="outlined"
                  color="primary"
                  startIcon={<PictureAsPdfIcon />}
                  onClick={async () => {
                    const cliente = clientes.find(
                      (c) => String(c.id) === String(viewVenta.cliente_id),
                    );
                    const result = await descargarFacturaVenta(viewVenta, cliente);
                    if (!result.ok) {
                      Swal.fire({
                        icon: "error",
                        title: "No se pudo generar el comprobante",
                        text: result.error,
                      });
                    }
                  }}
                >
                  Descargar comprobante
                </Button>
                <Button
                  variant="outlined"
                  color="error"
                  startIcon={<DeleteIcon />}
                  onClick={() => handleCancelarVenta(viewVenta)}
                  disabled={saving}
                >
                  Cancelar venta
                </Button>
              </Stack>
            </>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setOpenVer(false)}>Cerrar</Button>
        </DialogActions>
      </Dialog>

      {/* ABONO */}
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
          <Button variant="contained" onClick={handleRegistrarAbono} disabled={saving}>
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
