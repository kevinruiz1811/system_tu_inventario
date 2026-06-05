<?php

declare(strict_types=1);

namespace App\DTOs;

/**
 * Resultado de aplicar parte de un abono a una cuota específica.
 * Devuelto por FinanciamientoService::aplicarAbono — un abono puede
 * resultar en múltiples instancias de este DTO si salda varias cuotas.
 */
final readonly class AplicacionAbonoResult
{
    public function __construct(
        public int $cuotaId,
        public int $cuotaNumero,
        public float $montoAplicado,
        public string $estadoCuotaResultante,
    ) {}

    /**
     * @return array{
     *   cuota_id: int,
     *   cuota_numero: int,
     *   monto_aplicado: float,
     *   estado_cuota_resultante: string
     * }
     */
    public function toArray(): array
    {
        return [
            'cuota_id' => $this->cuotaId,
            'cuota_numero' => $this->cuotaNumero,
            'monto_aplicado' => $this->montoAplicado,
            'estado_cuota_resultante' => $this->estadoCuotaResultante,
        ];
    }
}
