<?php

declare(strict_types=1);

namespace App\DTOs;

/**
 * Resultado inmutable del cálculo de cupo preaprobado para un cliente.
 *
 * Modelo: capacidad de pago + valor presente.
 *   cuota_maxima = ingreso × porcentaje − obligaciones_mensuales
 *   cupo_total   = valor presente de esa cuota a la tasa i durante n meses
 *                = cuota_maxima × (1 − (1+i)^−n) / i
 */
final readonly class CalculoCupoResult
{
    public function __construct(
        public float $ingresoBase,
        public float $obligacionesMensuales,
        public float $cuotaMaxima,
        public float $cupoTotal,
        public float $porcentajeAplicado,
        public float $tasaEa,
        public int $numeroCuotas,
        public int $numeroCuotasMax,
    ) {}

    /**
     * @return array{
     *   ingreso_base: float,
     *   obligaciones_mensuales: float,
     *   cuota_maxima: float,
     *   cupo_total: float,
     *   porcentaje_aplicado: float,
     *   tasa_ea: float,
     *   numero_cuotas: int,
     *   numero_cuotas_max: int
     * }
     */
    public function toArray(): array
    {
        return [
            'ingreso_base' => $this->ingresoBase,
            'obligaciones_mensuales' => $this->obligacionesMensuales,
            'cuota_maxima' => $this->cuotaMaxima,
            'cupo_total' => $this->cupoTotal,
            'porcentaje_aplicado' => $this->porcentajeAplicado,
            'tasa_ea' => $this->tasaEa,
            'numero_cuotas' => $this->numeroCuotas,
            'numero_cuotas_max' => $this->numeroCuotasMax,
        ];
    }
}
