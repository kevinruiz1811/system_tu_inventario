<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use App\Models\Venta;
use App\Services\FacturaService;
use Illuminate\Http\JsonResponse;

final class FacturaController extends Controller
{
    public function __construct(
        private readonly FacturaService $facturaService,
    ) {}

    /**
     * POST /api/ventas/{ventaId}/factura/emitir
     *
     * Idempotente: si la venta ya tiene factura, devuelve la existente.
     * Útil para ventas legacy creadas antes de la auto-emisión.
     */
    public function emitir(int $ventaId): JsonResponse
    {
        $venta = Venta::findOrFail($ventaId);
        $factura = $this->facturaService->emitirParaVenta($venta);

        return response()->json([
            'factura' => $factura,
            'venta' => $venta->fresh(),
        ]);
    }
}
