<?php

declare(strict_types=1);

namespace App\Services;

use App\Models\Cuota;
use App\Models\Venta;

/**
 * Punto único de verdad para mantener consistentes los datos financieros
 * denormalizados de la cartera (auditoría 1.5).
 *
 * `cuotas.monto_pagado` es un denormalizado de Σ abono_aplicaciones.monto_aplicado.
 * TODO camino de escritura que modifique aplicaciones debe pasar por
 * `recalcularVenta()` para no dejar saldos inconsistentes.
 */
final class CarteraService
{
    private const EPSILON = 0.01;

    public function __construct(
        private readonly FinanciamientoService $financiamiento,
    ) {}

    /**
     * Recalcula monto_pagado y estado de TODAS las cuotas de una venta a partir
     * de la fuente de verdad (las aplicaciones de abono). Idempotente.
     */
    public function recalcularVenta(Venta $venta): void
    {
        $venta->loadMissing('cuotas.aplicaciones');

        foreach ($venta->cuotas as $cuota) {
            $sumaAplicada = (float) $cuota->aplicaciones->sum('monto_aplicado');
            if (abs((float) $cuota->monto_pagado - $sumaAplicada) > self::EPSILON) {
                $cuota->monto_pagado = round($sumaAplicada, 2);
                $cuota->save();
            }
        }

        // Reusa la lógica de estados del servicio de financiamiento.
        $this->financiamiento->recalcularEstados($venta->fresh('cuotas'));
    }

    /**
     * Verifica la integridad de la cartera. Devuelve la lista de inconsistencias
     * encontradas (vacía si todo está bien). Si $corregir = true, las repara.
     *
     * @return list<array{venta_id:int, tipo:string, detalle:string}>
     */
    public function reconciliar(bool $corregir = false): array
    {
        $problemas = [];

        Venta::with(['cuotas.aplicaciones'])->chunk(200, function ($ventas) use (&$problemas, $corregir) {
            foreach ($ventas as $venta) {
                if ($venta->cuotas->isEmpty()) {
                    continue; // venta legacy sin plan de cuotas
                }

                // 1) Por cada cuota: monto_pagado == Σ aplicaciones
                foreach ($venta->cuotas as $cuota) {
                    $suma = round((float) $cuota->aplicaciones->sum('monto_aplicado'), 2);
                    if (abs((float) $cuota->monto_pagado - $suma) > self::EPSILON) {
                        $problemas[] = [
                            'venta_id' => $venta->id,
                            'tipo' => 'monto_pagado_desfasado',
                            'detalle' => "Cuota #{$cuota->numero}: monto_pagado={$cuota->monto_pagado} vs Σ aplicaciones={$suma}",
                        ];
                    }
                }

                // 2) Σ monto_total de cuotas == capital + interés de la venta
                $sumaCuotas = round((float) $venta->cuotas->sum('monto_total'), 2);
                $esperado = round((float) $venta->valor_total + (float) $venta->monto_interes_total, 2);
                if (abs($sumaCuotas - $esperado) > self::EPSILON) {
                    $problemas[] = [
                        'venta_id' => $venta->id,
                        'tipo' => 'total_cuotas_desfasado',
                        'detalle' => "Σ cuotas={$sumaCuotas} vs (capital+interés)={$esperado}",
                    ];
                }

                if ($corregir) {
                    $this->recalcularVenta($venta);
                }
            }
        });

        return $problemas;
    }
}
