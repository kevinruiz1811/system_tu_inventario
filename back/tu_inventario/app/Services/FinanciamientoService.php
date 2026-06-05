<?php

declare(strict_types=1);

namespace App\Services;

use App\DTOs\AplicacionAbonoResult;
use App\DTOs\PlanCuota;
use App\Models\Abono;
use App\Models\AbonoAplicacion;
use App\Models\Cuota;
use App\Models\Venta;
use Carbon\Carbon;
use InvalidArgumentException;
use RuntimeException;

/**
 * Toda la matemática de financiamiento del sistema:
 *
 *   1. calcularPlan: genera el blueprint de cuotas para un capital + tasa + meses.
 *   2. aplicarAbono: distribuye un abono entre las cuotas pendientes (FIFO).
 *   3. recalcularEstados: actualiza el estado de cada cuota según fecha actual.
 *
 * Reglas de negocio:
 *   - Interés simple: interes_total = capital × tasa × meses
 *   - Cuotas iguales: capital y interés se reparten por igual entre cuotas.
 *   - La última cuota absorbe el centavo residual para que sum(cuotas) == total exacto.
 *   - FIFO: un abono salda primero la cuota más antigua sin pagar.
 *   - Una cuota parcial cuyo vencimiento ya pasó se considera ATRASADA.
 *
 * Tolerancia de comparación: self::EPSILON evita falsos negativos por error de
 * punto flotante al sumar/restar decimales redondeados.
 */
final class FinanciamientoService
{
    /** Tolerancia para comparaciones de punto flotante en pesos. */
    private const EPSILON = 0.005; // medio centavo

    public function __construct(
        private readonly ConfiguracionService $configuracion,
    ) {}

    /**
     * Construye el plan de pagos para una venta a crédito.
     *
     * @return list<PlanCuota>
     *
     * @throws InvalidArgumentException si los argumentos no pasan validación básica
     */
    public function calcularPlan(
        float $capital,
        float $tasaMensual,
        int $numeroCuotas,
        Carbon $fechaInicio,
    ): array {
        if ($capital <= 0) {
            throw new InvalidArgumentException("El capital debe ser positivo (recibido: {$capital}).");
        }
        if ($tasaMensual < 0) {
            throw new InvalidArgumentException("La tasa no puede ser negativa (recibida: {$tasaMensual}).");
        }
        if ($numeroCuotas < 1) {
            throw new InvalidArgumentException("El número de cuotas debe ser >= 1 (recibido: {$numeroCuotas}).");
        }

        $interesTotal = round($capital * $tasaMensual * $numeroCuotas, 2);

        $capitalPorCuota = round($capital / $numeroCuotas, 2);
        $interesPorCuota = $numeroCuotas > 0 ? round($interesTotal / $numeroCuotas, 2) : 0.0;

        $plan = [];
        $capitalAcumulado = 0.0;
        $interesAcumulado = 0.0;

        for ($i = 1; $i <= $numeroCuotas; $i++) {
            $esUltima = $i === $numeroCuotas;

            if ($esUltima) {
                // La última cuota absorbe el residual para que la suma exacta
                // coincida con (capital + interes_total) sin drift de redondeo.
                $cap = round($capital - $capitalAcumulado, 2);
                $int = round($interesTotal - $interesAcumulado, 2);
            } else {
                $cap = $capitalPorCuota;
                $int = $interesPorCuota;
                $capitalAcumulado = round($capitalAcumulado + $cap, 2);
                $interesAcumulado = round($interesAcumulado + $int, 2);
            }

            $total = round($cap + $int, 2);

            $vencimiento = $fechaInicio->copy()->addMonthsNoOverflow($i);

            $plan[] = new PlanCuota(
                numero: $i,
                fechaVencimiento: $vencimiento->format('Y-m-d'),
                montoCapital: $cap,
                montoInteres: $int,
                montoTotal: $total,
            );
        }

        return $plan;
    }

