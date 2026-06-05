import React from "react";
import {
  Box,
  Paper,
  Typography,
  Stack,
  Skeleton,
  Accordion,
  AccordionSummary,
  AccordionDetails,
} from "@mui/material";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import CalculateIcon from "@mui/icons-material/Calculate";
import { formatMoney } from "../../utils/ventasFinance";
import CuotasTable from "./CuotasTable";

/**
 * Card que muestra el plan de pago calculado por el back en vivo.
 *
 * Props:
 * - plan: resultado del hook usePlanPreview (o null)
 * - loading: boolean
 */
export default function CuotasPlanPreview({ plan, loading }) {
  if (loading) {
    return <Skeleton variant="rounded" height={96} sx={{ mt: 1.5 }} />;
  }
  if (!plan) return null;

  return (
    <Paper
      variant="outlined"
      sx={{
        p: 1.75,
        mt: 1.5,
        borderRadius: 2,
        borderLeft: "4px solid",
        borderLeftColor: "primary.main",
        bgcolor: "action.hover",
      }}
    >
      <Stack direction="row" alignItems="center" spacing={0.75} sx={{ mb: 1 }}>
        <CalculateIcon fontSize="small" color="primary" />
        <Typography variant="caption" fontWeight={700} color="text.secondary">
          PLAN DE PAGO
        </Typography>
      </Stack>

      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: { xs: "1fr 1fr", sm: "repeat(4, 1fr)" },
          gap: 1.5,
          mb: 1,
        }}
      >
        <Box>
          <Typography variant="caption" color="text.secondary" display="block">
            Cuotas mensuales
          </Typography>
          <Typography variant="body2" fontWeight={700}>
            {plan.numero_cuotas} × {formatMoney(plan.cuota_mensual_aprox)}
          </Typography>
        </Box>
        <Box>
          <Typography variant="caption" color="text.secondary" display="block">
            Tasa mensual
          </Typography>
          <Typography variant="body2" fontWeight={700}>
            {(Number(plan.tasa_interes_mensual) * 100).toFixed(2)}%
          </Typography>
        </Box>
        <Box>
          <Typography variant="caption" color="text.secondary" display="block">
            Interés total
          </Typography>
          <Typography variant="body2" fontWeight={700} color="warning.dark">
            {formatMoney(plan.monto_interes_total)}
          </Typography>
        </Box>
        <Box>
          <Typography variant="caption" color="text.secondary" display="block">
            Total a pagar
          </Typography>
          <Typography variant="body2" fontWeight={800} color="primary.main">
            {formatMoney(plan.monto_a_pagar)}
          </Typography>
        </Box>
      </Box>

      <Accordion
        elevation={0}
        sx={{
          bgcolor: "transparent",
          "&:before": { display: "none" },
          "& .MuiAccordionSummary-root": {
            minHeight: 36,
            px: 0,
          },
          "& .MuiAccordionSummary-content": { my: 0 },
          "& .MuiAccordionDetails-root": { px: 0, pt: 1 },
        }}
      >
        <AccordionSummary expandIcon={<ExpandMoreIcon />}>
          <Typography variant="caption" color="text.secondary">
            Ver desglose de las {plan.numero_cuotas} cuotas
          </Typography>
        </AccordionSummary>
        <AccordionDetails>
          <CuotasTable cuotas={plan.cuotas} />
        </AccordionDetails>
      </Accordion>
    </Paper>
  );
}
