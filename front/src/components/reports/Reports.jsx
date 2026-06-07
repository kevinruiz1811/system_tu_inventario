import React, { useEffect, useMemo, useState, useCallback } from "react";
import {
  Box,
  Typography,
  Paper,
  Stack,
  Chip,
  Skeleton,
  Tooltip as MuiTooltip,
  IconButton,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
} from "@mui/material";
import RefreshIcon from "@mui/icons-material/Refresh";
import PaidIcon from "@mui/icons-material/Paid";
import PaymentsIcon from "@mui/icons-material/Payments";
import ShoppingCartIcon from "@mui/icons-material/ShoppingCart";
import GroupIcon from "@mui/icons-material/Group";
import Inventory2Icon from "@mui/icons-material/Inventory2";
import WarningAmberIcon from "@mui/icons-material/WarningAmber";
import BlockIcon from "@mui/icons-material/Block";
import ReceiptLongIcon from "@mui/icons-material/ReceiptLong";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  PieChart,
  Pie,
  Cell,
  CartesianGrid,
  Legend,
} from "recharts";
import BoxAdmin from "../BoxAdmin/BoxAdmin";
import { useLocation } from "react-router-dom";
import {
  getSaldo,
  sumAbonos,
  normalizeVenta,
  resolveClienteNombre,
  formatMoney,
} from "../../utils/ventasFinance";
import { api, extractValidationMessage } from "../../utils/api";
import Swal from "sweetalert2";

const CHART_COLORS = [
  "#1976d2",
  "#2e7d32",
  "#ed6c02",
  "#9c27b0",
  "#d32f2f",
  "#0288d1",
  "#6a1b9a",
  "#00796b",
  "#c62828",
  "#5d4037",
];

const tickMoney = (v) => {
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(1)}M`;
  if (v >= 1_000) return `${(v / 1_000).toFixed(0)}k`;
  return String(v);
};

function TooltipMonto({ active, payload, label, units = false }) {
  if (!active || !payload?.length) return null;
  const row = payload[0].payload;
  // Tomamos el valor de la serie que se está renderizando (dataKey) y caemos
  // a los nombres de campo conocidos. El formato (moneda vs. unidades) lo decide
  // de forma explícita la prop `units` que envía cada gráfica, no una heurística.
  const raw =
    row[payload[0].dataKey] ??
    row.value ??
    row.total ??
    row.saldo ??
    row.unidades ??
    row.compras ??
    row.abonos ??
    row.cobrado ??
    row.valor ??
    0;
  const val = Number(raw) || 0;
  return (
    <Paper elevation={3} sx={{ px: 1.5, py: 1 }}>
      <Typography variant="caption" color="text.secondary" display="block">
        {label ?? row.name ?? row.mes ?? row.nombre ?? row.categoria}
      </Typography>
      <Typography variant="body2" fontWeight={600}>
        {units ? `${val.toLocaleString("es-CO")} uds.` : formatMoney(val)}
      </Typography>
    </Paper>
  );
}

function buildSeries(ventas, clientes, productos) {
  // 1) Cartera pendiente por cliente (top 10)
  const saldoCliente = {};
  for (const v of ventas) {
    const saldo = getSaldo(v);
    if (saldo <= 0) continue;
    const label = resolveClienteNombre(v, clientes);
    saldoCliente[label] = (saldoCliente[label] || 0) + saldo;
  }
  const carteraCliente = Object.entries(saldoCliente)
    .map(([nombre, saldo]) => ({ nombre, saldo }))
    .sort((a, b) => b.saldo - a.saldo)
    .slice(0, 10);

  // 2) Unidades por categoría
  const catAcc = {};
  for (const row of productos) {
    const cat = (row.categoria || "").trim() || "Sin categoría";
    catAcc[cat] = (catAcc[cat] || 0) + (Number(row.cantidad) || 0);
  }
  const stockCategoria = Object.entries(catAcc)
    .map(([categoria, unidades]) => ({ categoria, unidades }))
    .sort((a, b) => b.unidades - a.unidades)
    .slice(0, 12);

  // 3) Evolución mensual: compras y abonos por mes
  const mesAcc = {};
  for (const v of ventas) {
    const mes = (v.fecha || "").slice(0, 7);
    if (!/^\d{4}-\d{2}$/.test(mes)) continue;
    if (!mesAcc[mes]) mesAcc[mes] = { mes, compras: 0, abonos: 0 };
    mesAcc[mes].compras += Number(v.valor_total) || 0;
    for (const a of v.abonos || []) {
      const ma = (a.fecha || "").slice(0, 7);
      if (!/^\d{4}-\d{2}$/.test(ma)) continue;
      if (!mesAcc[ma]) mesAcc[ma] = { mes: ma, compras: 0, abonos: 0 };
      mesAcc[ma].abonos += Number(a.monto) || 0;
    }
  }
  const evolucion = Object.values(mesAcc).sort((a, b) =>
    a.mes.localeCompare(b.mes),
  );

  // 4) Estado de productos (OK / Bajo / Agotado)
  let ok = 0,
    bajo = 0,
    agotado = 0;
  for (const p of productos) {
    const c = Number(p.cantidad) || 0;
    const m = Number(p.stock_minimo) || 5;
    if (c === 0) agotado++;
    else if (c <= m) bajo++;
    else ok++;
  }
  const estadoProductos = [
    { name: "OK", value: ok, color: "#2e7d32" },
    { name: "Stock bajo", value: bajo, color: "#ed6c02" },
    { name: "Agotado", value: agotado, color: "#d32f2f" },
  ].filter((x) => x.value > 0);

  // 5) Top productos por valor inventariado (cantidad × precio)
  const topProductos = [...productos]
    .map((p) => ({
      nombre: p.nombre || p.codigo || `#${p.id}`,
      valor: (Number(p.cantidad) || 0) * (Number(p.precio) || 0),
    }))
    .filter((x) => x.valor > 0)
    .sort((a, b) => b.valor - a.valor)
    .slice(0, 10);

  return { carteraCliente, stockCategoria, evolucion, estadoProductos, topProductos };
}