    /**
     * Aplica un abono ya persistido a las cuotas pendientes de su venta, en orden FIFO.
     *
     * Asume que el caller maneja la transacción (típicamente VentaController
     * o AbonoController dentro de DB::transaction).
     *
     * @return list<AplicacionAbonoResult>
     *
     * @throws RuntimeException si el monto del abono excede el saldo total pendiente
     */
    public function aplicarAbono(Venta $venta, Abono $abono): array
    {
        $saldoAbono = (float) $abono->monto;

        // Cargar cuotas frescas ordenadas por número. Filtramos las pendientes
        // en PHP (no en query) para evitar problemas con comparación decimal en SQLite.
        $cuotas = $venta->cuotas()
            ->orderBy('numero', 'asc')
            ->get()
            ->filter(function (Cuota $c): bool {
                return (float) $c->monto_pagado < (float) $c->monto_total - self::EPSILON;
            });

        $resultados = [];

        foreach ($cuotas as $cuota) {
            if ($saldoAbono <= self::EPSILON) {
                break;
            }

            $faltante = round((float) $cuota->monto_total - (float) $cuota->monto_pagado, 2);
            $aplicar = round(min($saldoAbono, $faltante), 2);

            AbonoAplicacion::create([
                'abono_id' => $abono->id,
                'cuota_id' => $cuota->id,
                'monto_aplicado' => $aplicar,
            ]);

            $cuota->monto_pagado = round((float) $cuota->monto_pagado + $aplicar, 2);
            $this->actualizarEstadoCuota($cuota);
            $cuota->save();

            $resultados[] = new AplicacionAbonoResult(
                cuotaId: $cuota->id,
                cuotaNumero: $cuota->numero,
                montoAplicado: $aplicar,
                estadoCuotaResultante: $cuota->estado,
            );

            $saldoAbono = round($saldoAbono - $aplicar, 2);
        }

        if ($saldoAbono > self::EPSILON) {
            // Guardarail defensivo: el controller debió validar antes que el abono
            // no excede el saldo. Si llegamos aquí, hay un bug aguas arriba.
            throw new RuntimeException(
                "Quedó saldo de abono sin aplicar ({$saldoAbono}). El monto excede el saldo de la venta."
            );
        }

        return $resultados;
    }

    /**
     * Recalcula el estado de cada cuota basado en la fecha actual.
     * Útil cuando se quiere "marcar atrasadas" sin esperar un evento de pago
     * (ej: job programado nocturno).
     */
    public function recalcularEstados(Venta $venta): void
    {
        foreach ($venta->cuotas as $cuota) {
            $this->actualizarEstadoCuota($cuota);
            $cuota->save();
        }
    }

    /**
     * Aplica las reglas de estado a una cuota en memoria.
     * NO la persiste — el caller decide cuándo guardar.
     */
    private function actualizarEstadoCuota(Cuota $cuota): void
    {
        $pagado = (float) $cuota->monto_pagado;
        $total = (float) $cuota->monto_total;
        $vencimiento = Carbon::parse($cuota->fecha_vencimiento);
        $vencida = $vencimiento->isPast();

        if ($pagado >= $total - self::EPSILON) {
            $cuota->estado = Cuota::ESTADO_PAGADA;
            if ($cuota->pagada_at === null) {
                $cuota->pagada_at = now();
            }
            return;
        }

        // Aún no se ha terminado de pagar: limpiar pagada_at si quedó marcada.
        $cuota->pagada_at = null;

        if ($pagado > self::EPSILON) {
            // Parcialmente pagada
            $cuota->estado = $vencida ? Cuota::ESTADO_ATRASADA : Cuota::ESTADO_PARCIAL;
            return;
        }

        // Sin pagos
        $cuota->estado = $vencida ? Cuota::ESTADO_ATRASADA : Cuota::ESTADO_PENDIENTE;
    }

    /**
     * Lee la tasa actual desde configuración. Útil para hacer snapshot al crear venta.
     */
    public function tasaConfigurada(): float
    {
        return $this->configuracion->getFloat('tasa_interes_mensual', 0.015);
    }
}
