<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use App\Services\ConfiguracionService;
use App\Services\FinanciamientoService;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use InvalidArgumentException;

final class CuotasController extends Controller
{
    public function __construct(
        private readonly FinanciamientoService $financiamiento,
        private readonly ConfiguracionService $configuracion,
    ) {}

    /**
     * POST /api/cuotas/preview
     *
     * Calcula un plan de cuotas SIN persistir nada. El front lo usa para mostrar
     * en vivo cómo quedará el plan mientras el usuario digita el modal de venta.
     */
    public function preview(Request $request): JsonResponse
    {
        $numeroCuotasMax = $this->configuracion->getInt('cupo_numero_cuotas_max', 12);

        $data = $request->validate([
            'capital' => 'required|numeric|min:0.01',
            'numero_cuotas' => "nullable|integer|min:1|max:{$numeroCuotasMax}",
            'fecha' => 'nullable|date',
        ]);

        $capital = (float) $data['capital'];
        $numeroCuotas = (int) ($data['numero_cuotas'] ?? $numeroCuotasMax);
        $fechaInicio = isset($data['fecha']) ? Carbon::parse($data['fecha']) : Carbon::now();
        $tasaEa = $this->financiamiento->tasaEaConfigurada();
        $tasaMensual = $this->financiamiento->eaAMensual($tasaEa);

        try {
            $plan = $this->financiamiento->calcularPlan(
                capital: $capital,
                tasaMensual: $tasaMensual,
                numeroCuotas: $numeroCuotas,
                fechaInicio: $fechaInicio,
            );
        } catch (InvalidArgumentException $e) {
            return response()->json([
                'message' => $e->getMessage(),
                'errors' => ['capital' => [$e->getMessage()]],
            ], 422);
        }

        $interesTotal = round(array_sum(array_map(fn ($c) => $c->montoInteres, $plan)), 2);
        $totalAPagar = round(array_sum(array_map(fn ($c) => $c->montoTotal, $plan)), 2);

        return response()->json([
            'capital' => round($capital, 2),
            'tasa_interes_ea' => $tasaEa,
            'tasa_interes_mensual' => $tasaMensual,
            'numero_cuotas' => $numeroCuotas,
            'numero_cuotas_max' => $numeroCuotasMax,
            'monto_interes_total' => $interesTotal,
            'monto_a_pagar' => $totalAPagar,
            'cuota_mensual_aprox' => $numeroCuotas > 0 ? round($totalAPagar / $numeroCuotas, 2) : 0.0,
            'cuotas' => array_map(fn ($c) => $c->toArray(), $plan),
        ]);
    }
}
