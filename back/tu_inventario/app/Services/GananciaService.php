<?php

declare(strict_types=1);

namespace App\Services;

use App\Models\Cuota;
use App\Models\Venta;
use Carbon\Carbon;
use Illuminate\Support\Facades\DB;

/**
 * Cálculo de ganancia financiera (interés cobrado, esperado y previsto).
 *
 * Modelo de cálculo (prorrateo lineal sobre cuotas):
 *   Cada cuota distribuye su pago proporcionalmente entre capital e interés según
 *   la fracción que cada concepto representa del monto_total.
 *
 *      fracción_interés_cuota = cuota.monto_interes / cuota.monto_total
 *      interés_cobrado_aplicación = aplicación.monto_aplicado × fracción_interés_cuota
 *
 * Decisión: este modelo es la convención más común para crédito al consumo con
 * interés simple. Para amortización francesa habría que cambiar la fracción por
 * cuota (los primeros pagos serían más interés que capital), pero como nuestro
 * modelo es interés simple distribuido en cuotas iguales, el prorrateo lineal
 * coincide exactamente con la realidad.
 *
 * Las cuotas con monto_total = 0 (ventas legacy sin cuotas, o casos
 * degenerados) se ignoran defensivamente para evitar división por cero.
 */
final class GananciaService
{
    /**
     * Resumen global de ganancia: lo previsto (todo el interés del plan),
     * lo cobrado hasta hoy (prorrateado de los abonos aplicados) y lo
     * pendiente (diferencia).
     *
     * @return array{cobrado: float, pendiente: float, total_previsto: float}
     */
    public function resumen(): array
    {
        $totalPrevisto = (float) Cuota::query()->sum('monto_interes');
        $cobrado = $this->calcularCobrado();

        return [
            'total_previsto' => round($totalPrevisto, 2),
            'cobrado' => round($cobrado, 2),
            'pendiente' => round(max(0, $totalPrevisto - $cobrado), 2),
        ];
    }

    /**
     * Serie temporal de ganancia cobrada por mes.
     * Llena con 0 los meses sin movimiento para que la gráfica del front
     * tenga eje X completo sin huecos.
     *
     * @return list<array{mes: string, cobrado: float}>
     */
    public function porMes(int $meses = 12): array
    {
        $desde = Carbon::now()->startOfMonth()->subMonths($meses - 1);

        $aplicaciones = DB::table('abono_aplicaciones')
            ->join('cuotas', 'abono_aplicaciones.cuota_id', '=', 'cuotas.id')
            ->join('abonos', 'abono_aplicaciones.abono_id', '=', 'abonos.id')
            ->where('abonos.fecha', '>=', $desde->format('Y-m-d'))
            ->select([
                'abonos.fecha as fecha_abono',
                'abono_aplicaciones.monto_aplicado',
                'cuotas.monto_interes',
                'cuotas.monto_total',
            ])
            ->get();

        $porMes = [];
        foreach ($aplicaciones as $row) {
            $mes = substr((string) $row->fecha_abono, 0, 7);
            $total = (float) $row->monto_total;
            if ($total <= 0) {
                continue;
            }
            $fraccion = (float) $row->monto_interes / $total;
            $cobradoFila = (float) $row->monto_aplicado * $fraccion;

            if (!isset($porMes[$mes])) {
                $porMes[$mes] = 0.0;
            }
            $porMes[$mes] += $cobradoFila;
        }

        $resultado = [];
        for ($i = 0; $i < $meses; $i++) {
            $mes = $desde->copy()->addMonths($i)->format('Y-m');
            $resultado[] = [
                'mes' => $mes,
                'cobrado' => round($porMes[$mes] ?? 0.0, 2),
            ];
        }

        return $resultado;
    }

    /**
     * Top N clientes con mayor saldo pendiente, incluyendo cuánta ganancia
     * el negocio ya cobró y cuánta espera cobrar de cada uno.
     *
     * @return list<array{
     *   cliente_id: int,
     *   cliente_nombre: string,
     *   cliente_documento: string|null,
     *   saldo: float,
     *   ganancia_cobrada: float,
     *   ganancia_esperada: float,
     *   ventas_pendientes: int
     * }>
     */
    public function topDeudores(int $limit = 5): array
    {
        // Cargar solo ventas con saldo pendiente (al menos una cuota sin pagar
        // completamente). El eager-load de `cuotas` y `cliente` evita N+1.
        $ventas = Venta::query()
            ->with(['cliente:id,nombre,documento', 'cuotas'])
            ->whereHas('cuotas', fn ($q) => $q->whereColumn('monto_pagado', '<', 'monto_total'))
            ->get();

        $porCliente = [];

        foreach ($ventas as $venta) {
            $clienteId = (int) $venta->cliente_id;
            if (!isset($porCliente[$clienteId])) {
                $porCliente[$clienteId] = [
                    'cliente_id' => $clienteId,
                    'cliente_nombre' => $venta->cliente?->nombre ?? 'Cliente eliminado',
                    'cliente_documento' => $venta->cliente?->documento,
                    'saldo' => 0.0,
                    'ganancia_cobrada' => 0.0,
                    'ganancia_esperada' => 0.0,
                    'ventas_pendientes' => 0,
                ];
            }

            $tieneSaldoEnEstaVenta = false;
            foreach ($venta->cuotas as $cuota) {
                $total = (float) $cuota->monto_total;
                if ($total <= 0) {
                    continue;
                }
                $pagado = (float) $cuota->monto_pagado;
                $interes = (float) $cuota->monto_interes;
                $fraccionInteres = $interes / $total;

                $saldoCuota = max(0, $total - $pagado);
                $porCliente[$clienteId]['saldo'] += $saldoCuota;
                $porCliente[$clienteId]['ganancia_cobrada'] += $pagado * $fraccionInteres;
                $porCliente[$clienteId]['ganancia_esperada'] += $saldoCuota * $fraccionInteres;

                if ($saldoCuota > 0.001) {
                    $tieneSaldoEnEstaVenta = true;
                }
            }

            if ($tieneSaldoEnEstaVenta) {
                $porCliente[$clienteId]['ventas_pendientes']++;
            }
        }

        $items = array_values($porCliente);
        usort($items, fn ($a, $b) => $b['saldo'] <=> $a['saldo']);
        $items = array_slice($items, 0, $limit);

        return array_map(fn ($item) => [
            'cliente_id' => $item['cliente_id'],
            'cliente_nombre' => $item['cliente_nombre'],
            'cliente_documento' => $item['cliente_documento'],
            'saldo' => round($item['saldo'], 2),
            'ganancia_cobrada' => round($item['ganancia_cobrada'], 2),
            'ganancia_esperada' => round($item['ganancia_esperada'], 2),
            'ventas_pendientes' => $item['ventas_pendientes'],
        ], $items);
    }

    /**
     * Suma total cobrada a la fecha, prorrateando cada aplicación según la
     * fracción de interés de su cuota.
     */
    private function calcularCobrado(): float
    {
        $rows = DB::table('abono_aplicaciones')
            ->join('cuotas', 'abono_aplicaciones.cuota_id', '=', 'cuotas.id')
            ->select([
                'abono_aplicaciones.monto_aplicado',
                'cuotas.monto_interes',
                'cuotas.monto_total',
            ])
            ->get();

        $total = 0.0;
        foreach ($rows as $row) {
            $cuotaTotal = (float) $row->monto_total;
            if ($cuotaTotal <= 0) {
                continue;
            }
            $fraccion = (float) $row->monto_interes / $cuotaTotal;
            $total += (float) $row->monto_aplicado * $fraccion;
        }
        return $total;
    }
}
