import React from "react";
import {
  Box,
  Paper,
  Typography,
  TextField,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Skeleton,
  Stack,
  Divider,
  Checkbox,
  FormControlLabel,
  Alert,
} from "@mui/material";
import TrendingUpIcon from "@mui/icons-material/TrendingUp";
import { formatMoney } from "../../utils/ventasFinance";

export const RELACIONES = ["Familiar", "Amigo", "Laboral", "Otro"];

/**
 * Campos compartidos del formulario de cliente (registrar y editar).
 *
 * Props:
 * - form: objeto del formulario (nombre, documento, ..., ingreso_base, referencia_*)
 * - setField(key, value): callback de cambio por campo
 * - preview: resultado del hook useCupoPreview (o null)
 * - previewLoading: boolean
 * - referenciaOpcional: si true, los campos de referencia no muestran asterisco (útil
 *                       al editar clientes legacy creados antes del requerimiento)
 */
export default function ClienteFormFields({
  form,
  setField,
  preview,
  previewLoading,
  referenciaOpcional = false,
  requiereConsentimiento = false,
}) {
  const SectionTitle = ({ children }) => (
    <Typography
      variant="subtitle2"
      fontWeight={700}
      sx={{ mt: 2, mb: 0.5, color: "text.primary" }}
    >
      {children}
    </Typography>
  );

  return (
    <Box>
      <SectionTitle>Datos personales</SectionTitle>
      <Stack spacing={1.5}>
        <TextField
          required
          label="Nombre completo"
          name="nombre"
          fullWidth
          value={form.nombre || ""}
          onChange={(e) => setField("nombre", e.target.value)}
          size="small"
        />
        <TextField
          required
          label="Documento"
          name="documento"
          fullWidth
          value={form.documento || ""}
          onChange={(e) => setField("documento", e.target.value)}
          size="small"
        />
        <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5}>
          <TextField
            label="Teléfono"
            name="telefono"
            fullWidth
            value={form.telefono || ""}
            onChange={(e) => setField("telefono", e.target.value)}
            size="small"
          />
          <TextField
            label="Dirección"
            name="direccion"
            fullWidth
            value={form.direccion || ""}
            onChange={(e) => setField("direccion", e.target.value)}
            size="small"
          />
        </Stack>
      </Stack>

      <Divider sx={{ my: 2 }} />

      <SectionTitle>Información financiera</SectionTitle>
      <Stack spacing={1.5}>
        <TextField
          required
          label="Ingreso base mensual"
          name="ingreso_base"
          type="number"
          fullWidth
          inputProps={{ min: 0, step: "1" }}
          value={form.ingreso_base ?? ""}
          onChange={(e) => setField("ingreso_base", e.target.value)}
          helperText="Lo que el cliente reporta ganar al mes (salario base). Define su capacidad de pago."
          size="small"
        />

        <TextField
          label="Obligaciones mensuales (otras deudas)"
          name="obligaciones_mensuales"
          type="number"
          fullWidth
          inputProps={{ min: 0, step: "1" }}
          value={form.obligaciones_mensuales ?? ""}
          onChange={(e) => setField("obligaciones_mensuales", e.target.value)}
          helperText="Cuánto paga al mes en otras deudas. Se resta de su capacidad de pago."
          size="small"
        />

        {previewLoading && <Skeleton variant="rounded" height={88} />}

        {preview && !previewLoading && (
          <Paper
            variant="outlined"
            sx={{
              p: 1.5,
              borderRadius: 2,
              borderLeft: "4px solid",
              borderLeftColor: "primary.main",
              bgcolor: "action.hover",
            }}
          >
            <Stack
              direction={{ xs: "column", sm: "row" }}
              alignItems="center"
              spacing={2}
            >
              <Box sx={{ flex: 1 }}>
                <Stack direction="row" alignItems="center" spacing={0.75}>
                  <TrendingUpIcon fontSize="small" color="primary" />
                  <Typography variant="caption" fontWeight={700} color="text.secondary">
                    CUPO PREAPROBADO
                  </Typography>
                </Stack>
                <Typography variant="h6" fontWeight={800} color="primary.main">
                  {formatMoney(preview.cupo_total)}
                </Typography>
              </Box>
              <Box sx={{ flex: 1 }}>
                <Typography variant="caption" fontWeight={700} color="text.secondary">
                  CUOTA MÁXIMA MENSUAL
                </Typography>
                <Typography variant="body1" fontWeight={700}>
                  {formatMoney(preview.cuota_maxima)}
                </Typography>
              </Box>
            </Stack>
            <Typography
              variant="caption"
              color="text.secondary"
              display="block"
              sx={{ mt: 1 }}
            >
              Capacidad de pago = {(preview.porcentaje_aplicado * 100).toFixed(0)}% del ingreso
              {Number(preview.obligaciones_mensuales) > 0
                ? ` − ${formatMoney(preview.obligaciones_mensuales)} de obligaciones`
                : ""}
              . Cupo = valor presente a {(preview.tasa_ea * 100).toFixed(2)}% E.A. ×{" "}
              {preview.numero_cuotas} cuotas.
            </Typography>
          </Paper>
        )}

        <TextField
          required
          label="Cupo de crédito autorizado"
          name="cupo_credito"
          type="number"
          fullWidth
          inputProps={{ min: 0, step: "1" }}
          value={form.cupo_credito ?? ""}
          onChange={(e) => setField("cupo_credito", e.target.value)}
          helperText={
            preview
              ? "Por defecto se asigna el preaprobado. Puedes ajustarlo manualmente si lo necesitas."
              : "Indica primero el ingreso base para ver el cupo sugerido."
          }
          size="small"
        />
      </Stack>

      <Divider sx={{ my: 2 }} />

      <SectionTitle>Persona de referencia</SectionTitle>
      <Stack spacing={1.5}>
        <TextField
          required={!referenciaOpcional}
          label="Nombre de la referencia"
          name="referencia_nombre"
          fullWidth
          value={form.referencia_nombre || ""}
          onChange={(e) => setField("referencia_nombre", e.target.value)}
          size="small"
        />
        <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5}>
          <TextField
            label="Teléfono de la referencia"
            name="referencia_telefono"
            fullWidth
            value={form.referencia_telefono || ""}
            onChange={(e) => setField("referencia_telefono", e.target.value)}
            size="small"
          />
          <FormControl fullWidth size="small" required={!referenciaOpcional}>
            <InputLabel id="referencia-relacion-label">Relación</InputLabel>
            <Select
              labelId="referencia-relacion-label"
              label="Relación"
              value={form.referencia_relacion || ""}
              onChange={(e) => setField("referencia_relacion", e.target.value)}
            >
              <MenuItem value="">
                <em>Selecciona…</em>
              </MenuItem>
              {RELACIONES.map((r) => (
                <MenuItem key={r} value={r}>
                  {r}
                </MenuItem>
              ))}
            </Select>
          </FormControl>
        </Stack>
      </Stack>

      {requiereConsentimiento && (
        <>
          <Divider sx={{ my: 2 }} />
          <SectionTitle>Autorización de tratamiento de datos (Ley 1581 de 2012)</SectionTitle>
          <Alert severity="info" sx={{ mb: 1 }}>
            Estos datos se almacenan cifrados y se usan solo para gestionar el crédito. Consulta la{" "}
            <a href="/privacidad" target="_blank" rel="noopener noreferrer">
              Política de Tratamiento de Datos
            </a>
            .
          </Alert>
          <FormControlLabel
            control={
              <Checkbox
                checked={Boolean(form.autorizacion_datos)}
                onChange={(e) => setField("autorizacion_datos", e.target.checked)}
              />
            }
            label="El cliente autoriza, de forma previa, expresa e informada, el tratamiento de sus datos personales."
          />
          <FormControlLabel
            control={
              <Checkbox
                checked={Boolean(form.referencia_autoriza)}
                onChange={(e) => setField("referencia_autoriza", e.target.checked)}
              />
            }
            label="La persona de referencia autorizó que se registren sus datos de contacto."
          />
        </>
      )}
    </Box>
  );
}
