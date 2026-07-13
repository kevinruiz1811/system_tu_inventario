import React from "react";
import {
  Box,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
  Chip,
} from "@mui/material";
import { formatMoney } from "../../utils/ventasFinance";
import CuotaEstadoChip from "./CuotaEstadoChip";

/**
 * Días en mora de la cuota. Usa el valor del back (`dias_mora`, calculado en vivo)
 * y cae a un cálculo local solo si el back no lo envió (ventas legacy).
 */
function diasMora(cuota) {
  if (cuota.dias_mora != null) return Number(cuota.dias_mora) || 0;
  if (cuota.estado !== "atrasada") return 0;
  const venc = new Date(cuota.fecha_vencimiento);
  const hoy = new Date();
  const ms = hoy.getTime() - venc.getTime();
  return Math.max(0, Math.floor(ms / (1000 * 60 * 60 * 24)));
}

/**
 * Tabla read-only de las cuotas de una venta. Muestra estado en chip,
 * días de mora + interés de mora cuando aplique, y resalta la próxima cuota a vencer.
 */
export default function CuotasTable({ cuotas, dense = true }) {
  if (!Array.isArray(cuotas) || cuotas.length === 0) {
    return (
      <Box sx={{ py: 2, textAlign: "center" }}>
        <Typography variant="body2" color="text.secondary">
          Esta venta no tiene plan de cuotas (registro previo a la nueva versión).
        </Typography>
      </Box>
    );
  }

  // Identificar la próxima cuota a vencer (la pendiente/parcial con fecha más cercana).
  const proxima = cuotas
    .filter((c) => c.estado === "pendiente" || c.estado === "parcial")
    .sort((a, b) => String(a.fecha_vencimiento).localeCompare(String(b.fecha_vencimiento)))[0];

  return (
    <TableContainer component={Paper} variant="outlined">
      <Table size={dense ? "small" : "medium"}>
        <TableHead>
          <TableRow>
            <TableCell>#</TableCell>
            <TableCell>Vencimiento</TableCell>
            <TableCell align="right">Capital</TableCell>
            <TableCell align="right">Interés</TableCell>
            <TableCell align="right">Total</TableCell>
            <TableCell align="right">Pagado</TableCell>
            <TableCell align="right">Saldo</TableCell>
            <TableCell>Estado</TableCell>
            <TableCell align="right">Días mora</TableCell>
            <TableCell align="right">Interés mora</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {cuotas.map((c) => {
            const total = Number(c.monto_total) || 0;
            const pagado = Number(c.monto_pagado) || 0;
            const saldo = Math.max(0, total - pagado);
            const dias = diasMora(c);
            // Estado mostrado en vivo: una cuota vencida con saldo es "atrasada"
            // aunque la columna `estado` aún no se haya recalculado en el backend.
            const estadoVivo = saldo > 0 && dias > 0 ? "atrasada" : c.estado;
            const esProxima = proxima && proxima.id === c.id;
            return (
              <TableRow
                key={c.id ?? c.numero}
                hover
                sx={{
                  bgcolor: esProxima ? "action.hover" : undefined,
                  "& td": {
                    fontWeight: esProxima ? 600 : "inherit",
                  },
                }}
              >
                <TableCell>
                  {c.numero}
                  {esProxima && (
                    <Chip
                      size="small"
                      label="próxima"
                      color="primary"
                      variant="outlined"
                      sx={{ ml: 1, height: 18, fontSize: "0.65rem" }}
                    />
                  )}
                </TableCell>
                <TableCell>{c.fecha_vencimiento}</TableCell>
                <TableCell align="right">{formatMoney(c.monto_capital)}</TableCell>
                <TableCell align="right">{formatMoney(c.monto_interes)}</TableCell>
                <TableCell align="right">{formatMoney(total)}</TableCell>
                <TableCell align="right">{formatMoney(pagado)}</TableCell>
                <TableCell align="right">{formatMoney(saldo)}</TableCell>
                <TableCell>
                  <CuotaEstadoChip estado={estadoVivo} />
                </TableCell>
                <TableCell align="right" sx={{ color: dias > 0 ? "error.main" : "text.secondary" }}>
                  {dias > 0 ? `${dias}d` : "—"}
                </TableCell>
                <TableCell align="right" sx={{ color: Number(c.interes_mora) > 0 ? "error.main" : "text.secondary", fontWeight: Number(c.interes_mora) > 0 ? 700 : 400 }}>
                  {Number(c.interes_mora) > 0 ? formatMoney(c.interes_mora) : "—"}
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </TableContainer>
  );
}
