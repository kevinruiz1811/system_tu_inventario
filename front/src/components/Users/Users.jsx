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
  MenuItem,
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
import { Tooltip } from "@mui/material";
import BoxAdmin from "../BoxAdmin/BoxAdmin";
import Swal from "sweetalert2";
import { api, extractValidationMessage, getStoredUser } from "../../utils/api";

// Roles válidos del sistema (debe coincidir con User::ROLES en el backend).
const ROLES = ["Administrador", "Vendedor"];

const defaultUser = {
  id: null,
  nombre: "",
  usuario_login: "",
  rol: "",
  telefono: "",
  correo: "",
  password: "",
};

const UsersGestion = () => {
  const [users, setUsers] = useState([]);
  const [filteredUsers, setFilteredUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(5);
  const [open, setOpen] = useState(false);
  const [openEditar, setOpenEditar] = useState(false);
  const [selectedUserId, setSelectedUserId] = useState(null);
  const [openVer, setOpenVer] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [formUser, setFormUser] = useState(defaultUser);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const data = await api.get("/usuarios");
        if (cancelled) return;
        // El back devuelve {id, name, username, email, rol, telefono}.
        // Lo traducimos al shape que el resto de la UI espera.
        const list = (Array.isArray(data) ? data : []).map((u) => ({
          id: u.id,
          nombre: u.name ?? u.nombre ?? "",
          usuario_login: u.username ?? u.usuario_login ?? "",
          correo: u.email ?? u.correo ?? "",
          rol: u.rol ?? "",
          telefono: u.telefono ?? "",
        }));
        setUsers(list);
        setFilteredUsers(list);
      } catch (err) {
        Swal.fire({
          icon: "error",
          title: "No se pudieron cargar usuarios",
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
    setFilteredUsers(
      users.filter(
        (item) =>
          String(item.nombre || "").toLowerCase().includes(searchTerm) ||
          String(item.usuario_login || "").toLowerCase().includes(searchTerm) ||
          String(item.rol || "").toLowerCase().includes(searchTerm) ||
          String(item.telefono || "").toLowerCase().includes(searchTerm) ||
          String(item.correo || "").toLowerCase().includes(searchTerm),
      ),
    );
    setPage(0);
  }, [searchTerm, users]);

  const handleChangePage = (event, newPage) => setPage(newPage);
  const handleChangeRowsPerPage = (event) => {
    setRowsPerPage(+event.target.value);
    setPage(0);
  };
  const handleFirstPageButtonClick = () => setPage(0);
  const handleLastPageButtonClick = () =>
    setPage(Math.max(0, Math.ceil(filteredUsers.length / rowsPerPage) - 1));

  const handleOpen = () => {
    setFormUser(defaultUser);
    setOpen(true);
  };
  const handleClose = () => {
    setOpen(false);
    setFormUser(defaultUser);
  };
  const handleOpenEditar = (userId) => {
    const item = users.find((p) => p.id === userId);
    setFormUser({ ...defaultUser, ...item, password: "" });
    setSelectedUserId(userId);
    setOpenEditar(true);
  };
  const handleCloseEditar = () => {
    setOpenEditar(false);
    setSelectedUserId(null);
    setFormUser(defaultUser);
  };
  const handleOpenVer = (userId) => {
    const item = users.find((p) => p.id === userId);
    setFormUser({ ...defaultUser, ...item });
    setOpenVer(true);
  };
  const handleCloseVer = () => {
    setOpenVer(false);
    setFormUser(defaultUser);
  };

  const handleSearchChange = (event) => {
    setSearchTerm(event.target.value.toLowerCase());
  };

  const handleFormChange = (e) => {
    setFormUser({ ...formUser, [e.target.name]: e.target.value });
  };

  const buildPayload = (includePasswordWhenEmpty) => {
    const payload = {
      nombre: formUser.nombre,
      usuario_login: formUser.usuario_login,
      correo: formUser.correo,
      rol: formUser.rol,
      telefono: formUser.telefono || null,
    };
    if (formUser.password) {
      payload.password = formUser.password;
    } else if (includePasswordWhenEmpty) {
      // En crear, mandamos null y el back genera una aleatoria.
      payload.password = null;
    }
    return payload;
  };

  const presentFromServer = (u) => ({
    id: u.id,
    nombre: u.nombre ?? u.name ?? "",
    usuario_login: u.usuario_login ?? u.username ?? "",
    correo: u.correo ?? u.email ?? "",
    rol: u.rol ?? "",
    telefono: u.telefono ?? "",
  });

  const handleAddUser = async () => {
    if (
      !formUser.nombre ||
      !formUser.usuario_login ||
      !formUser.rol ||
      !formUser.correo
    ) {
      Swal.fire({
        icon: "warning",
        title: "Campos incompletos",
        text: "Nombre, usuario, rol y correo son obligatorios.",
      });
      return;
    }
    setSaving(true);
    try {
      const created = await api.post("/usuarios", buildPayload(true));
      setUsers((prev) => [presentFromServer(created), ...prev]);
      handleClose();
      if (created.generated_password) {
        // El admin no escribió password → el back generó una. Hay que mostrarla
        // porque NO se puede recuperar después (está hasheada en la DB).
        await Swal.fire({
          icon: "info",
          title: "Contraseña generada",
          html:
            `Comparte esta contraseña con <b>${created.nombre || created.usuario_login}</b>:` +
            `<div style="font-family:monospace;font-size:1.4rem;font-weight:700;` +
            `background:#f6f8fa;padding:12px;border-radius:8px;margin-top:12px;` +
            `letter-spacing:0.05em;">${created.generated_password}</div>` +
            `<div style="font-size:0.85rem;color:#5b6675;margin-top:8px;">` +
            `Esta contraseña no se mostrará de nuevo.</div>`,
          confirmButtonText: "Entendido",
        });
      } else {
        Swal.fire({
          icon: "success",
          title: "Usuario creado",
          toast: true,
          position: "top-end",
          timer: 2200,
          showConfirmButton: false,
        });
      }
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

  const handleDeleteUser = async (user) => {
    const currentUser = getStoredUser();
    if (currentUser && Number(currentUser.id) === Number(user.id)) {
      Swal.fire({
        icon: "warning",
        title: "No puedes eliminarte a ti mismo",
        text: "Pídele a otro administrador que lo haga si necesitas borrar esta cuenta.",
      });
      return;
    }
    const ok = await Swal.fire({
      icon: "warning",
      title: "¿Eliminar usuario?",
      html: `Se eliminará <b>${user.nombre || user.usuario_login}</b> del sistema. ` +
        `El usuario no podrá volver a iniciar sesión. Esta acción no se puede deshacer.`,
      showCancelButton: true,
      confirmButtonText: "Sí, eliminar",
      cancelButtonText: "Cancelar",
      confirmButtonColor: "#d33",
    });
    if (!ok.isConfirmed) return;
    setSaving(true);
    try {
      await api.del(`/usuarios/${user.id}`);
      setUsers((prev) => prev.filter((u) => u.id !== user.id));
      Swal.fire({
        icon: "success",
        title: "Usuario eliminado",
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

  const handleEditUser = async () => {
    setSaving(true);
    try {
      const updated = await api.put(
        `/usuarios/${selectedUserId}`,
        buildPayload(false),
      );
      setUsers((prev) =>
        prev.map((p) =>
          p.id === selectedUserId ? presentFromServer(updated) : p,
        ),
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
    <Box p={4}>
      <Box
        display="flex"
        justifyContent="space-between"
        alignItems="center"
        mb={4}
        flexWrap="wrap"
        gap={2}
      >
        <Button variant="contained" color="primary" onClick={handleOpen}>
          Registrar usuario
        </Button>
        <Typography variant="h4" component="h1">
          Usuarios del sistema
        </Typography>
        <TextField
          variant="outlined"
          size="small"
          placeholder="Buscar…"
          value={searchTerm}
          onChange={handleSearchChange}
        />
      </Box>
      <TableContainer component={Paper}>
        <Table>
          <TableHead>
            <TableRow>
              <TableCell>Nombre</TableCell>
              <TableCell>Usuario</TableCell>
              <TableCell>Rol</TableCell>
              <TableCell>Teléfono</TableCell>
              <TableCell>Correo</TableCell>
              <TableCell align="right">Acciones</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {loading
              ? Array.from({ length: 5 }).map((_, index) => (
                  <TableRow key={index}>
                    <TableCell colSpan={6}>
                      <Skeleton />
                    </TableCell>
                  </TableRow>
                ))
              : filteredUsers
                  .slice(page * rowsPerPage, page * rowsPerPage + rowsPerPage)
                  .map((item) => (
                    <TableRow key={item.id}>
                      <TableCell>{item.nombre}</TableCell>
                      <TableCell>{item.usuario_login}</TableCell>
                      <TableCell>{item.rol}</TableCell>
                      <TableCell>{item.telefono}</TableCell>
                      <TableCell>{item.correo}</TableCell>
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
                        <Tooltip title="Eliminar usuario">
                          <span>
                            <IconButton
                              color="error"
                              onClick={() => handleDeleteUser(item)}
                              disabled={saving}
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
          count={filteredUsers.length}
          rowsPerPage={rowsPerPage}
          page={page}
          onPageChange={handleChangePage}
          onRowsPerPageChange={handleChangeRowsPerPage}
          labelRowsPerPage="Filas por página:"
        />
        <IconButton
          onClick={handleLastPageButtonClick}
          disabled={
            page >= Math.ceil(filteredUsers.length / rowsPerPage) - 1
          }
          aria-label="last page"
        >
          <LastPageIcon />
        </IconButton>
      </Box>

      <Dialog open={open} onClose={handleClose} fullWidth maxWidth="sm">
        <DialogTitle>Registrar usuario</DialogTitle>
        <DialogContent>
          <TextField margin="dense" label="Nombre completo" name="nombre" fullWidth value={formUser.nombre} onChange={handleFormChange} />
          <TextField margin="dense" label="Usuario (login)" name="usuario_login" fullWidth value={formUser.usuario_login} onChange={handleFormChange} />
          <TextField select margin="dense" label="Rol en el sistema" name="rol" fullWidth value={formUser.rol} onChange={handleFormChange}>
            {ROLES.map((r) => (
              <MenuItem key={r} value={r}>{r}</MenuItem>
            ))}
          </TextField>
          <TextField margin="dense" label="Teléfono" name="telefono" fullWidth value={formUser.telefono} onChange={handleFormChange} />
          <TextField margin="dense" label="Correo" name="correo" type="email" fullWidth value={formUser.correo} onChange={handleFormChange} />
          <TextField
            margin="dense"
            label="Contraseña (opcional, mínimo 4)"
            name="password"
            type="password"
            fullWidth
            value={formUser.password}
            onChange={handleFormChange}
            helperText="Si la dejas vacía, el sistema genera una aleatoria."
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={handleClose}>Cancelar</Button>
          <Button onClick={handleAddUser} variant="contained" color="primary" disabled={saving}>
            Guardar
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog
        open={openEditar}
        onClose={handleCloseEditar}
        fullWidth
        maxWidth="sm"
      >
        <DialogTitle>Editar usuario</DialogTitle>
        <DialogContent>
          <TextField margin="dense" label="Nombre completo" name="nombre" fullWidth value={formUser.nombre} onChange={handleFormChange} />
          <TextField margin="dense" label="Usuario (login)" name="usuario_login" fullWidth value={formUser.usuario_login} onChange={handleFormChange} />
          <TextField select margin="dense" label="Rol" name="rol" fullWidth value={formUser.rol} onChange={handleFormChange}>
            {ROLES.map((r) => (
              <MenuItem key={r} value={r}>{r}</MenuItem>
            ))}
          </TextField>
          <TextField margin="dense" label="Teléfono" name="telefono" fullWidth value={formUser.telefono} onChange={handleFormChange} />
          <TextField margin="dense" label="Correo" name="correo" type="email" fullWidth value={formUser.correo} onChange={handleFormChange} />
          <TextField
            margin="dense"
            label="Nueva contraseña (opcional)"
            name="password"
            type="password"
            fullWidth
            value={formUser.password}
            onChange={handleFormChange}
            helperText="Déjala vacía si no quieres cambiarla."
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={handleCloseEditar}>Cancelar</Button>
          <Button onClick={handleEditUser} variant="contained" color="primary" disabled={saving}>
            Guardar cambios
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={openVer} onClose={handleCloseVer} fullWidth maxWidth="sm">
        <DialogTitle>Detalle del usuario</DialogTitle>
        <DialogContent>
          <Typography><b>Nombre:</b> {formUser.nombre}</Typography>
          <Typography><b>Usuario:</b> {formUser.usuario_login}</Typography>
          <Typography><b>Rol:</b> {formUser.rol}</Typography>
          <Typography><b>Teléfono:</b> {formUser.telefono}</Typography>
          <Typography><b>Correo:</b> {formUser.correo}</Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={handleCloseVer}>Cerrar</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default function Users() {
  return <BoxAdmin content={<UsersGestion />} />;
}
