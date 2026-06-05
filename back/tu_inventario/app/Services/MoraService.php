<?php

declare(strict_types=1);

namespace App\Services;

use App\Models\Cuota;
use App\Models\Venta;
use Carbon\Carbon;
use Illuminate\Support\Facades\DB;

/**
 * Lógica de mora: detección de clientes en mora e interés moratorio.
 *
 * Una cuota está EN MORA cuando:
 *   - su fecha de vencimiento ya pasó (fecha_vencimiento < hoy), y
 *   - aún tiene saldo (monto_pagado < monto_total).
 *
 * Interés de mora (cálculo "a hoy", no persistido):
 *   interes_mora = saldo_cuota × tasa_mora_mensual × (días_en_mora / 30)
 *
 * Se calcula en vivo (no se almacena) para que siempre refleje la fecha actual
 * sin necesidad de un job nocturno. La tasa de mora vive en `configuracion`.
 */
final class MoraService
{
    /** Tolerancia para considerar una cuota "pagada" pese a errores de redondeo. */
    private const EPSILON = 0.01;

    public function __construct(
        private readonly ConfiguracionService $configuracion,
    ) {}

    public function tasaMora(): float
    {
        return $this->configuracion->getFloat('tasa_mora_mensual', 0.025);
    }

    /**
     * ¿El cliente tiene al menos una cuota vencida con saldo pendiente?
     * Consulta en vivo (no depende del estado almacenado, que podría estar desfasado).
     */
    public function clienteEnMora(int $clienteId, ?Carbon $hoy = null): bool
    {
        $hoy ??= Carbon::now();

        // NB: se usa where() simple (no whereDate) y whereColumn (no whereRaw con binding)
        // a propósito. Mezclar whereDate + whereRaw('... ?', [...]) desordena los bindings
        // posicionales en el grammar de SQLite y produce comparaciones inválidas.
        // Las fechas ISO 'YYYY-MM-DD' comparan correctamente como string, y monto_pagado
        // siempre queda exactamente igual a monto_total al saldar (redondeo a 2 decimales),
        // por lo que whereColumn '<' excluye correctamente las cuotas pagadas.
        return DB::table('cuotas')
            ->join('ventas', 'cuotas.venta_id', '=', 'ventas.id')
            ->where('ventas.cliente_id', $clienteId)
            ->where('cuotas.fecha_vencimiento', '<', $hoy->format('Y-m-d'))
            ->whereColumn('cuotas.monto_pagado', '<', 'cuotas.monto_total')
            ->exists();
    }

    /**
     * Interés de mora de UNA cuota, calculado a hoy. 0 si la cuota no está vencida o ya está paga.
     */
    public function interesCuota(Cuota $cuota, ?float $tasa = null, ?Carbon $hoy = null): float
    {
        $tasa ??= $this->tasaMora();
        $hoy ??= Carbon::now();

        $saldo = (float) $cuota->monto_total - (float) $cuota->monto_pagado;
        if ($saldo <= self::EPSILON) {
            return 0.0;
        }

        $vencimiento = Carbon::parse($cuota->fecha_vencimiento);
        if ($vencimiento->greaterThanOrEqualTo($hoy)) {
            return 0.0;
        }

        // Días enteros de atraso (coherente con diasMoraCuota, que también trunca).
        $dias = (int) $vencimiento->diffInDays($hoy);
        return round($saldo * $tasa * ($dias / 30), 2);
    }

    /**
     * Días en mora de una cuota (0 si no está vencida o ya pagada).
     */
    public function diasMoraCuota(Cuota $cuota, ?Carbon $hoy = null): int
    {
        $hoy ??= Carbon::now();
        $saldo = (float) $cuota->monto_total - (float) $cuota->monto_pagado;
        if ($saldo <= self::EPSILON) {
            return 0;
        }
        $vencimiento = Carbon::parse($cuota->fecha_vencimiento);
        if ($vencimiento->greaterThanOrEqualTo($hoy)) {
            return 0;
        }
        return (int) $vencimiento->diffInDays($hoy);
    }

    /**
     * Interés de mora total acumulado de una venta (suma de sus cuotas vencidas).
     */
    public function interesVenta(Venta $venta): float
    {
        $tasa = $this->tasaMora();
        $hoy = Carbon::now();
        $total = 0.0;
        foreach ($venta->cuotas as $cuota) {
            $total += $this->interesCuota($cuota, $tasa, $hoy);
        }
        return round($total, 2);
    }

    /**
     * Máximo de días en mora entre las cuotas de una venta.
     */
    public function diasMoraVenta(Venta $venta): int
    {
        $hoy = Carbon::now();
        $max = 0;
        foreach ($venta->cuotas as $cuota) {
            $max = max($max, $this->diasMoraCuota($cuota, $hoy));
        }
        return $max;
    }
}
