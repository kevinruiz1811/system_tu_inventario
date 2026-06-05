<?php

declare(strict_types=1);

namespace App\DTOs;

/**
 * Resultado inmutable del cálculo de cupo preaprobado para un cliente.
 *
 * Toda la matemática vive en App\Services\CupoService; este DTO solo
 * transporta el resultado de forma tipada hacia controladores y otros services.
 */
final readonly class CalculoCupoResult
{
    public function __construct(
        public float $ingresoBase,
        public float $cuotaMaxima,
        public float $cupoTotal,
        public float $porcentajeAplicado,
        public int $numeroCuotas,
        public int $numeroCuotasMax,
    ) {}

    /**
     * Serializa a array para respuestas JSON. Las claves van en snake_case
     * para mantener el contrato API consistente con el resto del sistema.
     *
     * @return array{
     *   ingreso_base: float,
     *   cuota_maxima: float,
     *   cupo_total: float,
     *   porcentaje_aplicado: float,
     *   numero_cuotas: int,
     *   numero_cuotas_max: int
     * }
     */
    public function toArray(): array
    {
        return [
            'ingreso_base' => $this->ingresoBase,
            'cuota_maxima' => $this->cuotaMaxima,
            'cupo_total' => $this->cupoTotal,
            'porcentaje_aplicado' => $this->porcentajeAplicado,
            'numero_cuotas' => $this->numeroCuotas,
            'numero_cuotas_max' => $this->numeroCuotasMax,
        ];
    }
}
