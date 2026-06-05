<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use App\Services\InventarioEstadisticoService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

final class InventarioController extends Controller
{
    public function __construct(
        private readonly InventarioEstadisticoService $inventario,
    ) {}

    /**
     * GET /api/reportes/inventario?dias_sin_venta=60&limit_top=10&limit_lentos=10
     *
     * Devuelve métricas estadísticas del inventario para el módulo Inventario.
     */
    public function estadisticas(Request $request): JsonResponse
    {
        $data = $request->validate([
            'dias_sin_venta' => 'nullable|integer|min:1|max:365',
            'limit_top' => 'nullable|integer|min:1|max:50',
            'limit_lentos' => 'nullable|integer|min:1|max:50',
        ]);

        return response()->json(
            $this->inventario->estadisticas(
                diasSinVenta: (int) ($data['dias_sin_venta'] ?? 60),
                limitTop: (int) ($data['limit_top'] ?? 10),
                limitLentos: (int) ($data['limit_lentos'] ?? 10),
            ),
        );
    }
}
