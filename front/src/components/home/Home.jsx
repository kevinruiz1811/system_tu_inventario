import React, { useEffect, useMemo, useState } from "react";
import {
  Box,
  Paper,
  Typography,
  Stack,
  Chip,
  Button,
  Divider,
  List,
  ListItem,
  ListItemAvatar,
  ListItemText,
  Avatar,
  LinearProgress,
  IconButton,
  Tooltip as MuiTooltip,
  Skeleton,
} from "@mui/material";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";
import AddCardIcon from "@mui/icons-material/AddCard";
import PersonAddAlt1Icon from "@mui/icons-material/PersonAddAlt1";
import Inventory2Icon from "@mui/icons-material/Inventory2";
import PaymentsIcon from "@mui/icons-material/Payments";
import GroupsIcon from "@mui/icons-material/Groups";
import WarningAmberIcon from "@mui/icons-material/WarningAmber";
import TrendingUpIcon from "@mui/icons-material/TrendingUp";
import RefreshIcon from "@mui/icons-material/Refresh";
import { useNavigate } from "react-router-dom";
import Swal from "sweetalert2";
import BoxAdmin from "../BoxAdmin/BoxAdmin";
import {
  getSaldo,
  normalizeVenta,
  formatMoney,
} from "../../utils/ventasFinance";
import { api, extractValidationMessage } from "../../utils/api";

const UMBRAL_STOCK_FALLBACK = 5;

function contarAlertasStock(productos) {
  let bajos = 0;
  let agotados = 0;
  for (const p of productos) {
    const cant = Number(p.cantidad) || 0;
    const min = Number(p.stock_minimo) || UMBRAL_STOCK_FALLBACK;
    if (cant === 0) agotados += 1;
    else if (cant <= min) bajos += 1;
  }
  return { bajos, agotados };
}

function KpiCard({ title, value, icon, color, hint, loading }) {
  return (
    <Paper
      sx={{
        p: 2.5,
        borderRadius: 3,
        border: "1px solid",
        borderColor: "divider",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        gap: 1.5,
      }}
    >
      <Stack direction="row" justifyContent="space-between" alignItems="flex-start">
        <Typography variant="body2" color="text.secondary" fontWeight={600}>
          {title}
        </Typography>
        <Box
          sx={{
            width: 40,
            height: 40,
            borderRadius: 2,
            color: `${color}.main`,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: `${color}15`,
          }}
        >
          {icon}
        </Box>
      </Stack>
      {loading ? (
        <Skeleton variant="rounded" height={42} />
      ) : (
        <Typography variant="h4" fontWeight={800} sx={{ lineHeight: 1.1 }}>
          {value}
        </Typography>
      )}
      {hint && (
        <Typography variant="caption" color="text.secondary">
          {hint}
        </Typography>
      )}
    </Paper>
  );
}

function buildMonthlySeries(ventas) {
  const acc = {};
  for (const v of ventas) {
    for (const a of v.abonos || []) {
      const m = (a.fecha || "").slice(0, 7);
      if (!/^\d{4}-\d{2}$/.test(m)) continue;
      acc[m] = (acc[m] || 0) + (Number(a.monto) || 0);
    }
  }
  return Object.entries(acc)
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-6)
    .map(([mes, total]) => ({ mes, total }));
}

