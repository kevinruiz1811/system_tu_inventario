<?php

declare(strict_types=1);

namespace App\Services;

use App\DTOs\CalculoCupoResult;
use InvalidArgumentException;

/**
 * Calcula el cupo preaprobado de un cliente por CAPACIDAD DE PAGO.
 *
 * Modelo financieramente correcto:
 *   1) Cuota máxima mensual que el cliente puede asumir:
 *          cuota_max = ingreso_base × porcentaje − obligaciones_mensuales
 *      (el porcentaje recomendado/legal en Colombia es 30-40% del ingreso).
 *
 *   2) El cupo es el VALOR PRESENTE de esa cuota a la tasa de financiación,
 *      es decir, cuánto capital se puede prestar hoy de modo que la cuota
 *      mensual resultante no supere cuota_max:
 *          cupo = cuota_max × (1 − (1 + i)^−n) / i
 *      donde i = tasa efectiva mensual y n = número de cuotas.
 *
 * (La deuda que el cliente ya tiene CON la tienda se resta aparte, donde se
 *  conoce el cliente — este servicio calcula el cupo bruto por capacidad.)
 */
final class CupoService
{
    public function __construct(
        private readonly ConfiguracionService $configuracion,
        private readonly FinanciamientoService $financiamiento,
    ) {}

    /**
     * @throws InvalidArgumentException si los argumentos o la configuración son inválidos.
     */
    public function calcular(
        float $ingresoBase,
        float $obligacionesMensuales = 0.0,
        ?int $numeroCuotas = null,
    ): CalculoCupoResult {
        if ($ingresoBase <= 0) {
            throw new InvalidArgumentException('El ingreso base debe ser mayor que cero.');
        }
        if ($obligacionesMensuales < 0) {
            throw new InvalidArgumentException('Las obligaciones mensuales no pueden ser negativas.');
        }

        $porcentaje = $this->configuracion->getFloat('cupo_porcentaje_ingreso', 0.30);
        $numeroCuotasMax = $this->configuracion->getInt('cupo_numero_cuotas_max', 12);

        if ($porcentaje <= 0 || $porcentaje > 1) {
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

        // 1) Capacidad de pago mensual.
        $cuotaMaxima = round($ingresoBase * $porcentaje - $obligacionesMensuales, 2);
        if ($cuotaMaxima <= 0) {
            // El cliente no tiene capacidad de pago: cupo = 0.
            return new CalculoCupoResult(
                ingresoBase: $ingresoBase,
                obligacionesMensuales: $obligacionesMensuales,
                cuotaMaxima: 0.0,
                cupoTotal: 0.0,
                porcentajeAplicado: $porcentaje,
                tasaEa: $this->financiamiento->tasaEaConfigurada(),
                numeroCuotas: $cuotas,
                numeroCuotasMax: $numeroCuotasMax,
            );
        }

        // 2) Valor presente de la cuota máxima a la tasa de financiación.
        $tasaEa = $this->financiamiento->tasaEaConfigurada();
        $i = $this->financiamiento->eaAMensual($tasaEa);

        $cupoTotal = $i > 0
            ? round($cuotaMaxima * (1.0 - (1.0 + $i) ** (-$cuotas)) / $i, 2)
            : round($cuotaMaxima * $cuotas, 2); // tasa 0 → suma simple

        return new CalculoCupoResult(
            ingresoBase: $ingresoBase,
            obligacionesMensuales: $obligacionesMensuales,
            cuotaMaxima: $cuotaMaxima,
            cupoTotal: $cupoTotal,
            porcentajeAplicado: $porcentaje,
            tasaEa: $tasaEa,
            numeroCuotas: $cuotas,
            numeroCuotasMax: $numeroCuotasMax,
        );
    }
}
