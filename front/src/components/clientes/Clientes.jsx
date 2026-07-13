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
  Tooltip,
} from "@mui/material";
import VisibilityIcon from "@mui/icons-material/Visibility";
import EditIcon from "@mui/icons-material/Edit";
import DeleteIcon from "@mui/icons-material/Delete";
import FirstPageIcon from "@mui/icons-material/FirstPage";
import LastPageIcon from "@mui/icons-material/LastPage";
import BoxAdmin from "../BoxAdmin/BoxAdmin";
import Swal from "sweetalert2";
import { useNavigate } from "react-router-dom";
import { api, extractValidationMessage } from "../../utils/api";
import { formatMoney } from "../../utils/ventasFinance";
import ClienteFormFields, { RELACIONES } from "./ClienteFormFields";
import { useCupoPreview } from "./useCupoPreview";

const defaultCliente = {
  id: null,
  nombre: "",
  documento: "",
  telefono: "",
  direccion: "",
  cupo_credito: "",
  latitud: "",
  longitud: "",
  ingreso_base: "",
  obligaciones_mensuales: "",
  referencia_nombre: "",
  referencia_telefono: "",
  referencia_relacion: "",
  autorizacion_datos: false,
  referencia_autoriza: false,
};

// 🔥 Obtener ubicación del navegador
const getLocation = () =>
  new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      return reject("Geolocalización no soportada");
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        resolve({
          latitud: pos.coords.latitude,
          longitud: pos.coords.longitude,
        });
      },
      (err) => reject(err),
      { enableHighAccuracy: true, timeout: 5000 }
    );
  });

