import React, { useEffect, useState } from "react";
import {
  Box,
  Paper,
  Typography,
  Stack,
  Skeleton,
  Chip,
  IconButton,
  Tooltip as MuiTooltip,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
} from "@mui/material";
import RefreshIcon from "@mui/icons-material/Refresh";
import TrendingUpIcon from "@mui/icons-material/TrendingUp";
import WarningAmberIcon from "@mui/icons-material/WarningAmber";
import Inventory2Icon from "@mui/icons-material/Inventory2";
import PaidIcon from "@mui/icons-material/Paid";
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip,
} from "recharts";
import { api, extractValidationMessage } from "../../utils/api";
import { formatMoney } from "../../utils/ventasFinance";
import Swal from "sweetalert2";

const CLASE_COLORS = { a: "#2e7d32", b: "#ed6c02", c: "#9c27b0", sin_ventas: "#9e9e9e" };
const CLASE_LABELS = { a: "A (top)", b: "B (medio)", c: "C (bajo)", sin_ventas: "Sin ventas" };

function KpiCardSmall({ label, value, icon, color, sub }) {
  return (
    <Paper
      variant="outlined"
      sx={{
        p: 1.75,
        borderRadius: 2,
        display: "flex",
        gap: 1.25,
        alignItems: "flex-start",
      }}
    >
      <Box
        sx={{
          width: 36,
          height: 36,
          borderRadius: 1.5,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          bgcolor: "action.hover",
          color,
        }}
      >
        {icon}
      </Box>
      <Box sx={{ minWidth: 0, flex: 1 }}>
        <Typography variant="caption" color="text.secondary" fontWeight={700}>
          {label}
        </Typography>
        <Typography variant="body1" fontWeight={800} noWrap sx={{ mt: 0.25 }}>
          {value}
        </Typography>
        {sub && (
          <Typography variant="caption" color="text.secondary" noWrap display="block">
            {sub}
          </Typography>
        )}
      </Box>
    </Paper>
  );
}

/**
 * Panel de métricas estadísticas del inventario.
 *
 * Se carga al montar el componente. Botón de refresh manual para refrescar
 * después de crear/editar productos sin recargar toda la página.
 */
