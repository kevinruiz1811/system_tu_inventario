import React, { useEffect, useMemo, useState } from "react";
import {
  Box,
  Paper,
  Typography,
  Stack,
  Chip,
  Button,
  IconButton,
  Avatar,
  LinearProgress,
  Divider,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Tooltip,
  List,
  ListItem,
  ListItemAvatar,
  ListItemText,
} from "@mui/material";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import EditIcon from "@mui/icons-material/Edit";
import AddCardIcon from "@mui/icons-material/AddCard";
import PaymentsIcon from "@mui/icons-material/Payments";
import WhatsAppIcon from "@mui/icons-material/WhatsApp";
import PictureAsPdfIcon from "@mui/icons-material/PictureAsPdf";
import ShoppingCartIcon from "@mui/icons-material/ShoppingCart";
import PhoneIcon from "@mui/icons-material/Phone";
import HomeIcon from "@mui/icons-material/Home";
import BadgeIcon from "@mui/icons-material/Badge";
import Swal from "sweetalert2";
import { useNavigate, useParams, Link } from "react-router-dom";
import BoxAdmin from "../BoxAdmin/BoxAdmin";
import { Alert } from "@mui/material";
import DeleteIcon from "@mui/icons-material/Delete";
import {
  getSaldo,
  sumAbonos,
  normalizeVenta,
  formatMoney,
  totalDesdeItems,
} from "../../utils/ventasFinance";
import { generarEstadoCuentaPDF } from "../../utils/estadoCuentaPDF";
import { abrirWhatsappCobro } from "../../utils/whatsapp";
import { api, extractValidationMessage } from "../../utils/api";
import ItemsEditor, {
  emptyItem,
  validateItems,
  itemsToPayload,
} from "../ventas/ItemsEditor";
import CuotasPlanPreview from "../ventas/CuotasPlanPreview";
import CuotasTable from "../ventas/CuotasTable";
import { usePlanPreview } from "../ventas/usePlanPreview";
import { descargarFacturaVenta } from "../../utils/facturaVentaPDF";
import ClienteFormFields, { RELACIONES } from "./ClienteFormFields";
import { useCupoPreview } from "./useCupoPreview";
import {
  Collapse,
} from "@mui/material";
import KeyboardArrowDownIcon from "@mui/icons-material/KeyboardArrowDown";
import KeyboardArrowUpIcon from "@mui/icons-material/KeyboardArrowUp";

const DEFAULT_NUMERO_CUOTAS = 12;

const defaultCliente = {
  id: null,
  nombre: "",
  documento: "",
  telefono: "",
  direccion: "",
  cupo_credito: "",
  ingreso_base: "",
  obligaciones_mensuales: "",
  referencia_nombre: "",
  referencia_telefono: "",
  referencia_relacion: "",
};

const defaultVenta = () => ({
  cliente_id: "",
  items: [emptyItem()],
  numero_cuotas: DEFAULT_NUMERO_CUOTAS,
  abono_inicial: "",
  fecha: new Date().toISOString().slice(0, 10),
});

function todayISO() {
  return new Date().toISOString().slice(0, 10);
}