function DashboardContent() {
  const navigate = useNavigate();
  const [ventas, setVentas] = useState([]);
  const [clientes, setClientes] = useState([]);
  const [productos, setProductos] = useState([]);
  // Top deudores enriquecido con ganancia (calculado en el back para no duplicar lógica).
  const [topDeudoresApi, setTopDeudoresApi] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshTick, setRefreshTick] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    (async () => {
      try {
        const [v, c, p, td] = await Promise.all([
          api.get("/ventas"),
          api.get("/clientes"),
          api.get("/productos"),
          api.get("/clientes/top-deudores?limit=5"),
        ]);
        if (cancelled) return;
        setVentas((Array.isArray(v) ? v : []).map(normalizeVenta));
        setClientes(Array.isArray(c) ? c : []);
        setProductos(Array.isArray(p) ? p : []);
        setTopDeudoresApi(Array.isArray(td) ? td : []);
      } catch (err) {
        if (!cancelled) {
          Swal.fire({
            icon: "error",
            title: "No se pudo cargar el dashboard",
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
  }, [refreshTick]);

  // Refresca al volver la pestaña al foco — para que el dashboard refleje cambios
  // hechos en otras pantallas (vender baja stock, abonar reduce cartera, etc).
  useEffect(() => {
    const bump = () => setRefreshTick((n) => n + 1);
    window.addEventListener("focus", bump);
    return () => window.removeEventListener("focus", bump);
  }, []);

  const data = useMemo(() => {
    const cartera = ventas.reduce((s, v) => s + getSaldo(v), 0);
    const ventasConSaldo = ventas.filter((v) => getSaldo(v) > 0).length;
    const { bajos: stockBajo, agotados } = contarAlertasStock(productos);
    const unidadesTotales = productos.reduce(
      (s, r) => s + (Number(r.cantidad) || 0),
      0,
    );

    const deudasPorCliente = {};
    for (const v of ventas) {
      const saldo = getSaldo(v);
      if (saldo <= 0) continue;
      const id = String(v.cliente_id ?? "");
      if (!deudasPorCliente[id]) deudasPorCliente[id] = 0;
      deudasPorCliente[id] += saldo;
    }
    const topDeudores = Object.entries(deudasPorCliente)
      .map(([id, saldo]) => {
        const c = clientes.find((x) => String(x.id) === id);
        return {
          id,
          nombre: c ? c.nombre : "Cliente eliminado",
          documento: c?.documento ?? "",
          saldo,
          cupo: Number(c?.cupo_credito) || 0,
        };
      })
      .sort((a, b) => b.saldo - a.saldo)
      .slice(0, 5);

    const evolucion = buildMonthlySeries(ventas);

    return {
      cartera,
      ventasConSaldo,
      stockBajo,
      agotados,
      unidadesTotales,
      totalClientes: clientes.length,
      totalProductos: productos.length,
      topDeudores,
      evolucion,
    };
  }, [ventas, clientes, productos]);

  const tickMoney = (v) => {
    if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(1)}M`;
    if (v >= 1_000) return `${(v / 1_000).toFixed(0)}k`;
    return String(v);
  };

  const isEmpty =
    !loading &&
    data.cartera === 0 &&
    data.totalClientes === 0 &&
    data.totalProductos === 0;

  return (
    <Box sx={{ p: { xs: 2, sm: 3, md: 4 }, maxWidth: 1400, mx: "auto" }}>
      <Stack
        direction={{ xs: "column", sm: "row" }}
        justifyContent="space-between"
        alignItems={{ xs: "flex-start", sm: "center" }}
        spacing={2}
        sx={{ mb: 3 }}
      >
        <Box>
          <Typography variant="h5" fontWeight={800}>
            ¡Hola! 👋
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Resumen del negocio SurtiHogar en tiempo real.
          </Typography>
        </Box>
        <Stack direction="row" spacing={1.5} flexWrap="wrap">
          <MuiTooltip title="Refrescar datos">
            <IconButton onClick={() => setRefreshTick((n) => n + 1)} disabled={loading}>
              <RefreshIcon />
            </IconButton>
          </MuiTooltip>
          <Button
            variant="contained"
            color="primary"
            startIcon={<AddCardIcon />}
            onClick={() => navigate("/ventas")}
          >
            Nueva venta
          </Button>
          <Button
            variant="outlined"
            startIcon={<PersonAddAlt1Icon />}
            onClick={() => navigate("/clientes")}
          >
            Cliente
          </Button>
          <Button
            variant="outlined"
            startIcon={<Inventory2Icon />}
            onClick={() => navigate("/inventario")}
          >
            Producto
          </Button>
        </Stack>
      </Stack>

      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: {
            xs: "1fr",
            sm: "repeat(2, 1fr)",
            lg: "repeat(4, 1fr)",
          },
          gap: 2,
          mb: 3,
        }}
      >
        <KpiCard
          title="Cartera pendiente"
          value={formatMoney(data.cartera)}
          icon={<PaymentsIcon />}
          color="#005b9a"
          hint={`${data.ventasConSaldo} ventas con saldo`}
          loading={loading}
        />
        <KpiCard
          title="Clientes registrados"
          value={data.totalClientes}
          icon={<GroupsIcon />}
          color="#198754"
          hint="Cartera digitalizada"
          loading={loading}
        />
        <KpiCard
          title="Productos en catálogo"
          value={data.totalProductos}
          icon={<Inventory2Icon />}
          color="#ff8206"
          hint={`${data.unidadesTotales.toLocaleString("es-CO")} unidades en stock`}
          loading={loading}
        />
        <KpiCard
          title="Alertas de stock"
          value={data.stockBajo + data.agotados}
          icon={<WarningAmberIcon />}
          color="#dc3545"
          hint={`${data.agotados} agotados · ${data.stockBajo} bajo mínimo`}
          loading={loading}
        />
      </Box>

      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: { xs: "1fr", md: "2fr 1fr" },
          gap: 2,
        }}
      >
        <Paper sx={{ p: 3, borderRadius: 3, border: "1px solid", borderColor: "divider" }}>
          <Stack direction="row" alignItems="center" spacing={1} sx={{ mb: 2 }}>
            <TrendingUpIcon color="primary" />
            <Typography variant="subtitle1" fontWeight={700}>
              Abonos recaudados — últimos 6 meses
            </Typography>
          </Stack>
          {loading ? (
            <Skeleton variant="rounded" height={280} />
          ) : data.evolucion.length === 0 ? (
            <Box sx={{ py: 6, textAlign: "center" }}>
              <Typography color="text.secondary" variant="body2">
                Aún no hay abonos registrados. Los recaudos aparecerán aquí.
              </Typography>
            </Box>
          ) : (
            <Box sx={{ width: "100%", height: 280 }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.evolucion} margin={{ top: 8, right: 8, left: 0, bottom: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="mes" tick={{ fontSize: 11 }} />
                  <YAxis tickFormatter={tickMoney} width={48} tick={{ fontSize: 11 }} />
                  <Tooltip
                    formatter={(v) => formatMoney(v)}
                    contentStyle={{ borderRadius: 8, border: "1px solid #e3e8ee" }}
                  />
                  <Bar dataKey="total" name="Abonado" fill="#005b9a" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </Box>
          )}
        </Paper>

        <Paper sx={{ p: 3, borderRadius: 3, border: "1px solid", borderColor: "divider" }}>
          <Typography variant="subtitle1" fontWeight={700} sx={{ mb: 0.5 }}>
            Top deudores
          </Typography>
          <Typography variant="caption" color="text.secondary" display="block" sx={{ mb: 2 }}>
            Clientes con mayor saldo pendiente
          </Typography>
          {loading ? (
            <Stack spacing={1.5}>
              {Array.from({ length: 3 }).map((_, i) => (
                <Skeleton key={i} variant="rounded" height={72} />
              ))}
            </Stack>
          ) : topDeudoresApi.length === 0 ? (
            <Box sx={{ py: 4, textAlign: "center" }}>
              <Typography color="text.secondary" variant="body2">
                Sin deuda pendiente 🎉
              </Typography>
            </Box>
          ) : (
            <List disablePadding>
              {topDeudoresApi.map((d, idx) => (
                <React.Fragment key={d.cliente_id ?? idx}>
                  {idx > 0 && <Divider component="li" />}
                  <ListItem
                    disableGutters
                    sx={{ py: 1.25, cursor: "pointer" }}
                    onClick={() => navigate(`/clientes/${d.cliente_id}`)}
                  >
                    <ListItemAvatar>
                      <Avatar sx={{ bgcolor: "primary.light", fontWeight: 700 }}>
                        {String(d.cliente_nombre || "?").charAt(0).toUpperCase()}
                      </Avatar>
                    </ListItemAvatar>
                    <ListItemText
                      disableTypography
                      primary={
                        <Stack direction="row" justifyContent="space-between" alignItems="center">
                          <Box sx={{ minWidth: 0 }}>
                            <Typography variant="body2" fontWeight={600} noWrap>
                              {d.cliente_nombre}
                            </Typography>
                            <Typography variant="caption" color="text.secondary">
                              {d.ventas_pendientes}{" "}
                              {d.ventas_pendientes === 1 ? "venta pendiente" : "ventas pendientes"}
                            </Typography>
                          </Box>
                          <Box sx={{ textAlign: "right" }}>
                            <Typography variant="body2" fontWeight={700} color="warning.dark">
                              {formatMoney(d.saldo)}
                            </Typography>
                            <Typography variant="caption" color="text.secondary">
                              saldo
                            </Typography>
                          </Box>
                        </Stack>
                      }
                      secondary={
                        <Stack
                          direction="row"
                          spacing={1.5}
                          sx={{ mt: 0.5, color: "text.secondary" }}
                          flexWrap="wrap"
                          useFlexGap
                        >
                          <Typography variant="caption">
                            Ganancia esperada:{" "}
                            <Box component="span" sx={{ color: "primary.dark", fontWeight: 700 }}>
                              {formatMoney(d.ganancia_esperada)}
                            </Box>
                          </Typography>
                          {d.ganancia_cobrada > 0 && (
                            <Typography variant="caption">
                              Ya cobrada:{" "}
                              <Box component="span" sx={{ color: "success.dark", fontWeight: 700 }}>
                                {formatMoney(d.ganancia_cobrada)}
                              </Box>
                            </Typography>
                          )}
                        </Stack>
                      }
                    />
                  </ListItem>
                </React.Fragment>
              ))}
            </List>
          )}
        </Paper>
      </Box>

      {isEmpty && (
        <Paper
          sx={{
            mt: 3,
            p: 4,
            borderRadius: 3,
            border: "1px dashed",
            borderColor: "primary.light",
            textAlign: "center",
            bgcolor: "rgba(0,91,154,0.04)",
          }}
        >
          <Typography variant="h6" fontWeight={700} gutterBottom>
            Empieza a usar TuInventario
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            Registra tu primer cliente, agrega productos al catálogo y crea ventas a crédito.
          </Typography>
          <Stack direction="row" spacing={1.5} justifyContent="center" flexWrap="wrap">
            <Button variant="contained" onClick={() => navigate("/clientes")}>
              Registrar cliente
            </Button>
            <Button variant="outlined" onClick={() => navigate("/inventario")}>
              Crear producto
            </Button>
          </Stack>
        </Paper>
      )}

      <Stack
        direction="row"
        spacing={1}
        flexWrap="wrap"
        useFlexGap
        sx={{ mt: 3, color: "text.secondary" }}
      >
        <Chip size="small" variant="outlined" label={`${data.totalProductos} productos en catálogo`} />
        <Chip size="small" variant="outlined" label={`${data.unidadesTotales.toLocaleString("es-CO")} uds. totales`} />
        <Chip
          size="small"
          variant="outlined"
          color="primary"
          label={`Sincronizado con la API · ${new Date().toLocaleTimeString("es-CO")}`}
        />
      </Stack>
    </Box>
  );
}

export default function Home() {
  return <BoxAdmin content={<DashboardContent />} />;
}
