<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use App\Services\ConfiguracionService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

final class ConfiguracionController extends Controller
{
    public function __construct(
        private readonly ConfiguracionService $configuracion,
    ) {}

    public function index(): JsonResponse
    {
        return response()->json($this->configuracion->listar());
    }

    /**
     * Actualiza múltiples claves en una sola llamada.
     * Body esperado: { "items": [ { "clave": "...", "valor": "..." }, ... ] }
     */
    public function update(Request $request): JsonResponse
    {
        $clavesValidas = implode(',', ConfiguracionService::clavesConocidas());

        $data = $request->validate([
            'items' => 'required|array|min:1',
            'items.*.clave' => "required|string|in:{$clavesValidas}",
            'items.*.valor' => 'required|string|max:255',
            'items.*.descripcion' => 'nullable|string|max:500',
        ]);

        foreach ($data['items'] as $item) {
            $this->configuracion->set(
                clave: $item['clave'],
                valor: $item['valor'],
                descripcion: $item['descripcion'] ?? null,
            );
        }

        return response()->json($this->configuracion->listar());
    }
}