function ClienteDetalleContent() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [cliente, setCliente] = useState(null);
  const [ventas, setVentas] = useState([]);
  const [productos, setProductos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [openEdit, setOpenEdit] = useState(false);
  const [editForm, setEditForm] = useState(defaultCliente);
  // En edición ya hay un cupo guardado: no queremos que el preview lo sobreescriba.
  const [cupoTouchedEdit, setCupoTouchedEdit] = useState(true);
  const { preview: editPreview, loading: editPreviewLoading } = useCupoPreview(
    editForm.ingreso_base,
    editForm.obligaciones_mensuales,
  );

  // Filas expandidas en la tabla "Ventas del cliente" (para mostrar cuotas).
  const [expandedRows, setExpandedRows] = useState({});
  const toggleExpand = (ventaId) =>
    setExpandedRows((prev) => ({ ...prev, [ventaId]: !prev[ventaId] }));

  // Auto-rellena el cupo cuando llega un preview nuevo y el admin no lo ha tocado.
  // Declarado aquí (no después de los early returns) para respetar las reglas de hooks.
  useEffect(() => {
    if (editPreview && !cupoTouchedEdit) {
      setEditForm((f) => ({ ...f, cupo_credito: String(editPreview.cupo_total) }));
    }
  }, [editPreview, cupoTouchedEdit]);

  const [openVenta, setOpenVenta] = useState(false);
  const [createVenta, setCreateVenta] = useState(defaultVenta());

  // Capital del modal de creación de venta (derivado de items).
  // Declarado DESPUÉS del useState(createVenta) — sin esto cae en TDZ.
  const capitalCreate = useMemo(
    () => totalDesdeItems(createVenta.items),
    [createVenta.items],
  );
  const { plan: planPreview, loading: planLoading } = usePlanPreview(
    capitalCreate,
    createVenta.numero_cuotas,
    createVenta.fecha,
  );

  const [openAbono, setOpenAbono] = useState(false);
  const [abonoForm, setAbonoForm] = useState({
    venta_id: "",
    fecha: todayISO(),
    monto: "",
  });

  const refetch = async () => {
    const [c, vAll, p] = await Promise.all([
      api.get(`/clientes/${id}`),
      api.get("/ventas"),
      api.get("/productos"),
    ]);
    setCliente(c);
    const propias = (Array.isArray(vAll) ? vAll : [])
      .filter((v) => String(v.cliente_id) === String(id))
      .map(normalizeVenta);
    setVentas(propias);
    setProductos(Array.isArray(p) ? p : []);
  };

  // Carga inicial: cliente + sus ventas + productos
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        await refetch();
      } catch (err) {
        if (cancelled) return;
        if (err.status === 404) {
          // El cliente no existe; dejamos cliente=null para renderizar fallback.
        } else {
          Swal.fire({
            icon: "error",
            title: "No se pudo cargar el cliente",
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const ventasCliente = useMemo(
    () =>
      [...ventas].sort((a, b) =>
        String(b.fecha).localeCompare(String(a.fecha)),
      ),
    [ventas],
  );

  const ventasPendientes = ventasCliente.filter((v) => getSaldo(v) > 0);

  const stats = useMemo(() => {
    const totalComprado = ventasCliente.reduce(
      (s, v) => s + (Number(v.valor_total) || 0),
      0,
    );
    const totalAbonado = ventasCliente.reduce(
      (s, v) => s + sumAbonos(v.abonos),
      0,
    );
    const deuda = ventasCliente.reduce((s, v) => s + getSaldo(v), 0);
    const interesMora = ventasCliente.reduce(
      (s, v) => s + (Number(v.interes_mora) || 0),
      0,
    );
    const enMora = ventasCliente.some((v) => v.tiene_mora);
    const diasMoraMax = ventasCliente.reduce(
      (m, v) => Math.max(m, Number(v.dias_mora) || 0),
      0,
    );
    // Detalle de cuotas vencidas + monto exacto para ponerse al día (auditoría 5.4).
    const cuotasVencidas = [];
    for (const v of ventasCliente) {
      for (const c of v.cuotas || []) {
        const saldoCuota = Math.max(
          0,
          (Number(c.monto_total) || 0) - (Number(c.monto_pagado) || 0),
        );
        // Una cuota está vencida según los indicadores EN VIVO del backend
        // (dias_mora > 0 ⇒ ya venció y aún tiene saldo), NO según `estado`, que es
        // una columna persistida que queda desfasada cuando la cuota vence sin
        // recibir abonos. Usar `estado === "atrasada"` dejaba el "monto para ponerse
        // al día" en $0 aunque hubiera interés de mora acumulado.
        const enMoraCuota = saldoCuota > 0 && Number(c.dias_mora) > 0;
        if (enMoraCuota) {
          cuotasVencidas.push({
            ventaDescripcion: v.descripcion,
            numero: c.numero,
            fecha_vencimiento: c.fecha_vencimiento,
            saldo: saldoCuota,
            interes_mora: Number(c.interes_mora) || 0,
            dias: Number(c.dias_mora) || 0,
          });
        }
      }
    }
    const montoAlDia = cuotasVencidas.reduce(
      (s, c) => s + c.saldo + c.interes_mora,
      0,
    );
    return {
      totalComprado, totalAbonado, deuda, interesMora, enMora, diasMoraMax,
      cuotasVencidas, montoAlDia,
    };
  }, [ventasCliente]);

  const timeline = useMemo(() => {
    const events = [];
    for (const v of ventasCliente) {
      events.push({
        tipo: "venta",
        fecha: v.fecha || "",
        monto: Number(v.valor_total) || 0,
        descripcion: v.descripcion || "(sin descripción)",
        id: `v-${v.id}`,
      });
      for (const a of v.abonos || []) {
        events.push({
          tipo: "abono",
          fecha: a.fecha || "",
          monto: Number(a.monto) || 0,
          descripcion: `Abono — ${v.descripcion || "venta"}`,
          id: `a-${a.id}`,
        });
      }
    }
    return events.sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)));
  }, [ventasCliente]);

  if (loading) {
    return (
      <Box sx={{ p: 4 }}>
        <LinearProgress />
        <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>
          Cargando…
        </Typography>
      </Box>
    );
  }

  if (!cliente) {
    return (
      <Box sx={{ p: { xs: 2, sm: 4 }, maxWidth: 1200, mx: "auto" }}>
        <Paper sx={{ p: 4, textAlign: "center" }}>
          <Typography variant="h6" gutterBottom>
            Cliente no encontrado
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            El cliente con id <b>{id}</b> no existe o fue eliminado.
          </Typography>
          <Button
            variant="contained"
            startIcon={<ArrowBackIcon />}
            onClick={() => navigate("/clientes")}
          >
            Volver a Clientes
          </Button>
        </Paper>
      </Box>
    );
  }

  const cupo = Number(cliente.cupo_credito) || 0;
  const cupoRatio = cupo > 0 ? Math.min(100, (stats.deuda / cupo) * 100) : 0;
  const cupoDisponible = Math.max(0, cupo - stats.deuda);

  const handleOpenEdit = () => {
    setEditForm({ ...defaultCliente, ...cliente });
    // Marca el cupo como "tocado" porque ya tiene un valor del cliente guardado:
    // no queremos que el preview lo sobreescriba al cargar el modal.
    setCupoTouchedEdit(true);
    setOpenEdit(true);
  };

  const setEditField = (key, value) => {
    if (key === "cupo_credito") setCupoTouchedEdit(true);
    if (key === "ingreso_base") {
      // Si el admin cambia el ingreso, queremos que el cupo vuelva a recalcularse.
      // Solo des-tocamos el cupo si el ingreso CAMBIA y el cupo aún no se editó manualmente.
      setCupoTouchedEdit(false);
    }
    setEditForm((f) => ({ ...f, [key]: value }));
  };

  const handleSaveEdit = async () => {
    if (
      !editForm.nombre ||
      !editForm.documento ||
      editForm.cupo_credito === ""
    ) {
      Swal.fire({
        icon: "warning",
        title: "Campos incompletos",
        text: "Nombre, documento y cupo son obligatorios.",
      });
      return;
    }
    if (
      editForm.referencia_relacion &&
      !RELACIONES.includes(editForm.referencia_relacion)
    ) {
      Swal.fire({
        icon: "warning",
        title: "Relación inválida",
        text: `Selecciona una de: ${RELACIONES.join(", ")}.`,
      });
      return;
    }
    setSaving(true);
    try {
      const updated = await api.put(`/clientes/${id}`, {
        nombre: editForm.nombre,
        documento: editForm.documento,
        telefono: editForm.telefono || null,
        direccion: editForm.direccion || null,
        cupo_credito: Number(editForm.cupo_credito),
        ingreso_base:
          editForm.ingreso_base === "" ? null : Number(editForm.ingreso_base),
        obligaciones_mensuales:
          editForm.obligaciones_mensuales === ""
            ? 0
            : Number(editForm.obligaciones_mensuales),
        referencia_nombre: editForm.referencia_nombre || null,
        referencia_telefono: editForm.referencia_telefono || null,
        referencia_relacion: editForm.referencia_relacion || null,
      });
      setCliente(updated);
      setOpenEdit(false);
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

  const handleOpenVenta = async () => {
    // Refresca productos antes de abrir, para tener el stock más actualizado.
    try {
      const p = await api.get("/productos");
      setProductos(Array.isArray(p) ? p : []);
    } catch {
      /* seguimos con lo que ya hay */
    }
    setCreateVenta({ ...defaultVenta(), cliente_id: String(id), fecha: todayISO() });
    setOpenVenta(true);
  };

  const handleSaveVenta = async () => {
    if (!createVenta.fecha) {
      Swal.fire({ icon: "warning", title: "Completa la fecha." });
      return;
    }
    const v = validateItems(createVenta.items);
    if (!v.ok) {
      Swal.fire({ icon: "warning", title: "Revisa los productos", text: v.message });
      return;
    }
    const abonoIni =
      createVenta.abono_inicial === "" ? 0 : Number(createVenta.abono_inicial);
    if (abonoIni < 0 || abonoIni > v.total) {
      Swal.fire({
        icon: "warning",
        title: "Abono inicial inválido",
        text: "Debe estar entre 0 y el total de la venta.",
      });
      return;
    }
    // El aviso de cupo ya está visible dentro del modal (Alert en vivo),
    // así que no interrumpimos con un SweetAlert adicional.
    setSaving(true);
    try {
      await api.post("/ventas", {
        cliente_id: Number(id),
        fecha: createVenta.fecha,
        numero_cuotas: Number(createVenta.numero_cuotas) || DEFAULT_NUMERO_CUOTAS,
        abono_inicial: abonoIni > 0 ? abonoIni : 0,
        items: itemsToPayload(createVenta.items),
      });
      // Re-fetch para refrescar stock + ventas del cliente.
      await refetch();
      setOpenVenta(false);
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

  const handleCancelarVenta = async (venta) => {
    const tieneItems = (venta.items?.length || 0) > 0;
    const ok = await Swal.fire({
      icon: "warning",
      title: "¿Cancelar esta venta?",
      html: tieneItems
        ? "Se eliminará la venta <b>y se devolverá el stock</b> de los productos vendidos."
        : "Se eliminará la venta. Esta acción no se puede deshacer.",
      showCancelButton: true,
      confirmButtonText: "Sí, cancelar venta",
      cancelButtonText: "Volver",
      confirmButtonColor: "#d33",
    });
    if (!ok.isConfirmed) return;
    setSaving(true);
    try {
      await api.del(`/ventas/${venta.id}`);
      await refetch();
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

  const handleOpenAbono = () => {
    if (ventasPendientes.length === 0) {
      Swal.fire({
        icon: "info",
        title: "Sin saldos pendientes",
        text: "Este cliente no tiene ventas con saldo por cobrar.",
      });
      return;
    }
    setAbonoForm({
      venta_id: String(ventasPendientes[0].id),
      fecha: todayISO(),
      monto: "",
    });
    setOpenAbono(true);
  };

  const handleSaveAbono = async () => {
    const monto = Number(abonoForm.monto);
    if (!abonoForm.venta_id || !abonoForm.fecha) {
      Swal.fire({ icon: "warning", title: "Selecciona venta y fecha." });
      return;
    }
    if (Number.isNaN(monto) || monto <= 0) {
      Swal.fire({ icon: "warning", title: "Monto inválido" });
      return;
    }
    const venta = ventas.find((v) => String(v.id) === String(abonoForm.venta_id));
    if (!venta) return;
    const saldoActual = getSaldo(venta);
    if (monto > saldoActual + 0.0001) {
      Swal.fire({
        icon: "warning",
        title: "Abono demasiado alto",
        text: `El saldo pendiente de esa venta es ${formatMoney(saldoActual)}.`,
      });
      return;
    }
    setSaving(true);
    try {
      const resp = await api.post(`/ventas/${venta.id}/abonos`, {
        fecha: abonoForm.fecha,
        monto,
      });
      const norm = normalizeVenta(resp.venta);
      setVentas((prev) => prev.map((v) => (v.id === norm.id ? norm : v)));
      setOpenAbono(false);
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

  const handleDescargarPDF = () => {
    try {
      generarEstadoCuentaPDF(cliente, ventasCliente);
      Swal.fire({
        icon: "success",
        title: "Estado de cuenta generado",
        toast: true,
        position: "top-end",
        timer: 2200,
        showConfirmButton: false,
      });
    } catch (err) {
      Swal.fire({
        icon: "error",
        title: "No se pudo generar el PDF",
        text: err?.message || String(err),
      });
    }
  };

  const handleEnviarWhatsApp = () => {
    if (ventasPendientes.length === 0) {
      Swal.fire({
        icon: "info",
        title: "Sin deuda",
        text: "Este cliente no tiene saldos pendientes para cobrar.",
      });
      return;
    }
    const result = abrirWhatsappCobro(cliente, ventasCliente);
    if (!result.ok) {
      Swal.fire({ icon: "warning", title: "WhatsApp", text: result.error });
    }
  };

  return (
    <Box sx={{ p: { xs: 2, sm: 3, md: 4 }, maxWidth: 1400, mx: "auto" }}>
      <Stack
        direction="row"
        alignItems="center"
        spacing={1.5}
        sx={{ mb: 2, color: "text.secondary" }}
      >
        <IconButton size="small" component={Link} to="/clientes">
          <ArrowBackIcon />
        </IconButton>
        <Typography variant="body2">
          <Link to="/clientes" style={{ color: "inherit" }}>
            Clientes
          </Link>{" "}
          / <b style={{ color: "#1f2937" }}>{cliente.nombre}</b>
        </Typography>
      </Stack>

      <Paper
        sx={{
          p: { xs: 2, sm: 3 },
          mb: 3,
          borderRadius: 3,
          border: "1px solid",
          borderColor: "divider",
          display: "flex",
          gap: 2,
          alignItems: { xs: "flex-start", sm: "center" },
          flexDirection: { xs: "column", sm: "row" },
        }}
      >
        <Avatar
          sx={{
            bgcolor: "primary.main",
            width: 64,
            height: 64,
            fontSize: "1.6rem",
            fontWeight: 800,
          }}
        >
          {cliente.nombre.charAt(0).toUpperCase()}
        </Avatar>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography variant="h5" fontWeight={800} noWrap>
            {cliente.nombre}
          </Typography>
          <Stack
            direction="row"
            spacing={2}
            flexWrap="wrap"
            useFlexGap
            sx={{ mt: 0.5, color: "text.secondary", fontSize: "0.85rem" }}
          >
            <Stack direction="row" alignItems="center" spacing={0.5}>
              <BadgeIcon fontSize="inherit" />
              <span>{cliente.documento}</span>
            </Stack>
            <Stack direction="row" alignItems="center" spacing={0.5}>
              <PhoneIcon fontSize="inherit" />
              <span>{cliente.telefono}</span>
            </Stack>
            <Stack direction="row" alignItems="center" spacing={0.5}>
              <HomeIcon fontSize="inherit" />
              <span>{cliente.direccion}</span>
            </Stack>
          </Stack>
        </Box>
        <Stack direction="row" spacing={1}>
          <Button variant="outlined" startIcon={<EditIcon />} onClick={handleOpenEdit}>
            Editar
          </Button>
        </Stack>
      </Paper>

      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: { xs: "1fr", md: "2fr 3fr" },
          gap: 2,
          mb: 3,
        }}
      >
        <Paper sx={{ p: 3, borderRadius: 3, border: "1px solid", borderColor: "divider" }}>
          <Typography variant="subtitle2" color="text.secondary" fontWeight={700}>
            CUPO DE CRÉDITO
          </Typography>
          <Typography variant="h4" fontWeight={800} sx={{ mt: 1 }}>
            {formatMoney(cupo)}
          </Typography>
          <LinearProgress
            variant="determinate"
            value={cupoRatio}
            color={cupoRatio >= 100 ? "error" : cupoRatio >= 80 ? "warning" : "primary"}
            sx={{ height: 10, borderRadius: 5, mt: 2 }}
          />
          <Stack
            direction="row"
            justifyContent="space-between"
            sx={{ mt: 1.5, fontSize: "0.85rem" }}
          >
            <Box>
              <Typography variant="caption" color="text.secondary" display="block">
                Deuda actual
              </Typography>
              <Typography variant="body2" fontWeight={700} color="warning.dark">
                {formatMoney(stats.deuda)}
              </Typography>
            </Box>
            <Box sx={{ textAlign: "right" }}>
              <Typography variant="caption" color="text.secondary" display="block">
                Disponible
              </Typography>
              <Typography variant="body2" fontWeight={700} color="success.dark">
                {formatMoney(cupoDisponible)}
              </Typography>
            </Box>
          </Stack>
          {cupoRatio >= 100 && cupo > 0 && (
            <Chip
              size="small"
              color="error"
              label="Cupo superado"
              sx={{ mt: 1.5 }}
            />
          )}
        </Paper>

        <Box
          sx={{
            display: "grid",
            gridTemplateColumns: { xs: "1fr", sm: "repeat(3, 1fr)" },
            gap: 2,
          }}
        >
          <Paper
            sx={{ p: 2.5, borderRadius: 3, border: "1px solid", borderColor: "divider" }}
          >
            <Typography variant="caption" color="text.secondary" fontWeight={700}>
              DEUDA TOTAL
            </Typography>
            <Typography variant="h5" fontWeight={800} sx={{ mt: 0.5 }} color="warning.dark">
              {formatMoney(stats.deuda)}
            </Typography>
            <Typography variant="caption" color="text.secondary">
              {ventasPendientes.length} ventas pendientes
            </Typography>
          </Paper>
          <Paper
            sx={{ p: 2.5, borderRadius: 3, border: "1px solid", borderColor: "divider" }}
          >
            <Typography variant="caption" color="text.secondary" fontWeight={700}>
              COMPRADO HISTÓRICO
            </Typography>
            <Typography variant="h5" fontWeight={800} sx={{ mt: 0.5 }}>
              {formatMoney(stats.totalComprado)}
            </Typography>
            <Typography variant="caption" color="text.secondary">
              {ventasCliente.length} ventas totales
            </Typography>
          </Paper>
          <Paper
            sx={{ p: 2.5, borderRadius: 3, border: "1px solid", borderColor: "divider" }}
          >
            <Typography variant="caption" color="text.secondary" fontWeight={700}>
              ABONADO HISTÓRICO
            </Typography>
            <Typography
              variant="h5"
              fontWeight={800}
              sx={{ mt: 0.5 }}
              color="success.dark"
            >
              {formatMoney(stats.totalAbonado)}
            </Typography>
            <Typography variant="caption" color="text.secondary">
              Suma de todos los abonos
            </Typography>
          </Paper>
        </Box>
      </Box>

      {/* Información financiera del cliente: ingreso reportado + persona de referencia */}
      <Paper
        sx={{
          p: 2.5,
          mb: 3,
          borderRadius: 3,
          border: "1px solid",
          borderColor: "divider",
        }}
      >
        <Typography variant="subtitle1" fontWeight={700} sx={{ mb: 1.5 }}>
          Información adicional
        </Typography>
        <Box
          sx={{
            display: "grid",
            gridTemplateColumns: { xs: "1fr", sm: "1fr 2fr" },
            gap: 2,
          }}
        >
          <Box>
            <Typography variant="caption" color="text.secondary" fontWeight={700}>
              INGRESO BASE REPORTADO
            </Typography>
            <Typography variant="body1" fontWeight={700} sx={{ mt: 0.25 }}>
              {cliente.ingreso_base != null
                ? formatMoney(cliente.ingreso_base)
                : "—"}
            </Typography>
            {cliente.ingreso_base != null && (
              <Typography variant="caption" color="text.secondary">
                Cuota máx. estimada:{" "}
                {formatMoney(Number(cliente.ingreso_base) * 0.25)}
              </Typography>
            )}
          </Box>
          <Box>
            <Typography variant="caption" color="text.secondary" fontWeight={700}>
              PERSONA DE REFERENCIA
            </Typography>
            {cliente.referencia_nombre ? (
              <Box sx={{ mt: 0.25 }}>
                <Typography variant="body1" fontWeight={700}>
                  {cliente.referencia_nombre}
                </Typography>
                <Stack
                  direction="row"
                  spacing={2}
                  flexWrap="wrap"
                  sx={{ mt: 0.25, color: "text.secondary" }}
                >
                  {cliente.referencia_telefono && (
                    <Typography variant="caption">
                      Tel.: {cliente.referencia_telefono}
                    </Typography>
                  )}
                  {cliente.referencia_relacion && (
                    <Chip
                      size="small"
                      label={cliente.referencia_relacion}
                      variant="outlined"
                    />
                  )}
                </Stack>
              </Box>
            ) : (
              <Typography variant="body2" color="text.secondary" sx={{ mt: 0.25 }}>
                Sin referencia registrada
              </Typography>
            )}
          </Box>
        </Box>
      </Paper>

      {stats.enMora && (
        <Alert severity="error" sx={{ mb: 2 }}>
          <Typography variant="body2" sx={{ mb: 0.5 }}>
            <b>Cliente en mora</b> ({stats.diasMoraMax} días de atraso máximo). No se le
            pueden registrar nuevas ventas hasta ponerse al día.
          </Typography>
          <Typography variant="body2" sx={{ mb: 1 }}>
            Monto exacto para ponerse al día:{" "}
            <b>{formatMoney(stats.montoAlDia)}</b>{" "}
            <Typography component="span" variant="caption" color="text.secondary">
              (saldo de cuotas vencidas + interés de mora {formatMoney(stats.interesMora)})
            </Typography>
          </Typography>
          {stats.cuotasVencidas.length > 0 && (
            <Box component="ul" sx={{ m: 0, pl: 2.5 }}>
              {stats.cuotasVencidas.slice(0, 6).map((c, i) => (
                <Typography component="li" variant="caption" key={i}>
                  Cuota #{c.numero} ({c.fecha_vencimiento}, {c.dias}d):{" "}
                  saldo {formatMoney(c.saldo)} + mora {formatMoney(c.interes_mora)}
                </Typography>
              ))}
            </Box>
          )}
        </Alert>
      )}

      <Stack
        direction={{ xs: "column", sm: "row" }}
        spacing={1.5}
        sx={{ mb: 3 }}
        flexWrap="wrap"
        useFlexGap
      >
        <Tooltip title={stats.enMora ? "Cliente en mora: no se le puede vender" : ""}>
          <span>
            <Button
              variant="contained"
              color="primary"
              startIcon={<AddCardIcon />}
              onClick={handleOpenVenta}
              disabled={stats.enMora}
            >
              Nueva venta
            </Button>
          </span>
        </Tooltip>
        <Button
          variant="contained"
          color="success"
          startIcon={<PaymentsIcon />}
          onClick={handleOpenAbono}
        >
          Registrar abono
        </Button>
        <Tooltip title="Abre WhatsApp con un resumen de la deuda">
          <span>
            <Button
              variant="outlined"
              color="success"
              startIcon={<WhatsAppIcon />}
              onClick={handleEnviarWhatsApp}
            >
              WhatsApp
            </Button>
          </span>
        </Tooltip>
        <Button
          variant="outlined"
          startIcon={<PictureAsPdfIcon />}
          onClick={handleDescargarPDF}
        >
          Estado de cuenta (PDF)
        </Button>
      </Stack>

      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: { xs: "1fr", lg: "3fr 2fr" },
          gap: 2,
        }}
      >
        <Paper sx={{ borderRadius: 3, border: "1px solid", borderColor: "divider" }}>
          <Box sx={{ p: 2.5, pb: 1 }}>
            <Typography variant="subtitle1" fontWeight={700}>
              Ventas del cliente
            </Typography>
            <Typography variant="caption" color="text.secondary">
              {ventasCliente.length} en total · {ventasPendientes.length} pendientes
            </Typography>
          </Box>
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell sx={{ width: 40 }} />
                  <TableCell>Fecha</TableCell>
                  <TableCell>Descripción</TableCell>
                  <TableCell>Plan</TableCell>
                  <TableCell align="right">Total a pagar</TableCell>
                  <TableCell align="right">Saldo</TableCell>
                  <TableCell>Estado</TableCell>
                  <TableCell align="right">Acciones</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {ventasCliente.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={8} align="center" sx={{ py: 4 }}>
                      <Typography variant="body2" color="text.secondary">
                        Este cliente aún no tiene ventas registradas.
                      </Typography>
                    </TableCell>
                  </TableRow>
                ) : (
                  ventasCliente.map((v) => {
                    const saldo = getSaldo(v);
                    const expanded = Boolean(expandedRows[v.id]);
                    const tieneCuotas = Array.isArray(v.cuotas) && v.cuotas.length > 0;
                    // En vivo (dias_mora > 0 + saldo), no por `estado` persistido,
                    // que puede quedar desfasado si la cuota vence sin recibir abonos.
                    const cuotasAtrasadas = tieneCuotas
                      ? v.cuotas.filter(
                          (c) =>
                            Number(c.dias_mora) > 0 &&
                            (Number(c.monto_total) || 0) -
                              (Number(c.monto_pagado) || 0) >
                              0,
                        ).length
                      : 0;
                    return (
                      <React.Fragment key={v.id}>
                        <TableRow hover>
                          <TableCell>
                            {tieneCuotas && (
                              <IconButton
                                size="small"
                                onClick={() => toggleExpand(v.id)}
                                aria-label={expanded ? "ocultar cuotas" : "ver cuotas"}
                              >
                                {expanded ? <KeyboardArrowUpIcon /> : <KeyboardArrowDownIcon />}
                              </IconButton>
                            )}
                          </TableCell>
                          <TableCell>{v.fecha || "—"}</TableCell>
                          <TableCell sx={{ maxWidth: 220 }}>
                            <Typography variant="body2" noWrap title={v.descripcion}>
                              {v.descripcion}
                            </Typography>
                          </TableCell>
                          <TableCell>
                            {tieneCuotas ? (
                              <Stack direction="row" spacing={0.5} alignItems="center">
                                <Chip
                                  size="small"
                                  variant="outlined"
                                  label={`${v.numero_cuotas} cuotas`}
                                />
                                {cuotasAtrasadas > 0 && (
                                  <Chip
                                    size="small"
                                    color="error"
                                    label={`${cuotasAtrasadas} en mora`}
                                  />
                                )}
                              </Stack>
                            ) : (
                              <Typography variant="caption" color="text.secondary">
                                Sin plan
                              </Typography>
                            )}
                          </TableCell>
                          <TableCell align="right">{formatMoney(v.monto_a_pagar)}</TableCell>
                          <TableCell align="right">{formatMoney(saldo)}</TableCell>
                          <TableCell>
                            {saldo <= 0 ? (
                              <Chip size="small" color="success" variant="outlined" label="Pagada" />
                            ) : v.tiene_mora ? (
                              <Chip size="small" color="error" label="En mora" />
                            ) : (
                              <Chip size="small" color="warning" variant="outlined" label="Pendiente" />
                            )}
                          </TableCell>
                          <TableCell align="right">
                            <Tooltip title={v.numero_factura ? `Descargar comprobante ${v.numero_factura}` : "Emitir y descargar comprobante"}>
                              <span>
                                <IconButton
                                  size="small"
                                  color="primary"
                                  onClick={async () => {
                                    const result = await descargarFacturaVenta(v, cliente);
                                    if (!result.ok) {
                                      Swal.fire({
                                        icon: "error",
                                        title: "No se pudo generar el comprobante",
                                        text: result.error,
                                      });
                                    } else if (!v.numero_factura) {
                                      // La emisión refrescó la venta en el back;
                                      // refrescamos en el front para mostrar el número.
                                      await refetch();
                                    }
                                  }}
                                  disabled={saving}
                                >
                                  <PictureAsPdfIcon fontSize="small" />
                                </IconButton>
                              </span>
                            </Tooltip>
                            <Tooltip title="Cancelar venta (devuelve stock)">
                              <span>
                                <IconButton
                                  size="small"
                                  color="error"
                                  onClick={() => handleCancelarVenta(v)}
                                  disabled={saving}
                                >
                                  <DeleteIcon fontSize="small" />
                                </IconButton>
                              </span>
                            </Tooltip>
                          </TableCell>
                        </TableRow>
                        {tieneCuotas && (
                          <TableRow>
                            <TableCell colSpan={8} sx={{ p: 0, borderBottom: expanded ? undefined : "none" }}>
                              <Collapse in={expanded} timeout="auto" unmountOnExit>
                                <Box sx={{ p: 2, bgcolor: "action.hover" }}>
                                  <Typography variant="caption" color="text.secondary" display="block" sx={{ mb: 1 }}>
                                    Plan: {v.numero_cuotas} cuotas · tasa{" "}
                                    {(Number(v.tasa_interes_ea) * 100).toFixed(2)}% E.A.
                                  </Typography>
                                  <CuotasTable cuotas={v.cuotas} />
                                </Box>
                              </Collapse>
                            </TableCell>
                          </TableRow>
                        )}
                      </React.Fragment>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </TableContainer>
        </Paper>

        <Paper sx={{ p: 2.5, borderRadius: 3, border: "1px solid", borderColor: "divider" }}>
          <Typography variant="subtitle1" fontWeight={700}>
            Historial de movimientos
          </Typography>
          <Typography variant="caption" color="text.secondary" display="block" sx={{ mb: 1.5 }}>
            Ventas y abonos ordenados por fecha
          </Typography>
          {timeline.length === 0 ? (
            <Box sx={{ py: 3, textAlign: "center" }}>
              <Typography variant="body2" color="text.secondary">
                Sin movimientos registrados.
              </Typography>
            </Box>
          ) : (
            <List dense disablePadding sx={{ maxHeight: 420, overflow: "auto" }}>
              {timeline.map((ev, idx) => (
                <React.Fragment key={ev.id}>
                  {idx > 0 && <Divider component="li" />}
                  <ListItem disableGutters sx={{ py: 1.25 }}>
                    <ListItemAvatar>
                      <Avatar
                        sx={{
                          bgcolor:
                            ev.tipo === "venta" ? "warning.light" : "success.light",
                          color:
                            ev.tipo === "venta" ? "warning.dark" : "success.dark",
                          width: 36,
                          height: 36,
                        }}
                      >
                        {ev.tipo === "venta" ? (
                          <ShoppingCartIcon fontSize="small" />
                        ) : (
                          <PaymentsIcon fontSize="small" />
                        )}
                      </Avatar>
                    </ListItemAvatar>
                    <ListItemText
                      disableTypography
                      primary={
                        <Stack direction="row" justifyContent="space-between" alignItems="center">
                          <Typography variant="body2" fontWeight={600} noWrap>
                            {ev.tipo === "venta" ? "Compra a crédito" : "Abono"}
                          </Typography>
                          <Typography
                            variant="body2"
                            fontWeight={700}
                            color={ev.tipo === "venta" ? "warning.dark" : "success.dark"}
                          >
                            {ev.tipo === "venta" ? "+" : "-"}
                            {formatMoney(ev.monto)}
                          </Typography>
                        </Stack>
                      }
                      secondary={
                        <Typography variant="caption" color="text.secondary" noWrap>
                          {ev.fecha || "—"} · {ev.descripcion}
                        </Typography>
                      }
                    />
                  </ListItem>
                </React.Fragment>
              ))}
            </List>
          )}
        </Paper>
      </Box>

      <Dialog open={openEdit} onClose={() => setOpenEdit(false)} fullWidth maxWidth="md">
        <DialogTitle>Editar cliente</DialogTitle>
        <DialogContent>
          <ClienteFormFields
            form={editForm}
            setField={setEditField}
            preview={editPreview}
            previewLoading={editPreviewLoading}
            referenciaOpcional
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setOpenEdit(false)}>Cancelar</Button>
          <Button onClick={handleSaveEdit} variant="contained" disabled={saving}>
            Guardar cambios
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={openVenta} onClose={() => setOpenVenta(false)} fullWidth maxWidth="md">
        <DialogTitle>Nueva venta — {cliente.nombre}</DialogTitle>
        <DialogContent>
          {/* Estado actual del cupo, en vivo */}
          {(() => {
            const total = totalDesdeItems(createVenta.items);
            const abonoIni = Number(createVenta.abono_inicial) || 0;
            const saldoNueva = Math.max(0, total - abonoIni);
            const deudaResultante = stats.deuda + saldoNueva;
            const excede = cupo > 0 && deudaResultante > cupo;
            return (
              <Box
                sx={{
                  display: "grid",
                  gridTemplateColumns: { xs: "1fr", sm: "repeat(3, 1fr)" },
                  gap: 1,
                  mb: 1.5,
                  p: 1.5,
                  borderRadius: 2,
                  bgcolor: "action.hover",
                  border: "1px solid",
                  borderColor: "divider",
                }}
              >
                <Box>
                  <Typography variant="caption" color="text.secondary" display="block">
                    Cupo
                  </Typography>
                  <Typography variant="body2" fontWeight={700}>
                    {formatMoney(cupo)}
                  </Typography>
                </Box>
                <Box>
                  <Typography variant="caption" color="text.secondary" display="block">
                    Deuda actual
                  </Typography>
                  <Typography variant="body2" fontWeight={700} color="warning.dark">
                    {formatMoney(stats.deuda)}
                  </Typography>
                </Box>
                <Box>
                  <Typography variant="caption" color="text.secondary" display="block">
                    {total > 0 ? "Deuda tras esta venta" : "Cupo disponible"}
                  </Typography>
                  <Typography
                    variant="body2"
                    fontWeight={700}
                    color={excede ? "error.main" : "success.dark"}
                  >
                    {total > 0
                      ? formatMoney(deudaResultante)
                      : formatMoney(Math.max(0, cupo - stats.deuda))}
                  </Typography>
                </Box>
                {excede && (
                  <Alert severity="error" sx={{ gridColumn: "1 / -1", mt: 0.5 }}>
                    Esta venta supera el cupo disponible del cliente y será rechazada al
                    guardarla. Reduce el monto, sube el abono inicial o registra los abonos
                    pendientes para liberar cupo.
                  </Alert>
                )}
              </Box>
            );
          })()}

          <ItemsEditor
            items={createVenta.items}
            productos={productos}
            onChange={(newItems) =>
              setCreateVenta({ ...createVenta, items: newItems })
            }
          />

          <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5} sx={{ mt: 2 }}>
            <FormControl size="small" sx={{ minWidth: 180 }}>
              <InputLabel id="cdet-cuotas-label">Número de cuotas</InputLabel>
              <Select
                labelId="cdet-cuotas-label"
                label="Número de cuotas"
                value={createVenta.numero_cuotas}
                onChange={(e) =>
                  setCreateVenta({ ...createVenta, numero_cuotas: Number(e.target.value) })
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
              value={createVenta.fecha}
              onChange={(e) => setCreateVenta({ ...createVenta, fecha: e.target.value })}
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
            value={createVenta.abono_inicial}
            onChange={(e) =>
              setCreateVenta({ ...createVenta, abono_inicial: e.target.value })
            }
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setOpenVenta(false)}>Cancelar</Button>
          <Button onClick={handleSaveVenta} variant="contained" disabled={saving}>
            Registrar venta
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={openAbono} onClose={() => setOpenAbono(false)} fullWidth maxWidth="sm">
        <DialogTitle>Registrar abono — {cliente.nombre}</DialogTitle>
        <DialogContent>
          <FormControl fullWidth margin="dense">
            <InputLabel id="venta-abono">Venta a la que se aplica</InputLabel>
            <Select
              labelId="venta-abono"
              label="Venta a la que se aplica"
              value={abonoForm.venta_id}
              onChange={(e) =>
                setAbonoForm({ ...abonoForm, venta_id: e.target.value })
              }
            >
              {ventasPendientes.map((v) => (
                <MenuItem key={v.id} value={String(v.id)}>
                  {(v.fecha || "—")} · {v.descripcion?.slice(0, 30)} — saldo {formatMoney(getSaldo(v))}
                </MenuItem>
              ))}
            </Select>
          </FormControl>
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
              abonoForm.venta_id
                ? `Saldo de la venta seleccionada: ${formatMoney(
                    getSaldo(
                      ventas.find((v) => String(v.id) === String(abonoForm.venta_id)) || {},
                    ),
                  )}`
                : "Selecciona una venta para ver su saldo."
            }
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setOpenAbono(false)}>Cancelar</Button>
          <Button onClick={handleSaveAbono} variant="contained" disabled={saving}>
            Registrar abono
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}

export default function ClienteDetalle() {
  return <BoxAdmin content={<ClienteDetalleContent />} />;
}
