<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use App\Services\CupoService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use InvalidArgumentException;

final class CupoController extends Controller
{
    public function __construct(
        private readonly CupoService $cupoService,
    ) {}

    /**
     * POST /api/cupo/calcular
     * Body: { ingreso_base: number, numero_cuotas?: int }
     *
     * Devuelve un preview del cupo preaprobado sin persistir nada.
     * Útil para que el front muestre el cupo en vivo mientras el admin
     * digita el ingreso base de un nuevo cliente.
     */
    public function calcular(Request $request): JsonResponse
    {
        $data = $request->validate([
            'ingreso_base' => 'required|numeric|min:0.01',
            'obligaciones_mensuales' => 'nullable|numeric|min:0',
            'numero_cuotas' => 'nullable|integer|min:1',
        ]);

        try {
            $result = $this->cupoService->calcular(
                ingresoBase: (float) $data['ingreso_base'],
                obligacionesMensuales: (float) ($data['obligaciones_mensuales'] ?? 0),
                numeroCuotas: isset($data['numero_cuotas']) ? (int) $data['numero_cuotas'] : null,
            );
        } catch (InvalidArgumentException $e) {
            return response()->json([
                'message' => $e->getMessage(),
                'errors' => ['ingreso_base' => [$e->getMessage()]],
            ], 422);
        }

        return response()->json($result->toArray());
    }
}