const ClientesGestion = () => {
  const navigate = useNavigate();
  const [items, setItems] = useState([]);
  const [filtered, setFiltered] = useState([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(5);
  const [openRegistrar, setOpenRegistrar] = useState(false);
  const [openEditar, setOpenEditar] = useState(false);
  const [selectedId, setSelectedId] = useState(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [form, setForm] = useState(defaultCliente);
  // Controla auto-rellenado del cupo cuando llega un nuevo preview.
  // Se vuelve true en cuanto el usuario tipea en el campo cupo_credito
  // (o cuando abrimos el modal de edición y ya hay un cupo guardado).
  const [cupoTouched, setCupoTouched] = useState(false);
  const [saving, setSaving] = useState(false);

  const { preview, loading: previewLoading } = useCupoPreview(
    form.ingreso_base,
    form.obligaciones_mensuales,
  );

  // Auto-rellena el cupo con el preaprobado mientras el usuario no lo haya tocado.
  useEffect(() => {
    if (preview && !cupoTouched) {
      setForm((f) => ({ ...f, cupo_credito: String(preview.cupo_total) }));
    }
  }, [preview, cupoTouched]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const data = await api.get("/clientes");
        if (cancelled) return;
        const list = Array.isArray(data) ? data : [];
        setItems(list);
        setFiltered(list);
      } catch (err) {
        Swal.fire({
          icon: "error",
          title: "No se pudieron cargar clientes",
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
    setFiltered(
      items.filter(
        (c) =>
          String(c.nombre).toLowerCase().includes(searchTerm) ||
          String(c.documento).toLowerCase().includes(searchTerm) ||
          String(c.telefono).toLowerCase().includes(searchTerm) ||
          String(c.direccion).toLowerCase().includes(searchTerm)
      )
    );
    setPage(0);
  }, [searchTerm, items]);

  const handleChangePage = (_, newPage) => setPage(newPage);
  const handleChangeRowsPerPage = (e) => {
    setRowsPerPage(+e.target.value);
    setPage(0);
  };

  const handleFirst = () => setPage(0);
  const handleLast = () =>
    setPage(Math.max(0, Math.ceil(filtered.length / rowsPerPage) - 1));

  /**
   * Setter genérico para los campos del formulario. Marca cupoTouched=true
   * si el usuario edita manualmente cupo_credito, para que el auto-fill
   * del preview no sobreescriba lo que está digitando.
   */
  const setField = (key, value) => {
    if (key === "cupo_credito") setCupoTouched(true);
    setForm((f) => ({ ...f, [key]: value }));
  };

  const validate = ({ requireReferencia }) => {
    const requeridos = [
      ["nombre", form.nombre],
      ["documento", form.documento],
      ["cupo_credito", form.cupo_credito],
      ["ingreso_base", form.ingreso_base],
    ];
    if (requireReferencia) {
      requeridos.push(
        ["referencia_nombre", form.referencia_nombre],
        ["referencia_relacion", form.referencia_relacion],
      );
    }
    const falta = requeridos.find(([, v]) => v === "" || v == null);
    if (falta) {
      Swal.fire({
        icon: "warning",
        title: "Campos incompletos",
        text: `Completa el campo: ${falta[0].replace(/_/g, " ")}.`,
      });
      return false;
    }
    if (
      form.referencia_relacion &&
      !RELACIONES.includes(form.referencia_relacion)
    ) {
      Swal.fire({
        icon: "warning",
        title: "Relación inválida",
        text: `Selecciona una de: ${RELACIONES.join(", ")}.`,
      });
      return false;
    }
    // Habeas Data: al crear, ambas autorizaciones son obligatorias (auditoría 3.1).
    if (requireReferencia && (!form.autorizacion_datos || !form.referencia_autoriza)) {
      Swal.fire({
        icon: "warning",
        title: "Falta la autorización de datos",
        text: "Debes marcar la autorización de tratamiento de datos del cliente y de la persona de referencia.",
      });
      return false;
    }
    return true;
  };

  const buildPayload = ({ incluirConsentimiento = false } = {}) => ({
    nombre: form.nombre,
    documento: form.documento,
    telefono: form.telefono || null,
    direccion: form.direccion || null,
    cupo_credito: Number(form.cupo_credito),
    latitud: form.latitud,
    longitud: form.longitud,
  });

  // 🟢 CREAR CLIENTE CON UBICACIÓN
  const handleAdd = async () => {
    if (!validate()) return;

    setSaving(true);
    try {
      let location = { latitud: null, longitud: null };

      try {
        location = await getLocation();
      } catch (e) {
        console.log("Ubicación no disponible");
      }

      const created = await api.post("/clientes", {
        ...buildPayload(),
        ...location,
      });

    ingreso_base: form.ingreso_base === "" ? null : Number(form.ingreso_base),
    obligaciones_mensuales:
      form.obligaciones_mensuales === "" ? 0 : Number(form.obligaciones_mensuales),
    referencia_nombre: form.referencia_nombre || null,
    referencia_telefono: form.referencia_telefono || null,
    referencia_relacion: form.referencia_relacion || null,
    ...(incluirConsentimiento
      ? {
          autorizacion_datos: Boolean(form.autorizacion_datos),
          referencia_autoriza: Boolean(form.referencia_autoriza),
        }
      : {}),
  });

  const handleOpenRegistrar = () => {
    setForm(defaultCliente);
    setCupoTouched(false);
    setOpenRegistrar(true);
  };

  const handleAdd = async () => {
    if (!validate({ requireReferencia: true })) return;
    setSaving(true);
    try {
      const created = await api.post("/clientes", buildPayload({ incluirConsentimiento: true }));
      setItems((prev) => [created, ...prev]);
      setOpenRegistrar(false);
      setForm(defaultCliente);
      setCupoTouched(false);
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

  const handleOpenEditar = (cliente) => {
    setForm({ ...defaultCliente, ...cliente });
    setSelectedId(cliente.id);
    // Si el cliente ya tiene cupo guardado, no queremos sobreescribirlo con el preview.
    setCupoTouched(true);
    setOpenEditar(true);
  };

  const handleEdit = async () => {
    if (!validate({ requireReferencia: false })) return;
    setSaving(true);
    try {
      const updated = await api.put(`/clientes/${selectedId}`, buildPayload());
      setItems((prev) =>
        prev.map((c) => (c.id === selectedId ? updated : c)),
      );
      setOpenEditar(false);
      setSelectedId(null);
      setForm(defaultCliente);
      setCupoTouched(false);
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

  const handleDelete = async (cliente) => {
    const ok = await Swal.fire({
      icon: "warning",
      title: "¿Eliminar cliente?",
      text: `Se eliminará ${cliente.nombre}`,
      showCancelButton: true,
      confirmButtonText: "Sí, eliminar",
    });
    if (!ok.isConfirmed) return;

    setSaving(true);
    try {
      await api.del(`/clientes/${cliente.id}`);
      setItems((prev) => prev.filter((c) => c.id !== cliente.id));
    } finally {
      setSaving(false);
    }
  };

  const handleEdit = async () => {
    if (!validate()) return;

    setSaving(true);
    try {
      const updated = await api.put(`/clientes/${selectedId}`, buildPayload());

      setItems((prev) =>
        prev.map((c) => (c.id === selectedId ? updated : c))
      );

      setOpenEditar(false);
      setSelectedId(null);
      setForm(defaultCliente);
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
    <Box p={4}>
      <Box display="flex" justifyContent="space-between" mb={2}>
        <Button
          variant="contained"
          onClick={() => {
            setForm(defaultCliente);
            setOpen(true);
          }}
        >
  return (
    <Box p={4}>
      <Box
        display="flex"
        justifyContent="space-between"
        alignItems="center"
        mb={4}
        flexWrap="wrap"
        gap={2}
      >
        <Button variant="contained" color="primary" onClick={handleOpenRegistrar}>
          Registrar cliente
        </Button>

        <Typography variant="h4">Clientes</Typography>

        <TextField
          size="small"
          placeholder="Buscar..."
          onChange={(e) => setSearchTerm(e.target.value.toLowerCase())}
        />
      </Box>

      <TableContainer component={Paper}>
        <Table>
          <TableHead>
            <TableRow>
              <TableCell>Nombre</TableCell>
              <TableCell>Documento</TableCell>
              <TableCell>Teléfono</TableCell>
              <TableCell>Dirección</TableCell>
              <TableCell>Cupo</TableCell>
              <TableCell>Cupo crédito</TableCell>
              <TableCell>Ingreso base</TableCell>
              <TableCell align="right">Acciones</TableCell>
            </TableRow>
          </TableHead>

          <TableBody>
            {loading
              ? Array.from({ length: 5 }).map((_, i) => (
                  <TableRow key={i}>
                    <TableCell colSpan={6}>
                      <Skeleton />
                    </TableCell>
                  </TableRow>
                ))
              : filtered
                  .slice(page * rowsPerPage, page * rowsPerPage + rowsPerPage)
                  .map((c) => (
                    <TableRow key={c.id}>
                      <TableCell>{c.nombre}</TableCell>
                      <TableCell>{c.documento}</TableCell>
                      <TableCell>{c.telefono}</TableCell>
                      <TableCell>{c.direccion}</TableCell>
                      <TableCell>{c.cupo_credito}</TableCell>

                      <TableCell align="right">
                        <IconButton onClick={() => navigate(`/clientes/${c.id}`)}>
                      <TableCell>{c.telefono || "—"}</TableCell>
                      <TableCell>{formatMoney(c.cupo_credito)}</TableCell>
                      <TableCell>
                        {c.ingreso_base != null && c.ingreso_base !== ""
                          ? formatMoney(c.ingreso_base)
                          : "—"}
                      </TableCell>
                      <TableCell align="right">
                        <IconButton
                          color="primary"
                          onClick={() => navigate(`/clientes/${c.id}`)}
                          title="Ver detalle, ventas y cartera"
                          aria-label={`Ver detalle de ${c.nombre}`}
                        >
                          <VisibilityIcon />
                        </IconButton>

                        <IconButton
                          onClick={() => {
                            setForm(c);
                            setSelectedId(c.id);
                            setOpenEditar(true);
                          }}
                        >
                          <EditIcon />
                        </IconButton>

                        <Tooltip title="Eliminar">
                          <IconButton
                            onClick={() => handleDelete(c)}
                            disabled={saving}
                            color="error"
                          >
                            <DeleteIcon />
                          </IconButton>
                          color="secondary"
                          onClick={() => handleOpenEditar(c)}
                          aria-label={`Editar ${c.nombre}`}
                        >
                          <EditIcon />
                        </IconButton>
                        <Tooltip title="Eliminar cliente (y sus ventas)">
                          <span>
                            <IconButton
                              color="error"
                              onClick={() => handleDelete(c)}
                              disabled={saving}
                              aria-label={`Eliminar ${c.nombre}`}
                            >
                              <DeleteIcon />
                            </IconButton>
                          </span>
                        </Tooltip>
                      </TableCell>
                    </TableRow>
                  ))}
          </TableBody>
        </Table>
      </TableContainer>

      {/* CREAR */}
      <Dialog open={open} onClose={() => setOpen(false)}>
        <DialogTitle>Nuevo cliente</DialogTitle>
        <DialogContent>
          <TextField name="nombre" label="Nombre" fullWidth onChange={handleFormChange} />
          <TextField name="documento" label="Documento" fullWidth onChange={handleFormChange} />
          <TextField name="telefono" label="Teléfono" fullWidth onChange={handleFormChange} />
          <TextField name="direccion" label="Dirección" fullWidth onChange={handleFormChange} />
          <TextField name="cupo_credito" label="Cupo" type="number" fullWidth onChange={handleFormChange} />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setOpen(false)}>Cancelar</Button>
          <Button onClick={handleAdd} variant="contained">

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
        open={openRegistrar}
        onClose={() => setOpenRegistrar(false)}
        fullWidth
        maxWidth="md"
      >
        <DialogTitle>Registrar cliente</DialogTitle>
        <DialogContent>
          <ClienteFormFields
            form={form}
            setField={setField}
            preview={preview}
            previewLoading={previewLoading}
            requiereConsentimiento
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setOpenRegistrar(false)}>Cancelar</Button>
          <Button onClick={handleAdd} variant="contained" color="primary" disabled={saving}>
            Guardar
          </Button>
        </DialogActions>
      </Dialog>

      {/* EDITAR */}
      <Dialog open={openEditar} onClose={() => setOpenEditar(false)}>
        <DialogTitle>Editar cliente</DialogTitle>
        <DialogContent>
          <TextField name="nombre" value={form.nombre} onChange={handleFormChange} fullWidth />
          <TextField name="documento" value={form.documento} onChange={handleFormChange} fullWidth />
          <TextField name="telefono" value={form.telefono} onChange={handleFormChange} fullWidth />
          <TextField name="direccion" value={form.direccion} onChange={handleFormChange} fullWidth />
          <TextField name="cupo_credito" value={form.cupo_credito} onChange={handleFormChange} fullWidth />
      <Dialog
        open={openEditar}
        onClose={() => setOpenEditar(false)}
        fullWidth
        maxWidth="md"
      >
        <DialogTitle>Editar cliente</DialogTitle>
        <DialogContent>
          <ClienteFormFields
            form={form}
            setField={setField}
            preview={preview}
            previewLoading={previewLoading}
            referenciaOpcional
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setOpenEditar(false)}>Cancelar</Button>
          <Button onClick={handleEdit} variant="contained">
            Guardar
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default function Clientes() {
  return <BoxAdmin content={<ClientesGestion />} />;
}