export default function InventarioEstadisticas() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    (async () => {
      try {
        const res = await api.get("/reportes/inventario?dias_sin_venta=60");
        if (!cancelled) setData(res);
      } catch (err) {
        if (!cancelled) {
          Swal.fire({
            icon: "error",
            title: "No se pudieron cargar estadísticas",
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
  }, [tick]);

  const resumen = data?.resumen;
  const topVendidos = data?.top_vendidos ?? [];
  const productosLentos = data?.productos_lentos ?? [];
  const abc = data?.clase_abc;

  const abcPie = abc
    ? Object.entries(abc)
        .filter(([, v]) => v > 0)
        .map(([k, v]) => ({ name: CLASE_LABELS[k], value: v, color: CLASE_COLORS[k] }))
    : [];

  return (
    <Paper
      elevation={0}
      sx={{
        p: 2.5,
        mb: 3,
        borderRadius: 3,
        border: "1px solid",
        borderColor: "divider",
      }}
    >
      <Stack
        direction="row"
        alignItems="center"
        justifyContent="space-between"
        sx={{ mb: 2 }}
      >
        <Box>
          <Typography variant="subtitle1" fontWeight={700}>
            Estadísticas del inventario
          </Typography>
          <Typography variant="caption" color="text.secondary">
            Datos calculados a partir de las ventas reales del catálogo.
          </Typography>
        </Box>
        <MuiTooltip title="Refrescar">
          <IconButton size="small" onClick={() => setTick((n) => n + 1)} disabled={loading}>
            <RefreshIcon fontSize="small" />
          </IconButton>
        </MuiTooltip>
      </Stack>

      {/* KPIs */}
      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: { xs: "1fr", sm: "repeat(2, 1fr)", md: "repeat(4, 1fr)" },
          gap: 1.5,
          mb: 2.5,
        }}
      >
        {loading || !resumen
          ? Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} variant="rounded" height={76} />
            ))
          : [
              {
                label: "REFERENCIAS",
                value: resumen.total_referencias.toLocaleString("es-CO"),
                icon: <Inventory2Icon fontSize="small" />,
                color: "primary.main",
                sub: `${resumen.total_unidades.toLocaleString("es-CO")} unidades totales`,
              },
              {
                label: "VALORACIÓN",
                value: formatMoney(resumen.valoracion_inventario),
                icon: <PaidIcon fontSize="small" />,
                color: "success.main",
                sub: "Stock × precio",
              },
              {
                label: "STOCK BAJO",
                value: resumen.stock_bajo,
                icon: <WarningAmberIcon fontSize="small" />,
                color: "warning.main",
                sub: "Bajo el mínimo configurado",
              },
              {
                label: "AGOTADOS",
                value: resumen.agotados,
                icon: <WarningAmberIcon fontSize="small" />,
                color: "error.main",
                sub: "Con cantidad en cero",
              },
            ].map((k) => <KpiCardSmall key={k.label} {...k} />)}
      </Box>

      {/* Tres columnas: Top vendidos | Lentos | ABC pie */}
      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: { xs: "1fr", md: "1fr 1fr", lg: "2fr 2fr 1fr" },
          gap: 2,
        }}
      >
        {/* Top vendidos */}
        <Paper variant="outlined" sx={{ p: 1.5, borderRadius: 2 }}>
          <Stack direction="row" alignItems="center" spacing={0.75} sx={{ mb: 1 }}>
            <TrendingUpIcon fontSize="small" color="success" />
            <Typography variant="caption" fontWeight={700} color="text.secondary">
              TOP VENDIDOS
            </Typography>
          </Stack>
          {loading ? (
            <Skeleton variant="rounded" height={200} />
          ) : topVendidos.length === 0 ? (
            <Typography variant="body2" color="text.secondary" sx={{ py: 2, textAlign: "center" }}>
              Aún no hay ventas registradas.
            </Typography>
          ) : (
            <TableContainer>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Producto</TableCell>
                    <TableCell align="right">Unid.</TableCell>
                    <TableCell align="right">Valor</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {topVendidos.slice(0, 8).map((p) => (
                    <TableRow key={p.producto_id}>
                      <TableCell>
                        <Typography variant="body2" noWrap title={p.nombre}>
                          {p.nombre}
                        </Typography>
                        {p.codigo && (
                          <Typography variant="caption" color="text.secondary">
                            {p.codigo}
                          </Typography>
                        )}
                      </TableCell>
                      <TableCell align="right">{p.unidades_vendidas}</TableCell>
                      <TableCell align="right">{formatMoney(p.valor_vendido)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          )}
        </Paper>

        {/* Productos lentos */}
        <Paper variant="outlined" sx={{ p: 1.5, borderRadius: 2 }}>
          <Stack direction="row" alignItems="center" spacing={0.75} sx={{ mb: 1 }}>
            <WarningAmberIcon fontSize="small" color="warning" />
            <Typography variant="caption" fontWeight={700} color="text.secondary">
              SIN VENTA (≥60 días)
            </Typography>
          </Stack>
          {loading ? (
            <Skeleton variant="rounded" height={200} />
          ) : productosLentos.length === 0 ? (
            <Typography variant="body2" color="text.secondary" sx={{ py: 2, textAlign: "center" }}>
              Todos los productos se han vendido recientemente.
            </Typography>
          ) : (
            <TableContainer>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Producto</TableCell>
                    <TableCell align="right">Stock</TableCell>
                    <TableCell align="right">Días</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {productosLentos.slice(0, 8).map((p) => (
                    <TableRow key={p.producto_id}>
                      <TableCell>
                        <Typography variant="body2" noWrap title={p.nombre}>
                          {p.nombre}
                        </Typography>
                        {p.nunca_vendido ? (
                          <Chip
                            size="small"
                            color="warning"
                            variant="outlined"
                            label="Nunca vendido"
                            sx={{ mt: 0.25, height: 16, fontSize: "0.65rem" }}
                          />
                        ) : (
                          <Typography variant="caption" color="text.secondary">
                            {p.ultima_venta}
                          </Typography>
                        )}
                      </TableCell>
                      <TableCell align="right">{p.cantidad_en_stock}</TableCell>
                      <TableCell align="right" sx={{ color: "error.main" }}>
                        {p.nunca_vendido ? "—" : `${p.dias_sin_venta}d`}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          )}
        </Paper>

        {/* ABC pie */}
        <Paper variant="outlined" sx={{ p: 1.5, borderRadius: 2 }}>
          <Typography variant="caption" fontWeight={700} color="text.secondary" display="block" sx={{ mb: 1 }}>
            CLASIFICACIÓN ABC
          </Typography>
          {loading ? (
            <Skeleton variant="rounded" height={200} />
          ) : abcPie.length === 0 ? (
            <Typography variant="body2" color="text.secondary" sx={{ py: 4, textAlign: "center" }}>
              Sin datos suficientes.
            </Typography>
          ) : (
            <Box sx={{ width: "100%", height: 220 }}>
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={abcPie}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    outerRadius={70}
                    label={({ name, value }) => `${name}: ${value}`}
                  >
                    {abcPie.map((entry, i) => (
                      <Cell key={i} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(value, name) => [`${value} productos`, name]}
                    contentStyle={{ borderRadius: 8, border: "1px solid #e3e8ee" }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </Box>
          )}
          <Typography
            variant="caption"
            color="text.secondary"
            display="block"
            sx={{ mt: 0.5, lineHeight: 1.4 }}
          >
            A: 80% del valor · B: 80-95% · C: 95-100%
          </Typography>
        </Paper>
      </Box>
    </Paper>
  );
}
