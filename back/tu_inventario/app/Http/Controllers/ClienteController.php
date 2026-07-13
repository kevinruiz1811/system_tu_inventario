<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use App\Models\Cliente;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

final class ClienteController extends Controller
{
    /**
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
            'documento' => 'required|string|max:50',
            'telefono' => 'nullable|string|max:50',
            'direccion' => 'nullable|string|max:255',
            'cupo_credito' => 'required|numeric|min:0',
            'latitud' => 'nullable|numeric',
            'longitud' => 'nullable|numeric',
            'ingreso_base' => 'required|numeric|min:0.01',
            'obligaciones_mensuales' => 'nullable|numeric|min:0',
            'referencia_nombre' => 'required|string|max:255',
            'referencia_telefono' => 'nullable|string|max:50',
            'referencia_relacion' => "required|string|in:{$relacionesIn}",
            // Habeas Data (auditoría 3.1): consentimientos obligatorios al crear.
            'autorizacion_datos' => 'required|accepted',
            'referencia_autoriza' => 'required|accepted',
        ]);

        // Unicidad de documento mediante índice ciego (el documento va cifrado).
        $this->verificarDocumentoUnico($data['documento']);

        $cliente = new Cliente($data);
        $cliente->autorizacion_datos = true;
        $cliente->autorizacion_datos_at = now();
        $cliente->referencia_autoriza = true;
        $cliente->save();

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

        $data = $request->validate([
            'nombre' => 'required|string|max:255',
            'documento' => 'required|string|max:50',
            'telefono' => 'nullable|string|max:50',
            'direccion' => 'nullable|string|max:255',
            'cupo_credito' => 'required|numeric|min:0',
            'latitud' => 'nullable|numeric',
            'longitud' => 'nullable|numeric',
            'ingreso_base' => 'nullable|numeric|min:0.01',
            'obligaciones_mensuales' => 'nullable|numeric|min:0',
            'referencia_nombre' => 'nullable|string|max:255',
            'referencia_telefono' => 'nullable|string|max:50',
            'referencia_relacion' => "nullable|string|in:{$relacionesIn}",
        ]);

        $this->verificarDocumentoUnico($data['documento'], $cliente->id);

        $cliente->update($data);

        return response()->json($cliente->fresh());
    }

    public function destroy(int $id): JsonResponse
    {
        // Derecho de SUPRESIÓN (Habeas Data). El borrado arrastra ventas y abonos por cascade.
        Cliente::destroy($id);
        return response()->json(['ok' => true]);
    }

    /**
     * GET /api/clientes/{id}/datos-personales
     *
     * Derecho de ACCESO (Ley 1581): entrega al titular todos sus datos personales
     * almacenados, en claro, para ejercer acceso/rectificación/supresión.
     */
    public function datosPersonales(int $id): JsonResponse
    {
        $c = Cliente::findOrFail($id);

        return response()->json([
            'titular' => [
                'nombre' => $c->nombre,
                'documento' => $c->documento,
                'telefono' => $c->telefono,
                'direccion' => $c->direccion,
            ],
            'datos_financieros' => [
                'ingreso_base' => $c->ingreso_base,
                'obligaciones_mensuales' => $c->obligaciones_mensuales,
                'cupo_credito' => $c->cupo_credito,
            ],
            'tercero_referencia' => [
                'nombre' => $c->referencia_nombre,
                'telefono' => $c->referencia_telefono,
                'relacion' => $c->referencia_relacion,
                'autoriza_tratamiento' => (bool) $c->referencia_autoriza,
            ],
            'consentimiento' => [
                'autorizacion_datos' => (bool) $c->autorizacion_datos,
                'fecha_autorizacion' => optional($c->autorizacion_datos_at)->toIso8601String(),
            ],
            'aviso' => 'Datos tratados conforme a la Ley 1581 de 2012. Puede solicitar acceso, '
                . 'rectificación o supresión de sus datos en cualquier momento.',
        ]);
    }

    /**
     * Verifica unicidad del documento usando el índice ciego (documento_hash).
     *
     * @throws ValidationException
     */
    private function verificarDocumentoUnico(string $documento, ?int $exceptoId = null): void
    {
        $hash = Cliente::hashDocumento($documento);
        $existe = Cliente::query()
            ->where('documento_hash', $hash)
            ->when($exceptoId !== null, fn ($q) => $q->where('id', '!=', $exceptoId))
            ->exists();

        if ($existe) {
            throw ValidationException::withMessages([
                'documento' => ['Ya existe un cliente con este documento.'],
            ]);
        }
    }
}