function KpiCard({ label, value, icon, color = "primary.main", sub }) {
  return (
    <Paper
      sx={{
        p: 2.5,
        borderRadius: 3,
        border: "1px solid",
        borderColor: "divider",
        display: "flex",
        gap: 1.5,
        alignItems: "flex-start",
      }}
      elevation={0}
    >
      <Box
        sx={{
          width: 40,
          height: 40,
          borderRadius: 2,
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
        <Typography variant="caption" color="text.secondary" fontWeight={700} sx={{ letterSpacing: "0.04em" }}>
          {label}
        </Typography>
        <Typography variant="h6" fontWeight={800} sx={{ mt: 0.25 }} noWrap>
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

function ChartBox({ title, subtitle, minH, children }) {
  return (
    <Paper sx={{ p: 2, height: "100%", borderRadius: 3, border: "1px solid", borderColor: "divider" }} elevation={0}>
      <Typography variant="subtitle1" fontWeight={700} gutterBottom>
        {title}
      </Typography>
      {subtitle ? (
        <Typography variant="caption" color="text.secondary" display="block" sx={{ mb: 1 }}>
          {subtitle}
        </Typography>
      ) : null}
      <Box sx={{ width: "100%", height: minH }}>{children}</Box>
    </Paper>
  );
}

function EmptyChart({ msg = "Sin datos suficientes todavía." }) {
  return (
    <Box display="flex" alignItems="center" justifyContent="center" height="100%" minHeight={220}>
      <Typography variant="body2" color="text.secondary" align="center" px={2}>
        {msg}
      </Typography>
    </Box>
  );
}

const ReportsContent = () => {
  const location = useLocation();
  const [ventas, setVentas] = useState([]);
  const [clientes, setClientes] = useState([]);
  const [productos, setProductos] = useState([]);
  // Reporte de ganancia (Fase 6) — calculado server-side por GananciaService.
  const [ganancia, setGanancia] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshTick, setRefreshTick] = useState(0);
  // Filtro de periodo: 'todos' o un año/mes específico.
  const [filtroAnio, setFiltroAnio] = useState("todos");
  const [filtroMes, setFiltroMes] = useState("todos");

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    (async () => {
      try {
        const [v, c, p, g] = await Promise.all([
          api.get("/ventas"),
          api.get("/clientes"),
          api.get("/productos"),
          api.get("/reportes/ganancia?meses=24"),
        ]);
        if (cancelled) return;
        setVentas((Array.isArray(v) ? v : []).map(normalizeVenta));
        setClientes(Array.isArray(c) ? c : []);
        setProductos(Array.isArray(p) ? p : []);
        setGanancia(g);
      } catch (err) {
        Swal.fire({
          icon: "error",
          title: "No se pudo cargar reportes",
          text: extractValidationMessage(err),
        });
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [refreshTick, location.pathname]);

  // Años presentes en las ventas, para poblar el selector del filtro.
  const aniosDisponibles = useMemo(() => {
    const set = new Set();
    for (const v of ventas) {
      const y = String(v.fecha || "").slice(0, 4);
      if (/^\d{4}$/.test(y)) set.add(y);
    }
    return Array.from(set).sort();
  }, [ventas]);

  // ¿La fecha 'YYYY-MM-DD' cae dentro del periodo seleccionado?
  const periodoMatch = useCallback(
    (fechaStr) => {
      const s = String(fechaStr || "");
      if (filtroAnio !== "todos" && s.slice(0, 4) !== filtroAnio) return false;
      if (filtroMes !== "todos" && s.slice(5, 7) !== filtroMes) return false;
      return true;
    },
    [filtroAnio, filtroMes],
  );

  const hayFiltro = filtroAnio !== "todos" || filtroMes !== "todos";

  // Ventas cuya fecha cae en el periodo. Las métricas de flujo (cartera, ventas,
  // abonos) usan esto; las de inventario son una foto actual (no se filtran).
  const ventasPeriodo = useMemo(
    () => ventas.filter((v) => periodoMatch(v.fecha)),
    [ventas, periodoMatch],
  );

  // Ganancia cobrada que cae en el periodo (la serie por_mes ya viene del back).
  // Solo se muestran los años que tienen ventas (aniosDisponibles), de modo que el
  // rango amplio que devuelve el back no arrastre meses de años sin información (p. ej. 2024).
  const gananciaPorMesPeriodo = useMemo(() => {
    const serie = ganancia?.por_mes ?? [];
    const aniosConDatos = new Set(aniosDisponibles);
    return serie.filter((m) => {
      const mes = String(m.mes || "");
      const anio = mes.slice(0, 4);
      if (aniosConDatos.size > 0 && !aniosConDatos.has(anio)) return false;
      if (filtroAnio !== "todos" && anio !== filtroAnio) return false;
      if (filtroMes !== "todos" && mes.slice(5, 7) !== filtroMes) return false;
      return true;
    });
  }, [ganancia, filtroAnio, filtroMes, aniosDisponibles]);

  const gananciaCobradaPeriodo = useMemo(
    () => gananciaPorMesPeriodo.reduce((s, m) => s + (Number(m.cobrado) || 0), 0),
    [gananciaPorMesPeriodo],
  );

  const kpis = useMemo(() => {
    const flujo = ventasPeriodo; // métricas de ventas → filtradas por periodo
    const cartera = flujo.reduce((s, v) => s + getSaldo(v), 0);
    const totalCompras = flujo.reduce(
      (s, v) => s + (Number(v.valor_total) || 0),
      0,
    );
    const totalAbonos = flujo.reduce((s, v) => s + sumAbonos(v.abonos), 0);
    const ventasConSaldo = flujo.filter((v) => getSaldo(v) > 0).length;
    // Inventario: foto actual, no depende del periodo.
    const totalUnidades = productos.reduce(
      (s, p) => s + (Number(p.cantidad) || 0),
      0,
    );
    const stockBajo = productos.filter((p) => {
      const c = Number(p.cantidad) || 0;
      const m = Number(p.stock_minimo) || 5;
      return c > 0 && c <= m;
    }).length;
    const agotados = productos.filter(
      (p) => (Number(p.cantidad) || 0) === 0,
    ).length;
    const clientesConDeuda = new Set(
      flujo.filter((v) => getSaldo(v) > 0).map((v) => String(v.cliente_id)),
    ).size;
    return {
      cartera,
      totalCompras,
      totalAbonos,
      ventasConSaldo,
      totalUnidades,
      stockBajo,
      agotados,
      clientesConDeuda,
      totalProductos: productos.length,
      totalVentas: flujo.length,
      totalClientes: clientes.length,
    };
  }, [ventasPeriodo, clientes, productos]);

  const series = useMemo(
    () => buildSeries(ventasPeriodo, clientes, productos),
    [ventasPeriodo, clientes, productos],
  );

  return (
    <Box p={{ xs: 2, sm: 4 }}>
      <Stack
        direction="row"
        alignItems="center"
        justifyContent="space-between"
        flexWrap="wrap"
        gap={1}
        sx={{ mb: 3 }}
      >
        <Box>
          <Typography variant="h4" component="h1" fontWeight={800}>
            Reportes
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Indicadores y gráficas calculados automáticamente a partir de tus ventas,
            clientes y productos.
          </Typography>
        </Box>
        <Stack direction="row" spacing={1.5} alignItems="center" flexWrap="wrap" useFlexGap>
          <FormControl size="small" sx={{ minWidth: 120 }}>
            <InputLabel id="filtro-anio">Año</InputLabel>
            <Select
              labelId="filtro-anio"
              label="Año"
              value={filtroAnio}
              onChange={(e) => setFiltroAnio(e.target.value)}
            >
              <MenuItem value="todos">Todos</MenuItem>
              {aniosDisponibles.map((a) => (
                <MenuItem key={a} value={a}>
                  {a}
                </MenuItem>
              ))}
            </Select>
          </FormControl>
          <FormControl size="small" sx={{ minWidth: 130 }}>
            <InputLabel id="filtro-mes">Mes</InputLabel>
            <Select
              labelId="filtro-mes"
              label="Mes"
              value={filtroMes}
              onChange={(e) => setFiltroMes(e.target.value)}
            >
              <MenuItem value="todos">Todos</MenuItem>
              {[
                ["01", "Enero"], ["02", "Febrero"], ["03", "Marzo"],
                ["04", "Abril"], ["05", "Mayo"], ["06", "Junio"],
                ["07", "Julio"], ["08", "Agosto"], ["09", "Septiembre"],
                ["10", "Octubre"], ["11", "Noviembre"], ["12", "Diciembre"],
              ].map(([num, nombre]) => (
                <MenuItem key={num} value={num}>
                  {nombre}
                </MenuItem>
              ))}
            </Select>
          </FormControl>
          <MuiTooltip title="Refrescar datos">
            <IconButton onClick={() => setRefreshTick((n) => n + 1)} disabled={loading}>
              <RefreshIcon />
            </IconButton>
          </MuiTooltip>
        </Stack>
      </Stack>

      {hayFiltro && (
        <Chip
          color="primary"
          variant="outlined"
          onDelete={() => {
            setFiltroAnio("todos");
            setFiltroMes("todos");
          }}
          label={`Filtrando: ${filtroMes !== "todos" ? `${filtroMes}/` : ""}${filtroAnio !== "todos" ? filtroAnio : "todos los años"} · ${kpis.totalVentas} ventas`}
          sx={{ mb: 2 }}
        />
      )}

      {/* KPI cards */}
      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: {
            xs: "1fr",
            sm: "repeat(2, 1fr)",
            md: "repeat(4, 1fr)",
          },
          gap: 2,
          mb: 3,
        }}
      >
        {loading ? (
          Array.from({ length: 8 }).map((_, i) => (
            <Skeleton key={i} variant="rounded" height={92} />
          ))
        ) : (
          <>
            <KpiCard
              label="CARTERA PENDIENTE"
              value={formatMoney(kpis.cartera)}
              icon={<PaymentsIcon />}
              color="warning.main"
              sub={`${kpis.ventasConSaldo} ventas con saldo`}
            />
            <KpiCard
              label="VENTAS HISTÓRICAS"
              value={formatMoney(kpis.totalCompras)}
              icon={<ShoppingCartIcon />}
              color="primary.main"
              sub={`${kpis.totalVentas} ventas registradas`}
            />
            <KpiCard
              label="ABONOS HISTÓRICOS"
              value={formatMoney(kpis.totalAbonos)}
              icon={<PaidIcon />}
              color="success.main"
              sub="Suma de todos los pagos"
            />
            <KpiCard
              label="CLIENTES CON DEUDA"
              value={`${kpis.clientesConDeuda}`}
              icon={<GroupIcon />}
              color="warning.dark"
              sub={`de ${kpis.totalClientes} clientes`}
            />
            <KpiCard
              label="UNIDADES EN INVENTARIO"
              value={kpis.totalUnidades.toLocaleString("es-CO")}
              icon={<Inventory2Icon />}
              color="primary.main"
              sub={`${kpis.totalProductos} referencias`}
            />
            <KpiCard
              label="STOCK BAJO"
              value={`${kpis.stockBajo}`}
              icon={<WarningAmberIcon />}
              color="warning.main"
              sub="por debajo del mínimo"
            />
            <KpiCard
              label="AGOTADOS"
              value={`${kpis.agotados}`}
              icon={<BlockIcon />}
              color="error.main"
              sub="con cantidad en cero"
            />
            <KpiCard
              label="TICKET PROMEDIO"
              value={
                kpis.totalVentas > 0
                  ? formatMoney(kpis.totalCompras / kpis.totalVentas)
                  : formatMoney(0)
              }
              icon={<ReceiptLongIcon />}
              color="primary.dark"
              sub="valor medio por venta"
            />
          </>
        )}
      </Box>

      {/* Sección Ganancia Financiera (Fase 6) */}
      <Box sx={{ mt: 1, mb: 3 }}>
        <Typography variant="h6" fontWeight={700} sx={{ mb: 0.5 }}>
          Ganancia financiera
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          Intereses generados por las ventas a crédito. La ganancia cobrada se
          calcula prorrateando cada abono entre el capital y el interés de la
          cuota a la que se aplica.
        </Typography>

        <Box
          sx={{
            display: "grid",
            gridTemplateColumns: { xs: "1fr", sm: "repeat(3, 1fr)" },
            gap: 2,
            mb: 2,
          }}
        >
          {loading || !ganancia ? (
            Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} variant="rounded" height={92} />
            ))
          ) : (
            <>
              <KpiCard
                label={hayFiltro ? "GANANCIA COBRADA (PERIODO)" : "GANANCIA COBRADA"}
                value={formatMoney(hayFiltro ? gananciaCobradaPeriodo : ganancia.resumen.cobrado)}
                icon={<PaidIcon />}
                color="success.main"
                sub={hayFiltro ? "Intereses recibidos en el periodo" : "Intereses recibidos hasta hoy"}
              />
              <KpiCard
                label="GANANCIA PENDIENTE"
                value={formatMoney(ganancia.resumen.pendiente)}
                icon={<PaymentsIcon />}
                color="warning.main"
                sub="Intereses por cobrar (total)"
              />
              <KpiCard
                label="GANANCIA TOTAL PREVISTA"
                value={formatMoney(ganancia.resumen.total_previsto)}
                icon={<ReceiptLongIcon />}
                color="primary.main"
                sub="Suma de intereses del plan (total)"
              />
            </>
          )}
        </Box>

        <ChartBox
          title="Ganancia cobrada por mes"
          subtitle="Intereses efectivamente recibidos, agrupados por la fecha del abono"
          minH={280}
        >
          {loading || !ganancia ? (
            <Skeleton variant="rounded" height="100%" />
          ) : gananciaPorMesPeriodo.every((m) => m.cobrado === 0) ? (
            <EmptyChart msg="No se cobraron intereses en este periodo." />
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={gananciaPorMesPeriodo}
                margin={{ top: 8, right: 8, left: 0, bottom: 32 }}
              >
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="mes"
                  tick={{ fontSize: 11 }}
                  angle={-25}
                  textAnchor="end"
                  height={60}
                />
                <YAxis tickFormatter={tickMoney} width={48} tick={{ fontSize: 11 }} />
                <Tooltip content={<TooltipMonto />} />
                <Bar dataKey="cobrado" name="Ganancia cobrada" fill="#2e7d32" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </ChartBox>
      </Box>

      {/* Charts */}
      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: {
            xs: "1fr",
            lg: "repeat(2, minmax(0, 1fr))",
          },
          gap: 2,
        }}
      >
        <ChartBox
          title="Evolución mensual"
          subtitle="Compras a crédito vs abonos recibidos, por mes"
          minH={300}
        >
          {loading ? (
            <Skeleton variant="rounded" height="100%" />
          ) : series.evolucion.length === 0 ? (
            <EmptyChart />
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={series.evolucion}
                margin={{ top: 8, right: 8, left: 0, bottom: 32 }}
              >
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="mes"
                  tick={{ fontSize: 11 }}
                  angle={-25}
                  textAnchor="end"
                  height={60}
                />
                <YAxis tickFormatter={tickMoney} width={48} tick={{ fontSize: 11 }} />
                <Tooltip content={<TooltipMonto />} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="compras" name="Compras" fill="#1976d2" radius={[4, 4, 0, 0]} />
                <Bar dataKey="abonos" name="Abonos" fill="#2e7d32" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </ChartBox>

        <ChartBox
          title="Cartera pendiente por cliente"
          subtitle="Top 10 clientes con saldo por cobrar"
          minH={320}
        >
          {loading ? (
            <Skeleton variant="rounded" height="100%" />
          ) : series.carteraCliente.length === 0 ? (
            <EmptyChart msg="No hay clientes con deuda. ¡Bien!" />
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                layout="vertical"
                data={series.carteraCliente}
                margin={{ top: 8, right: 16, left: 8, bottom: 8 }}
              >
                <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                <XAxis type="number" tickFormatter={tickMoney} tick={{ fontSize: 11 }} />
                <YAxis
                  type="category"
                  dataKey="nombre"
                  width={130}
                  tick={{ fontSize: 10 }}
                  interval={0}
                />
                <Tooltip content={<TooltipMonto />} />
                <Bar dataKey="saldo" name="Saldo" fill="#ed6c02" radius={[0, 4, 4, 0]} barSize={18} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </ChartBox>

        <ChartBox
          title="Unidades por categoría"
          subtitle="Existencias del catálogo agrupadas por categoría"
          minH={300}
        >
          {loading ? (
            <Skeleton variant="rounded" height="100%" />
          ) : series.stockCategoria.length === 0 ? (
            <EmptyChart />
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={series.stockCategoria}
                margin={{ top: 8, right: 8, left: 0, bottom: 48 }}
              >
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="categoria"
                  tick={{ fontSize: 10 }}
                  interval={0}
                  angle={-30}
                  textAnchor="end"
                  height={70}
                />
                <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
                <Tooltip content={<TooltipMonto units />} />
                <Bar dataKey="unidades" name="Unidades" fill="#2e7d32" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </ChartBox>

        <ChartBox
          title="Estado del stock"
          subtitle="Distribución de productos por estado"
          minH={280}
        >
          {loading ? (
            <Skeleton variant="rounded" height="100%" />
          ) : series.estadoProductos.length === 0 ? (
            <EmptyChart />
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={series.estadoProductos}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  outerRadius={95}
                  label={({ name, percent }) =>
                    `${name} (${(percent * 100).toFixed(0)}%)`
                  }
                >
                  {series.estadoProductos.map((entry, i) => (
                    <Cell key={i} fill={entry.color || CHART_COLORS[i % CHART_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip content={<TooltipMonto units />} />
              </PieChart>
            </ResponsiveContainer>
          )}
        </ChartBox>

        <ChartBox
          title="Top productos por valor inventariado"
          subtitle="Cantidad × precio unitario (top 10)"
          minH={300}
        >
          {loading ? (
            <Skeleton variant="rounded" height="100%" />
          ) : series.topProductos.length === 0 ? (
            <EmptyChart />
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                layout="vertical"
                data={series.topProductos}
                margin={{ top: 8, right: 16, left: 8, bottom: 8 }}
              >
                <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                <XAxis type="number" tickFormatter={tickMoney} tick={{ fontSize: 11 }} />
                <YAxis
                  type="category"
                  dataKey="nombre"
                  width={130}
                  tick={{ fontSize: 10 }}
                  interval={0}
                />
                <Tooltip content={<TooltipMonto />} />
                <Bar dataKey="valor" name="Valor" fill="#1976d2" radius={[0, 4, 4, 0]} barSize={18} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </ChartBox>

        <ChartBox
          title="Composición del flujo histórico"
          subtitle="Cuánto se ha cobrado vs cuánto queda pendiente"
          minH={280}
        >
          {loading ? (
            <Skeleton variant="rounded" height="100%" />
          ) : kpis.totalCompras === 0 ? (
            <EmptyChart />
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={[
                    { name: "Cobrado", value: kpis.totalAbonos, color: "#2e7d32" },
                    { name: "Pendiente", value: kpis.cartera, color: "#ed6c02" },
                  ].filter((x) => x.value > 0)}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  outerRadius={95}
                  label={({ name, percent }) =>
                    `${name} (${(percent * 100).toFixed(0)}%)`
                  }
                >
                  <Cell fill="#2e7d32" />
                  <Cell fill="#ed6c02" />
                </Pie>
                <Tooltip content={<TooltipMonto />} />
              </PieChart>
            </ResponsiveContainer>
          )}
        </ChartBox>
      </Box>

      {/* Footer aclaratorio */}
      <Box sx={{ mt: 3 }}>
        <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
          <Chip
            size="small"
            label={`Última actualización: ${new Date().toLocaleString("es-CO")}`}
            variant="outlined"
          />
          <Chip
            size="small"
            label={`${kpis.totalVentas} ventas · ${kpis.totalClientes} clientes · ${kpis.totalProductos} productos`}
            variant="outlined"
            color="primary"
          />
        </Stack>
      </Box>
    </Box>
  );
};

export default function Reports() {
  return <BoxAdmin content={<ReportsContent />} />;
}
