import React, { useState } from "react";
import {
  AppBar,
  Box,
  Toolbar,
  IconButton,
  Typography,
  Avatar,
  Menu,
  MenuItem,
  Divider,
  useTheme,
} from "@mui/material";
import MenuIcon from "@mui/icons-material/Menu";
import { useLocation, useNavigate } from "react-router-dom";
import { SIDEBAR_WIDTH } from "./Sidebar";
import { api, clearAuth } from "../../utils/api";

const titles = {
  "/home": "Dashboard",
  "/inventario": "Inventario",
  "/clientes": "Clientes",
  "/ventas": "Ventas a crédito",
  "/reportes": "Reportes",
  "/usuarios": "Usuarios",
};

function resolveTitle(pathname) {
  if (pathname.startsWith("/clientes/")) return "Detalle del cliente";
  const key = Object.keys(titles).find((k) => pathname.startsWith(k));
  return key ? titles[key] : "TuInventario";
}

export default function Navbar({ onMenuClick, isSmallScreen }) {
  const navigate = useNavigate();
  const location = useLocation();
  const theme = useTheme();
  const [anchorEl, setAnchorEl] = useState(null);
  const open = Boolean(anchorEl);

  const userData = (() => {
    try {
      const saved = localStorage.getItem("userData");
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  })();

  const initial = userData?.user_first_name
    ? userData.user_first_name.charAt(0).toUpperCase()
    : "A";
  const shortName = userData?.user_first_name
    ? `${userData.user_first_name.split(" ")[0]} ${(userData.user_last_name || "").split(" ")[0]}`.trim()
    : "Administrador";

  const handleLogout = async () => {
    try {
      await api.logout();
    } catch {
      // Si el token ya estaba inválido o no hay red, igual cerramos sesión localmente.
    }
    clearAuth();
    localStorage.removeItem("rol");
    localStorage.removeItem("sidebar");
    navigate("/", { replace: true });
  };

  return (
    <AppBar
      position="fixed"
      color="inherit"
      sx={{
        bgcolor: "#fff",
        color: "text.primary",
        width: { md: `calc(100% - ${SIDEBAR_WIDTH}px)` },
        ml: { md: `${SIDEBAR_WIDTH}px` },
        borderBottom: `1px solid ${theme.palette.divider}`,
      }}
    >
      <Toolbar sx={{ minHeight: 64 }}>
        {isSmallScreen && (
          <IconButton edge="start" onClick={onMenuClick} sx={{ mr: 1.5 }}>
            <MenuIcon />
          </IconButton>
        )}
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography variant="h6" noWrap sx={{ fontWeight: 700 }}>
            {resolveTitle(location.pathname)}
          </Typography>
          <Typography variant="caption" color="text.secondary" noWrap display="block">
            Gestión de inventario y ventas a crédito
          </Typography>
        </Box>

        <IconButton onClick={(e) => setAnchorEl(e.currentTarget)} size="small">
          <Avatar sx={{ width: 36, height: 36, bgcolor: "secondary.main", fontWeight: 700 }}>
            {initial}
          </Avatar>
        </IconButton>

        <Menu
          anchorEl={anchorEl}
          open={open}
          onClose={() => setAnchorEl(null)}
          onClick={() => setAnchorEl(null)}
          transformOrigin={{ horizontal: "right", vertical: "top" }}
          anchorOrigin={{ horizontal: "right", vertical: "bottom" }}
          PaperProps={{
            elevation: 2,
            sx: { mt: 1, minWidth: 220, borderRadius: 2 },
          }}
        >
          <Box sx={{ px: 2, py: 1.5 }}>
            <Typography variant="subtitle2" fontWeight={700}>
              {shortName}
            </Typography>
            <Typography variant="caption" color="text.secondary">
              Sesión activa
            </Typography>
          </Box>
          <Divider />
          <MenuItem onClick={() => navigate("/usuario/editar-perfil")}>
            Editar perfil
          </MenuItem>
          <MenuItem onClick={handleLogout} sx={{ color: "error.main" }}>
            Cerrar sesión
          </MenuItem>
        </Menu>
      </Toolbar>
    </AppBar>
  );
}
