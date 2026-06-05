<?php

declare(strict_types=1);

namespace App\DTOs;

/**
 * Una cuota dentro del plan generado por FinanciamientoService::calcularPlan.
 * Aún NO está persistida; es la blueprint que VentaController usa para
 * crear las filas en la tabla `cuotas`.
 */
final readonly class PlanCuota
{
    public function __construct(
        public int $numero,
        public string $fechaVencimiento, // 'YYYY-MM-DD'
        public float $montoCapital,
        public float $montoInteres,
        public float $montoTotal,
    ) {}

    /**
     * @return array{
     *   numero: int,
     *   fecha_vencimiento: string,
     *   monto_capital: float,
     *   monto_interes: float,
     *   monto_total: float
     * }
     */
    public function toArray(): array
    {
        return [
            'numero' => $this->numero,
            'fecha_vencimiento' => $this->fechaVencimiento,
            'monto_capital' => $this->montoCapital,
            'monto_interes' => $this->montoInteres,
            'monto_total' => $this->montoTotal,
        ];
    }
}
