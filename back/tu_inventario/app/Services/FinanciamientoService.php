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
 *   1. calcularPlan: plan de cuotas por AMORTIZACIÓN FRANCESA (cuota fija, interés
 *      sobre el saldo decreciente). Es el método estándar y legalmente transparente
 *      en Colombia.
 *   2. aplicarAbono: distribuye un abono entre las cuotas pendientes (FIFO).
 *   3. recalcularEstados: actualiza el estado de cada cuota según fecha actual.
 *
 * Las tasas se manejan en EFECTIVA ANUAL (E.A.) — la unidad legal en Colombia — y
 * se convierten a efectiva mensual para el cálculo:  i_mes = (1 + EA)^(1/12) − 1.
 *
 * Amortización francesa:
 *   cuota = P · i·(1+i)^n / ((1+i)^n − 1)
 *   por mes:  interés = saldo · i ;  abono_capital = cuota − interés ;  saldo −= abono_capital
 *
 * La última cuota ajusta para saldar exactamente el capital (sin drift de redondeo).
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

    // ───────────────────────── Tasas (E.A. ⇄ mensual) ─────────────────────────

    /** Tasa de financiación configurada, en efectiva anual. */
    public function tasaEaConfigurada(): float
    {
        return $this->configuracion->getFloat('tasa_interes_ea', 0.24);
    }

    /** Techo legal de usura vigente, en efectiva anual. */
    public function tasaUsuraEa(): float
    {
        return $this->configuracion->getFloat('tasa_usura_ea', 0.2879);
    }

    /** Convierte una tasa efectiva anual a efectiva mensual. */
    public function eaAMensual(float $ea): float
    {
        if ($ea <= 0) {
            return 0.0;
        }
        return ($ea + 1.0) ** (1.0 / 12.0) - 1.0;
    }

    /** Tasa de financiación configurada, ya convertida a efectiva mensual. */
    public function tasaMensualConfigurada(): float
    {
        return $this->eaAMensual($this->tasaEaConfigurada());
    }

    /**
     * ¿La tasa E.A. dada respeta el techo de usura? (con tolerancia mínima).
     */
    public function respetaUsura(float $ea): bool
    {
        return $ea <= $this->tasaUsuraEa() + 1e-9;
    }

    /** Fecha (Y-m-d) hasta la cual el techo de usura está vigente. */
    public function usuraVigenciaFecha(): ?string
    {
        return $this->configuracion->get('tasa_usura_vigencia');
    }

    /**
     * ¿El techo de usura sigue vigente hoy? (auditoría 3.2).
     * Si la vigencia está vencida, NO se debe permitir nuevas ventas hasta
     * que el administrador actualice el dato con la certificación del mes.
     */
    public function usuraVigente(?Carbon $hoy = null): bool
    {
        $vig = $this->usuraVigenciaFecha();
        if (empty($vig)) {
            return false; // sin fecha de vigencia → tratamos como vencida (fail-safe)
        }
        $hoy ??= Carbon::now();
        return Carbon::parse($vig)->endOfDay()->greaterThanOrEqualTo($hoy);
    }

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

        // Caso tasa 0: cuotas iguales de puro capital (la última absorbe el residual).
        if ($tasaMensual <= 0.0) {
            return $this->planSinInteres($capital, $numeroCuotas, $fechaInicio);
        }

        // Cuota fija (sistema francés):  P · i·(1+i)^n / ((1+i)^n − 1)
        $factor = (1.0 + $tasaMensual) ** $numeroCuotas;
        $cuotaFija = round($capital * ($tasaMensual * $factor) / ($factor - 1.0), 2);

        $plan = [];
        $saldo = $capital;

        for ($i = 1; $i <= $numeroCuotas; $i++) {
            $esUltima = $i === $numeroCuotas;

            // Interés del mes = saldo pendiente × tasa mensual efectiva.
            $interes = round($saldo * $tasaMensual, 2);

            if ($esUltima) {
                // La última cuota salda exactamente el capital restante.
                $cap = round($saldo, 2);
                $total = round($cap + $interes, 2);
            } else {
                $cap = round($cuotaFija - $interes, 2);
                $total = round($cap + $interes, 2); // == cuotaFija salvo redondeo
            }

            $saldo = round($saldo - $cap, 2);

            $vencimiento = $fechaInicio->copy()->addMonthsNoOverflow($i);

            $plan[] = new PlanCuota(
                numero: $i,
                fechaVencimiento: $vencimiento->format('Y-m-d'),
                montoCapital: $cap,
                montoInteres: $interes,
                montoTotal: $total,
            );
        }

        return $plan;
    }

    /**
     * Plan sin interés: capital repartido en cuotas iguales, última absorbe residual.
     *
     * @return list<PlanCuota>
     */
    private function planSinInteres(float $capital, int $numeroCuotas, Carbon $fechaInicio): array
    {
        $capitalPorCuota = round($capital / $numeroCuotas, 2);
        $plan = [];
        $acumulado = 0.0;

        for ($i = 1; $i <= $numeroCuotas; $i++) {
            $cap = ($i === $numeroCuotas)
                ? round($capital - $acumulado, 2)
                : $capitalPorCuota;
            $acumulado = round($acumulado + $cap, 2);

            $vencimiento = $fechaInicio->copy()->addMonthsNoOverflow($i);
            $plan[] = new PlanCuota(
                numero: $i,
                fechaVencimiento: $vencimiento->format('Y-m-d'),
                montoCapital: $cap,
                montoInteres: 0.0,
                montoTotal: $cap,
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
        // "Vencida" se evalúa por FECHA, no por hora (igual que MoraService::clienteEnMora
        // y los accesores de mora en vivo). Una cuota NO está atrasada el mismo día de su
        // vencimiento, solo a partir del día siguiente. Antes se usaba isPast() (con hora),
        // lo que marcaba "atrasada" una cuota que vence hoy aunque el cliente siga al día
        // y la mora sea $0 — una incoherencia entre el estado y el bloqueo de ventas.
        $vencida = $vencimiento->startOfDay()->lt(Carbon::today());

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

}
