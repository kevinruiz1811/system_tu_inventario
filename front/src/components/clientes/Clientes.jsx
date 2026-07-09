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

const defaultCliente = {
  id: null,
  nombre: "",
  documento: "",
  telefono: "",
  direccion: "",
  cupo_credito: "",
  latitud: "",
  longitud: "",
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
  const [open, setOpen] = useState(false);
  const [openEditar, setOpenEditar] = useState(false);
  const [selectedId, setSelectedId] = useState(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [form, setForm] = useState(defaultCliente);
  const [saving, setSaving] = useState(false);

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

  const handleFormChange = (e) => {
    setForm({ ...form, [e.target.name]: e.target.value });
  };

  const validate = () => {
    if (
      !form.nombre ||
      !form.documento ||
      !form.telefono ||
      !form.direccion ||
      form.cupo_credito === ""
    ) {
      Swal.fire({
        icon: "warning",
        title: "Campos incompletos",
        text: "Completa todos los campos del cliente.",
      });
      return false;
    }
    return true;
  };

  const buildPayload = () => ({
    nombre: form.nombre,
    documento: form.documento,
    telefono: form.telefono,
    direccion: form.direccion,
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

      setItems((prev) => [created, ...prev]);
      setOpen(false);
      setForm(defaultCliente);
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