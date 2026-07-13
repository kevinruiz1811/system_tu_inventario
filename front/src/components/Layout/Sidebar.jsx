import React from "react";
import {
  Box,
  Drawer,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Typography,
  Divider,
  useTheme,
} from "@mui/material";
import DashboardIcon from "@mui/icons-material/Dashboard";
import Inventory2Icon from "@mui/icons-material/Inventory2";
import PersonAddAlt1Icon from "@mui/icons-material/PersonAddAlt1";
import PointOfSaleIcon from "@mui/icons-material/PointOfSale";
import AssessmentIcon from "@mui/icons-material/Assessment";
import PeopleIcon from "@mui/icons-material/People";
import LogoutIcon from "@mui/icons-material/Logout";
import { Link, useLocation, useNavigate } from "react-router-dom";
import Logo from "../../assets/SurtiHogarAzul.png";
import { api, clearAuth } from "../../utils/api";
import RouteIcon from "@mui/icons-material/Route";

export const SIDEBAR_WIDTH = 248;

const navItems = [
  { text: "Tablero de control", to: "/home", icon: <DashboardIcon /> },
  { text: "Inventario", to: "/inventario", icon: <Inventory2Icon /> },
  { text: "Clientes", to: "/clientes", icon: <PersonAddAlt1Icon /> },
  { text: "Ventas a crédito", to: "/ventas", icon: <PointOfSaleIcon /> },
  { text: "Ruta de cobro", to: "/rutas", icon: <RouteIcon /> },
  { text: "Reportes", to: "/reportes", icon: <AssessmentIcon /> },
  { text: "Usuarios", to: "/usuarios", icon: <PeopleIcon /> },
];

function isActive(pathname, to) {
  if (to === "/home") return pathname === "/home" || pathname === "/";
  return pathname.startsWith(to);
}

function SidebarContent({ onNavigate }) {
  const location = useLocation();
  const navigate = useNavigate();
  const theme = useTheme();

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
    <Box
      sx={{
        height: "100%",
        display: "flex",
        flexDirection: "column",
        bgcolor: "#ffffff",
      }}
    >
      <Box
        sx={{
          px: 2.5,
          py: 2,
          display: "flex",
          alignItems: "center",
          gap: 1.5,
          borderBottom: `1px solid ${theme.palette.divider}`,
        }}
      >
        <Box
          sx={{
            width: 40,
            height: 40,
            borderRadius: "10px",
            bgcolor: "#eaf2fa",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            overflow: "hidden",
          }}
        >
          <img src={Logo} alt="SurtiHogar" style={{ height: 30 }} />
        </Box>
        <Box sx={{ minWidth: 0 }}>
          <Typography variant="subtitle1" fontWeight={700} noWrap>
            TuInventario
          </Typography>
          <Typography variant="caption" color="text.secondary" noWrap>
            SurtiHogar · Sibaté
          </Typography>
        </Box>
      </Box>

      <List sx={{ px: 1.5, py: 2, flex: 1 }}>
        <Typography
          variant="overline"
          color="text.secondary"
          sx={{ pl: 1.5, fontWeight: 700, letterSpacing: "0.08em" }}
        >
          Navegación
        </Typography>
        {navItems.map((item) => {
          const active = isActive(location.pathname, item.to);
          return (
            <ListItemButton
              key={item.to}
              component={Link}
              to={item.to}
              onClick={onNavigate}
              sx={{
                mt: 0.5,
                borderRadius: 2,
                px: 1.5,
                py: 1,
                color: active ? "primary.main" : "text.primary",
                bgcolor: active ? "rgba(0,91,154,0.08)" : "transparent",
                "&:hover": {
                  bgcolor: active ? "rgba(0,91,154,0.12)" : "action.hover",
                },
              }}
            >
              <ListItemIcon
                sx={{
                  minWidth: 36,
                  color: active ? "primary.main" : "text.secondary",
                }}
              >
                {item.icon}
              </ListItemIcon>
              <ListItemText
                primary={item.text}
                primaryTypographyProps={{
                  fontWeight: active ? 700 : 500,
                  fontSize: "0.92rem",
                }}
              />
            </ListItemButton>
          );
        })}
      </List>

      <Divider />
      <Box sx={{ p: 1.5 }}>
        <ListItemButton
          onClick={handleLogout}
          sx={{
            borderRadius: 2,
            color: "error.main",
            "&:hover": { bgcolor: "rgba(220,53,69,0.08)" },
          }}
        >
          <ListItemIcon sx={{ minWidth: 36, color: "error.main" }}>
            <LogoutIcon />
          </ListItemIcon>
          <ListItemText
            primary="Cerrar sesión"
            primaryTypographyProps={{ fontSize: "0.92rem", fontWeight: 600 }}
          />
        </ListItemButton>
      </Box>
    </Box>
  );
}

export default function Sidebar({ mobileOpen, onMobileClose, isSmallScreen }) {
  if (isSmallScreen) {
    return (
      <Drawer
        variant="temporary"
        anchor="left"
        open={mobileOpen}
        onClose={onMobileClose}
        ModalProps={{ keepMounted: true }}
        sx={{
          "& .MuiDrawer-paper": { width: SIDEBAR_WIDTH },
        }}
      >
        <SidebarContent onNavigate={onMobileClose} />
      </Drawer>
    );
  }

  return (
    <Drawer
      variant="permanent"
      anchor="left"
      sx={{
        width: SIDEBAR_WIDTH,
        flexShrink: 0,
        "& .MuiDrawer-paper": {
          width: SIDEBAR_WIDTH,
          boxSizing: "border-box",
        },
      }}
    >
      <SidebarContent />
    </Drawer>
  );
}
