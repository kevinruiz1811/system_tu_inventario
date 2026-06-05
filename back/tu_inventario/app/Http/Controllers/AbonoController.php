<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use App\Models\Abono;
use App\Models\Venta;
use App\Services\FinanciamientoService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

final class AbonoController extends Controller
{
    public function __construct(
        private readonly FinanciamientoService $financiamiento,
    ) {}

    /**
     * POST /api/ventas/{ventaId}/abonos
     *
     * Si la venta tiene plan de cuotas, el abono se aplica FIFO automáticamente.
     * Si es una venta legacy sin cuotas, el abono queda como pago "libre" (modelo viejo).
     */
    public function store(Request $request, int $ventaId): JsonResponse
    {
        $venta = Venta::with(['cuotas', 'abonos'])->findOrFail($ventaId);

        $data = $request->validate([
            'fecha' => 'required|date',
            'monto' => 'required|numeric|min:0.01',
        ]);

        $saldo = (float) $venta->saldo;
        if ((float) $data['monto'] > $saldo + 0.001) {
            return response()->json([
                'message' => "El abono supera el saldo pendiente ({$saldo}).",
                'errors' => ['monto' => ['El abono no puede ser mayor que el saldo.']],
            ], 422);
        }

        [$abono, $aplicaciones] = DB::transaction(function () use ($venta, $data, $request): array {
            $abono = $venta->abonos()->create([
                'user_id' => $request->user()?->id,
                'fecha' => $data['fecha'],
                'monto' => $data['monto'],
            ]);

            $aplicaciones = $venta->cuotas->isNotEmpty()
                ? $this->financiamiento->aplicarAbono($venta, $abono)
                : []; // Venta legacy: sin cuotas que aplicar

            return [$abono, $aplicaciones];
        });

        return response()->json([
            'abono' => $abono->fresh(),
            'venta' => $venta->fresh(),
            'aplicaciones' => array_map(fn ($a) => $a->toArray(), $aplicaciones),
        ], 201);
    }

    public function destroy(int $ventaId, int $abonoId): JsonResponse
    {
        $abono = Abono::where('venta_id', $ventaId)->where('id', $abonoId)->firstOrFail();
        // Al borrar, CASCADE limpia las aplicaciones; el monto_pagado denormalizado de
        // las cuotas afectadas queda inconsistente. Por seguridad recalculamos.
        $venta = $abono->venta;
        DB::transaction(function () use ($abono, $venta): void {
            $abono->delete();
            // Recalcular monto_pagado de las cuotas tocadas por este abono.
            if ($venta->cuotas->isNotEmpty()) {
                foreach ($venta->cuotas as $cuota) {
                    $cuota->monto_pagado = (float) $cuota->aplicaciones()->sum('monto_aplicado');
                    $cuota->save();
                }
                $this->financiamiento->recalcularEstados($venta);
            }
        });

        return response()->json($venta->fresh());
    }
}
