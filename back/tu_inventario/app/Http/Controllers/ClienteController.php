<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use App\Models\Cliente;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

final class ClienteController extends Controller
{
    /**
     * Relaciones permitidas para 'referencia_relacion'. Centralizadas para
     * mantenerlas consistentes entre store y update (y futuras pantallas).
     *
     * @var list<string>
     */
    private const RELACIONES_PERMITIDAS = ['Familiar', 'Amigo', 'Laboral', 'Otro'];

    public function index(): JsonResponse
    {
        return response()->json(Cliente::query()->orderByDesc('id')->get());
    }

    public function store(Request $request): JsonResponse
    {
        $relacionesIn = implode(',', self::RELACIONES_PERMITIDAS);

        $data = $request->validate([
            'nombre' => 'required|string|max:255',
            'documento' => 'required|string|max:50|unique:clientes,documento',
            'telefono' => 'nullable|string|max:50',
            'direccion' => 'nullable|string|max:255',
            'cupo_credito' => 'required|numeric|min:0',
            'ingreso_base' => 'required|numeric|min:0.01',
            'obligaciones_mensuales' => 'nullable|numeric|min:0',
            // Persona de referencia: requerida al crear según el requerimiento.
            'referencia_nombre' => 'required|string|max:255',
            'referencia_telefono' => 'nullable|string|max:50',
            'referencia_relacion' => "required|string|in:{$relacionesIn}",
        ]);

        $cliente = Cliente::create($data);

        return response()->json($cliente, 201);
    }

    public function show(int $id): JsonResponse
    {
        return response()->json(Cliente::findOrFail($id));
    }

    public function update(Request $request, int $id): JsonResponse
    {
        $cliente = Cliente::findOrFail($id);
        $relacionesIn = implode(',', self::RELACIONES_PERMITIDAS);

        // En update todos los campos nuevos quedan nullable: permite editar
        // clientes legacy creados antes del requerimiento de referencia.
        // La UI los presenta como recomendados pero no bloqueantes.
        $data = $request->validate([
            'nombre' => 'required|string|max:255',
            'documento' => "required|string|max:50|unique:clientes,documento,{$cliente->id}",
            'telefono' => 'nullable|string|max:50',
            'direccion' => 'nullable|string|max:255',
            'cupo_credito' => 'required|numeric|min:0',
            'ingreso_base' => 'nullable|numeric|min:0.01',
            'obligaciones_mensuales' => 'nullable|numeric|min:0',
            'referencia_nombre' => 'nullable|string|max:255',
            'referencia_telefono' => 'nullable|string|max:50',
            'referencia_relacion' => "nullable|string|in:{$relacionesIn}",
        ]);

        $cliente->update($data);

        return response()->json($cliente);
    }

    public function destroy(int $id): JsonResponse
    {
        Cliente::destroy($id);
        return response()->json(['ok' => true]);
    }
}
