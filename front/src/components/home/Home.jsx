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
import FileDownloadIcon from "@mui/icons-material/FileDownload";
import FileUploadIcon from "@mui/icons-material/FileUpload";
import { useNavigate } from "react-router-dom";
import Swal from "sweetalert2";
import BoxAdmin from "../BoxAdmin/BoxAdmin";
import {
  getSaldo,
  normalizeVenta,
  formatMoney,
} from "../../utils/ventasFinance";
import {
  downloadBackup,
  applyBackup,
  readFileAsJSON,
} from "../../utils/backup";

const VENTAS_KEY = "ventas_credito_data";
const CLIENTES_KEY = "clientes_data";
const PRODUCTS_KEY = "productos_data";

const UMBRAL_STOCK_FALLBACK = 5;

function safeParse(key) {
  try {
    const raw = localStorage.getItem(key);
    const data = raw ? JSON.parse(raw) : [];
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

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

function KpiCard({ title, value, icon, color, hint }) {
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
            bgcolor: `${color}.lighter`,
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
      <Typography variant="h4" fontWeight={800} sx={{ lineHeight: 1.1 }}>
        {value}
      </Typography>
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
  const [tick, setTick] = useState(0);
  const fileInputRef = React.useRef(null);

  const handleExport = () => {
    try {
      downloadBackup();
      Swal.fire({
        icon: "success",
        title: "Respaldo descargado",
        toast: true,
        position: "top-end",
        timer: 2200,
        showConfirmButton: false,
      });
    } catch (err) {
      Swal.fire({ icon: "error", title: "Error", text: err?.message || String(err) });
    }
  };

  const handlePickImport = () => fileInputRef.current?.click();

  const handleImportFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    let parsed;
    try {
      parsed = await readFileAsJSON(file);
    } catch {
      Swal.fire({ icon: "error", title: "Archivo inválido", text: "No se pudo leer el JSON." });
      return;
    }
    const confirm = await Swal.fire({
      icon: "warning",
      title: "¿Cómo importar?",
      text: "Puedes reemplazar tus datos actuales o combinarlos con los del archivo.",
      showCancelButton: true,
      showDenyButton: true,
      confirmButtonText: "Combinar (merge)",
      denyButtonText: "Reemplazar todo",
      cancelButtonText: "Cancelar",
    });
    if (confirm.isDismissed) return;
    const mode = confirm.isConfirmed ? "merge" : "replace";
    try {
      const stats = applyBackup(parsed, mode);
      Swal.fire({
        icon: "success",
        title: "Datos importados",
        html: Object.entries(stats)
          .map(([k, n]) => `• <b>${k}</b>: ${n} registros`)
          .join("<br/>"),
      });
      setTick((n) => n + 1);
    } catch (err) {
      Swal.fire({ icon: "error", title: "No se pudo importar", text: err?.message || String(err) });
    }
  };

  useEffect(() => {
    const bump = () => setTick((n) => n + 1);
    window.addEventListener("focus", bump);
    return () => window.removeEventListener("focus", bump);
  }, []);

  const data = useMemo(() => {
    const ventasRaw = safeParse(VENTAS_KEY).map(normalizeVenta);
    const clientes = safeParse(CLIENTES_KEY);
    const productos = safeParse(PRODUCTS_KEY);

    const cartera = ventasRaw.reduce((s, v) => s + getSaldo(v), 0);
    const ventasConSaldo = ventasRaw.filter((v) => getSaldo(v) > 0).length;
    const { bajos: stockBajo, agotados } = contarAlertasStock(productos);
    const unidadesTotales = productos.reduce(
      (s, r) => s + (Number(r.cantidad) || 0),
      0,
    );

    const deudasPorCliente = {};
    for (const v of ventasRaw) {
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

    const evolucion = buildMonthlySeries(ventasRaw);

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
  }, [tick]);

  const tickMoney = (v) => {
    if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(1)}M`;
    if (v >= 1_000) return `${(v / 1_000).toFixed(0)}k`;
    return String(v);
  };

  const isEmpty =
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
            onClick={() => navigate("/inventario?tab=0")}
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
        />
        <KpiCard
          title="Clientes registrados"
          value={data.totalClientes}
          icon={<GroupsIcon />}
          color="#198754"
          hint="Cartera digitalizada"
        />
        <KpiCard
          title="Productos en catálogo"
          value={data.totalProductos}
          icon={<Inventory2Icon />}
          color="#ff8206"
          hint={`${data.unidadesTotales.toLocaleString("es-CO")} unidades en stock`}
        />
        <KpiCard
          title="Alertas de stock"
          value={data.stockBajo + data.agotados}
          icon={<WarningAmberIcon />}
          color="#dc3545"
          hint={`${data.agotados} agotados · ${data.stockBajo} bajo mínimo`}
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
          {data.evolucion.length === 0 ? (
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
          {data.topDeudores.length === 0 ? (
            <Box sx={{ py: 4, textAlign: "center" }}>
              <Typography color="text.secondary" variant="body2">
                Sin deuda pendiente 🎉
              </Typography>
            </Box>
          ) : (
            <List disablePadding>
              {data.topDeudores.map((d, idx) => {
                const ratio = d.cupo > 0 ? Math.min(100, (d.saldo / d.cupo) * 100) : 0;
                return (
                  <React.Fragment key={d.id || idx}>
                    {idx > 0 && <Divider component="li" />}
                    <ListItem disableGutters sx={{ py: 1.25 }}>
                      <ListItemAvatar>
                        <Avatar sx={{ bgcolor: "primary.light", fontWeight: 700 }}>
                          {d.nombre.charAt(0).toUpperCase()}
                        </Avatar>
                      </ListItemAvatar>
                      <ListItemText
                        disableTypography
                        primary={
                          <Stack direction="row" justifyContent="space-between" alignItems="center">
                            <Typography variant="body2" fontWeight={600} noWrap>
                              {d.nombre}
                            </Typography>
                            <Typography variant="body2" fontWeight={700} color="warning.dark">
                              {formatMoney(d.saldo)}
                            </Typography>
                          </Stack>
                        }
                        secondary={
                          d.cupo > 0 ? (
                            <Box>
                              <LinearProgress
                                variant="determinate"
                                value={ratio}
                                color={ratio >= 90 ? "error" : ratio >= 70 ? "warning" : "primary"}
                                sx={{ mt: 0.5, height: 6, borderRadius: 3 }}
                              />
                              <Typography variant="caption" color="text.secondary">
                                {ratio.toFixed(0)}% del cupo ({formatMoney(d.cupo)})
                              </Typography>
                            </Box>
                          ) : (
                            <Typography variant="caption" color="text.secondary">
                              Sin cupo definido
                            </Typography>
                          )
                        }
                      />
                    </ListItem>
                  </React.Fragment>
                );
              })}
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
            <Button variant="outlined" onClick={() => navigate("/inventario?tab=0")}>
              Crear producto
            </Button>
          </Stack>
        </Paper>
      )}

      <Paper
        sx={{
          mt: 4,
          p: 2.5,
          borderRadius: 3,
          border: "1px solid",
          borderColor: "divider",
          display: "flex",
          flexDirection: { xs: "column", sm: "row" },
          alignItems: { xs: "flex-start", sm: "center" },
          justifyContent: "space-between",
          gap: 2,
        }}
      >
        <Box>
          <Typography variant="subtitle1" fontWeight={700}>
            Respaldo de datos
          </Typography>
          <Typography variant="caption" color="text.secondary">
            La app guarda todo en este navegador. Exporta un respaldo y guárdalo si cambias de
            dispositivo o limpias el caché.
          </Typography>
        </Box>
        <Stack direction="row" spacing={1.5}>
          <Button variant="outlined" startIcon={<FileDownloadIcon />} onClick={handleExport}>
            Exportar JSON
          </Button>
          <Button variant="outlined" startIcon={<FileUploadIcon />} onClick={handlePickImport}>
            Importar JSON
          </Button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            hidden
            onChange={handleImportFile}
          />
        </Stack>
      </Paper>

      <Stack
        direction="row"
        spacing={1}
        flexWrap="wrap"
        useFlexGap
        sx={{ mt: 3, color: "text.secondary" }}
      >
        <Chip size="small" variant="outlined" label={`${data.totalProductos} productos en catálogo`} />
        <Chip size="small" variant="outlined" label={`${data.unidadesTotales.toLocaleString("es-CO")} uds. totales`} />
        <Chip size="small" variant="outlined" label="Datos locales (localStorage)" />
      </Stack>
    </Box>
  );
}

export default function Home() {
  return <BoxAdmin content={<DashboardContent />} />;
}
