import React from "react";
import { Chip } from "@mui/material";
import ScheduleIcon from "@mui/icons-material/Schedule";
import PaymentsIcon from "@mui/icons-material/Payments";
import WarningIcon from "@mui/icons-material/Warning";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";

/**
 * Configuración visual de cada estado de cuota.
 * Centralizada aquí para que el color sea consistente en toda la app.
 */
const ESTADO_CONFIG = {
  pendiente: { color: "default", label: "Pendiente", icon: <ScheduleIcon /> },
  parcial: { color: "info", label: "Parcial", icon: <PaymentsIcon /> },
  atrasada: { color: "error", label: "Atrasada", icon: <WarningIcon /> },
  pagada: { color: "success", label: "Pagada", icon: <CheckCircleIcon /> },
};

/**
 * Chip pequeño con icono + texto del estado de una cuota.
 */
export default function CuotaEstadoChip({ estado, size = "small" }) {
  const cfg = ESTADO_CONFIG[estado] || ESTADO_CONFIG.pendiente;
  return (
    <Chip
      size={size}
      icon={cfg.icon}
      color={cfg.color}
      label={cfg.label}
      variant={cfg.color === "default" ? "outlined" : "filled"}
    />
  );
}
