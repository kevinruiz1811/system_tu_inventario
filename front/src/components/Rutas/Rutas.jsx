import React, { useEffect, useState } from "react";
import {
  Box,
  Card,
  CardContent,
  Typography,
  Button,
  Chip,
  Divider,
  CircularProgress,
  TextField,
} from "@mui/material";
import { api } from "../../utils/api";
import Swal from "sweetalert2";
import MapaRuta from "./MapaRuta";

export default function Rutas() {
  const [rutas, setRutas] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");

  useEffect(() => {
    (async () => {
      try {
        const data = await api.get("/rutas");
        setRutas(data);
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const filtered = rutas.filter((c) =>
    `${c.nombre} ${c.telefono} ${c.direccion}`
      .toLowerCase()
      .includes(search.toLowerCase())
  );

  const handleCobrar = (cliente) => {
    Swal.fire({
      icon: "info",
      title: "Cobro rápido",
      html: `
        <b>${cliente.nombre}</b><br/>
        Deuda total: <b>$${cliente.deuda_total}</b><br/><br/>
        Esta acción debe hacerse desde la venta correspondiente.
      `,
      showCancelButton: true,
      confirmButtonText: "Ir a cobrar",
    }).then((res) => {
      if (res.isConfirmed) {
        // Aquí puedes redirigir al detalle del cliente o ventas
        window.location.href = `/clientes/${cliente.id}`;
      }
    });
  };

  return (
    <Box p={3} sx={{ background: "#f5f7fb", minHeight: "100vh" }}>
      <MapaRuta clientes={filtered} />
      {/* HEADER */}
      <Typography variant="h4" fontWeight="bold" mb={2}>
        Ruta de Cobro
      </Typography>

      <TextField
        fullWidth
        size="small"
        placeholder="Buscar cliente..."
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        sx={{ mb: 2 }}
      />

      {/* LOADING */}
      {loading ? (
        <Box display="flex" justifyContent="center" mt={5}>
          <CircularProgress />
        </Box>
      ) : (
        filtered.map((c) => (
          <Card
            key={c.id}
            sx={{
              mb: 2,
              borderRadius: 3,
              boxShadow: "0 4px 12px rgba(0,0,0,0.08)",
            }}
          >
            <CardContent>
              {/* HEADER CLIENTE */}
              <Box
                display="flex"
                justifyContent="space-between"
                alignItems="center"
              >
                <Typography variant="h6" fontWeight="bold">
                  {c.nombre}
                </Typography>

                <Chip
                  label={`$${c.deuda_total}`}
                  color={c.deuda_total > 0 ? "error" : "success"}
                  sx={{ fontWeight: "bold" }}
                />
              </Box>

              <Typography variant="body2" color="text.secondary">
                {c.telefono}
              </Typography>

              <Typography variant="body2" color="text.secondary">
                {c.direccion}
              </Typography>

              <Divider sx={{ my: 1 }} />

              {/* INFO EXTRA */}
              <Box display="flex" justifyContent="space-between">
                <Typography variant="body2">
                  Ventas pendientes: {c.ventas_pendientes}
                </Typography>

                {c.latitud && c.longitud && (
                  <a
                    href={`https://www.google.com/maps?q=${c.latitud},${c.longitud}`}
                    target="_blank"
                    rel="noreferrer"
                    style={{ textDecoration: "none" }}
                  >
                    <Button size="small">Ver en mapa</Button>
                  </a>
                )}
              </Box>

              {/* ACCIONES */}
              <Box mt={2} display="flex" gap={1}>
                <Button
                  variant="contained"
                  color="primary"
                  fullWidth
                  onClick={() => handleCobrar(c)}
                >
                  Cobrar
                </Button>

                <Button
                  variant="outlined"
                  fullWidth
                  onClick={() =>
                    (window.location.href = `/clientes/${c.id}`)
                  }
                >
                  Detalle
                </Button>
              </Box>
            </CardContent>
          </Card>
        ))
      )}
    </Box>
  );
}