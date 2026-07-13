import { useEffect, useState } from "react";
import { api } from "../../utils/api";

/**
 * Hook: dado un ingreso base, devuelve el cupo preaprobado calculado por el back.
 *
 * - Debounce de 400ms para no saturar la API mientras el usuario tipea.
 * - Cancela la respuesta si el componente se desmonta o el input cambia.
 * - Devuelve null cuando el ingreso está vacío o no es positivo.
 *
 * @param {string|number} ingresoBase
 * @returns {{
 *   preview: null | {
 *     ingreso_base: number,
 *     cuota_maxima: number,
 *     cupo_total: number,
 *     porcentaje_aplicado: number,
 *     numero_cuotas: number,
 *     numero_cuotas_max: number,
 *   },
 *   loading: boolean
 * }}
 */
export function useCupoPreview(ingresoBase, obligacionesMensuales = 0) {
  const [preview, setPreview] = useState(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const n = Number(ingresoBase);
    if (!Number.isFinite(n) || n <= 0) {
      setPreview(null);
      setLoading(false);
      return;
    }
    const oblig = Number(obligacionesMensuales) || 0;
    setLoading(true);
    let cancelled = false;
    const handle = setTimeout(async () => {
      try {
        const result = await api.post("/cupo/calcular", {
          ingreso_base: n,
          obligaciones_mensuales: oblig,
        });
        if (!cancelled) setPreview(result);
      } catch {
        if (!cancelled) setPreview(null);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 400);
    return () => {
      cancelled = true;
      clearTimeout(handle);
    };
  }, [ingresoBase, obligacionesMensuales]);

  return { preview, loading };
}
