import { useEffect, useState } from "react";
import { api } from "../../utils/api";

/**
 * Hook: dado capital + número de cuotas + fecha, pide al back un preview
 * del plan de pago. Debounce 400ms para no saturar mientras el usuario
 * digita el modal de venta.
 *
 * @param {number|string} capital
 * @param {number|string|null} numeroCuotas
 * @param {string|null} fecha 'YYYY-MM-DD'
 * @returns {{
 *   plan: null | {
 *     capital: number,
 *     tasa_interes_mensual: number,
 *     numero_cuotas: number,
 *     numero_cuotas_max: number,
 *     monto_interes_total: number,
 *     monto_a_pagar: number,
 *     cuota_mensual_aprox: number,
 *     cuotas: Array<{numero:number, fecha_vencimiento:string, monto_capital:number, monto_interes:number, monto_total:number}>
 *   },
 *   loading: boolean
 * }}
 */
export function usePlanPreview(capital, numeroCuotas, fecha) {
  const [plan, setPlan] = useState(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const cap = Number(capital);
    if (!Number.isFinite(cap) || cap <= 0) {
      setPlan(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    let cancelled = false;
    const handle = setTimeout(async () => {
      try {
        const body = { capital: cap };
        const n = Number(numeroCuotas);
        if (Number.isFinite(n) && n > 0) body.numero_cuotas = n;
        if (fecha) body.fecha = fecha;

        const result = await api.post("/cuotas/preview", body);
        if (!cancelled) setPlan(result);
      } catch {
        if (!cancelled) setPlan(null);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 400);
    return () => {
      cancelled = true;
      clearTimeout(handle);
    };
  }, [capital, numeroCuotas, fecha]);

  return { plan, loading };
}
