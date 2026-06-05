<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use App\Services\GananciaService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

final class GananciaController extends Controller
{
    public function __construct(
        private readonly GananciaService $ganancia,
    ) {}

    /**
     * GET /api/reportes/ganancia?meses=12
     *
     * Devuelve los datos que consume la sección "Ganancia" del módulo de Reportes:
     * resumen global + serie mensual.
     */
    public function reporte(Request $request): JsonResponse
    {
        $data = $request->validate([
            'meses' => 'nullable|integer|min:1|max:36',
        ]);
        $meses = (int) ($data['meses'] ?? 12);

        return response()->json([
            'resumen' => $this->ganancia->resumen(),
            'por_mes' => $this->ganancia->porMes($meses),
        ]);
    }

    /**
     * GET /api/clientes/top-deudores?limit=5
     *
     * Top N clientes con mayor saldo pendiente, incluyendo la ganancia
     * que el negocio ya cobró y la que aún espera de cada uno.
     */
    public function topDeudores(Request $request): JsonResponse
    {
        $data = $request->validate([
            'limit' => 'nullable|integer|min:1|max:50',
        ]);
        $limit = (int) ($data['limit'] ?? 5);

        return response()->json($this->ganancia->topDeudores($limit));
    }
}
