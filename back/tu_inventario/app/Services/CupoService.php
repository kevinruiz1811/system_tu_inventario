<?php

declare(strict_types=1);

namespace App\Services;

use App\DTOs\CalculoCupoResult;
use InvalidArgumentException;

/**
 * Calcula el cupo preaprobado de un cliente a partir de su ingreso base.
 *
 * Modelo de negocio (acordado con producto):
 *   cuota_maxima_mensual = ingreso_base × cupo_porcentaje_ingreso   (default 25%)
 *   cupo_total           = cuota_maxima_mensual × numero_cuotas     (default 12)
 *
 * Los parámetros (porcentaje y cuotas máximas) viven en `configuracion`
 * para que el admin los pueda ajustar sin tocar código.
 */
final class CupoService
{
    public function __construct(
        private readonly ConfiguracionService $configuracion,
    ) {}

    /**
     * @throws InvalidArgumentException si $ingresoBase no es positivo o
     *         $numeroCuotas está fuera del rango permitido por la configuración.
     */
    public function calcular(float $ingresoBase, ?int $numeroCuotas = null): CalculoCupoResult
    {
        if ($ingresoBase <= 0) {
            throw new InvalidArgumentException('El ingreso base debe ser mayor que cero.');
        }

        $porcentaje = $this->configuracion->getFloat('cupo_porcentaje_ingreso', 0.25);
        $numeroCuotasMax = $this->configuracion->getInt('cupo_numero_cuotas_max', 12);

        if ($porcentaje <= 0 || $porcentaje > 1) {
            // Sanity check: el porcentaje debe estar entre (0, 1].
            // Si la config está corrupta, fallar limpio y no producir cupos absurdos.
            throw new InvalidArgumentException(
                "La configuración 'cupo_porcentaje_ingreso' es inválida ({$porcentaje})."
            );
        }
        if ($numeroCuotasMax < 1) {
            throw new InvalidArgumentException(
                "La configuración 'cupo_numero_cuotas_max' debe ser >= 1 ({$numeroCuotasMax})."
            );
        }

        $cuotas = $numeroCuotas ?? $numeroCuotasMax;

        if ($cuotas < 1 || $cuotas > $numeroCuotasMax) {
            throw new InvalidArgumentException(
                "El número de cuotas debe estar entre 1 y {$numeroCuotasMax}."
            );
        }

        $cuotaMaxima = round($ingresoBase * $porcentaje, 2);
        $cupoTotal = round($cuotaMaxima * $cuotas, 2);

        return new CalculoCupoResult(
            ingresoBase: $ingresoBase,
            cuotaMaxima: $cuotaMaxima,
            cupoTotal: $cupoTotal,
            porcentajeAplicado: $porcentaje,
            numeroCuotas: $cuotas,
            numeroCuotasMax: $numeroCuotasMax,
        );
    }
}
