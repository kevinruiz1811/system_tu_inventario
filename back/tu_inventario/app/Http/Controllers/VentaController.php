<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use App\Models\Cliente;
use App\Models\Cuota;
use App\Models\Producto;
use App\Models\Venta;
use App\Services\ConfiguracionService;
use App\Services\FacturaService;
use App\Services\FinanciamientoService;
use App\Services\MoraService;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

final class VentaController extends Controller
{
    public function __construct(
        private readonly FinanciamientoService $financiamiento,
        private readonly ConfiguracionService $configuracion,
        private readonly FacturaService $facturaService,
        private readonly MoraService $mora,
    ) {}

    public function index(): JsonResponse
    {
        return response()->json(Venta::query()->orderByDesc('id')->get());
    }

    /**
     * Crea una venta con su plan de cuotas. Atomicidad garantizada por DB::transaction:
     *   1. Validar stock disponible
     *   2. Crear venta (sin interés aún)
     *   3. Crear items + decrementar stock
     *   4. Calcular plan via FinanciamientoService
     *   5. Crear cuotas + actualizar venta.monto_interes_total
     *   6. Si hay abono_inicial: crearlo y aplicarlo FIFO
     */
    public function store(Request $request): JsonResponse
    {
        $numeroCuotasMax = $this->configuracion->getInt('cupo_numero_cuotas_max', 12);

        $data = $request->validate([
            'cliente_id' => 'required|integer|exists:clientes,id',
            'descripcion' => 'nullable|string',
            'valor_total' => 'nullable|numeric|min:0',
            'fecha' => 'required|date',
            'abono_inicial' => 'nullable|numeric|min:0',
            'numero_cuotas' => "nullable|integer|min:1|max:{$numeroCuotasMax}",
            'items' => 'nullable|array',
            'items.*.producto_id' => 'nullable|integer|exists:productos,id',
            'items.*.nombre' => 'required_with:items|string|max:255',
            'items.*.cantidad' => 'required_with:items|integer|min:1',
            'items.*.precio_unitario' => 'required_with:items|numeric|min:0',
        ]);

        // Regla de negocio: un cliente con cuotas vencidas no puede recibir
        // nuevas ventas a crédito hasta ponerse al día.
        if ($this->mora->clienteEnMora((int) $data['cliente_id'])) {
            return $this->error422(
                'El cliente tiene cuotas en mora. Debe ponerse al día antes de registrar una nueva venta.',
                ['cliente_id'],
            );
        }

        $items = $data['items'] ?? [];
        $tieneItems = !empty($items);
        $numeroCuotas = (int) ($data['numero_cuotas'] ?? $numeroCuotasMax);

        $capital = $tieneItems
            ? array_reduce(
                $items,
                fn ($s, $it) => $s + (int) $it['cantidad'] * (float) $it['precio_unitario'],
                0.0,
            )
            : (float) ($data['valor_total'] ?? 0);

        if ($capital <= 0) {
            return $this->error422('El valor total debe ser mayor que cero.', ['valor_total']);
        }

        // Snapshot de la tasa (E.A.) para esta venta. Si cambia la config después,
        // esta venta conserva la tasa con la que se firmó.
        $tasaEa = $this->financiamiento->tasaEaConfigurada();

        // Guardarail legal (auditoría 3.2): el techo de usura debe estar VIGENTE.
        // Si nadie lo actualizó este mes, se bloquean las ventas para no arriesgar
        // cobrar por encima del nuevo tope (delito de usura, art. 305 C.P.).
        if (!$this->financiamiento->usuraVigente()) {
            return $this->error422(
                'El techo de usura está vencido (vigencia: ' . ($this->financiamiento->usuraVigenciaFecha() ?? 'no definida')
                . '). Actualiza "tasa_usura_ea" y "tasa_usura_vigencia" en Configuración con la certificación '
                . 'del mes de la Superfinanciera antes de registrar ventas.',
                ['tasa_usura_vigencia'],
            );
        }

        // Guardarail legal: la tasa nunca puede superar el techo de usura vigente.
        if (!$this->financiamiento->respetaUsura($tasaEa)) {
            $usura = $this->financiamiento->tasaUsuraEa();
            return $this->error422(
                'La tasa de financiación configurada (' . round($tasaEa * 100, 2) . '% E.A.) supera el '
                . 'techo legal de usura (' . round($usura * 100, 2) . '% E.A.). Ajusta la tasa en Configuración.',
                ['tasa'],
            );
        }

        $tasaMensual = $this->financiamiento->eaAMensual($tasaEa);
        $fechaInicio = Carbon::parse($data['fecha']);

        // Plan francés (cuota fija). Se calcula una sola vez y se reutiliza dentro
        // de la transacción para evitar recomputar.
        $plan = $this->financiamiento->calcularPlan(
            capital: $capital,
            tasaMensual: $tasaMensual,
            numeroCuotas: $numeroCuotas,
            fechaInicio: $fechaInicio,
        );
        $interesTotal = round(array_sum(array_map(fn ($c) => $c->montoInteres, $plan)), 2);
        $totalAPagar = round(array_sum(array_map(fn ($c) => $c->montoTotal, $plan)), 2);

        // Validamos abono inicial contra el TOTAL A PAGAR (capital + interés).
        $abonoInicial = (float) ($data['abono_inicial'] ?? 0);
        if ($abonoInicial > $totalAPagar) {
            return $this->error422(
                "El abono inicial ({$abonoInicial}) excede el total a pagar ({$totalAPagar}).",
                ['abono_inicial'],
            );
        }

        // Regla de negocio: el cupo de crédito limita la deuda total vigente del
        // cliente (capacidad de pago). La nueva venta no puede dejar la deuda por
        // encima del cupo. Antes solo se advertía en el front; ahora se valida aquí.
        $cliente = Cliente::findOrFail((int) $data['cliente_id']);
        $cupo = (float) ($cliente->cupo_credito ?? 0);
        $deudaActual = Venta::where('cliente_id', $cliente->id)->get()
            ->sum(fn (Venta $v): float => max(0.0, (float) $v->saldo));
        $disponible = round($cupo - $deudaActual, 2);
        $nuevaDeuda = round($totalAPagar - $abonoInicial, 2);
        if ($nuevaDeuda > $disponible + 0.01) {
            return $this->error422(
                sprintf(
                    'La venta supera el cupo de crédito disponible del cliente. '
                    . 'Cupo: $%s · Deuda actual: $%s · Disponible: $%s · Esta venta agrega: $%s. '
                    . 'Reduce el monto, sube el abono inicial o registra abonos pendientes.',
                    number_format($cupo, 0, ',', '.'),
                    number_format($deudaActual, 0, ',', '.'),
                    number_format(max(0.0, $disponible), 0, ',', '.'),
                    number_format($nuevaDeuda, 0, ',', '.'),
                ),
                ['cupo_credito'],
            );
        }

        // Validar stock disponible ANTES de cualquier escritura.
        if ($tieneItems) {
            $faltas = $this->verificarStock($items);
            if (!empty($faltas)) {
                return response()->json([
                    'message' => $faltas[0],
                    'errors' => ['items' => $faltas],
                ], 422);
            }
        }

        $descripcion = $this->derivarDescripcion($data['descripcion'] ?? null, $items);
        $userId = $request->user()?->id;

        $venta = DB::transaction(function () use (
            $data, $items, $tieneItems, $capital, $abonoInicial, $descripcion,
            $userId, $numeroCuotas, $tasaEa, $tasaMensual, $plan, $interesTotal,
        ): Venta {
            $venta = Venta::create([
                'cliente_id' => $data['cliente_id'],
                'user_id' => $userId,
                'descripcion' => $descripcion,
                'valor_total' => $capital,
                'fecha' => $data['fecha'],
                'numero_cuotas' => $numeroCuotas,
                'tasa_interes_ea' => $tasaEa,
                'tasa_interes_mensual' => $tasaMensual,
                'monto_interes_total' => $interesTotal,
            ]);

            if ($tieneItems) {
                $this->crearItemsYDescontarStock($venta, $items);
            }

            foreach ($plan as $planCuota) {
                Cuota::create([
                    'venta_id' => $venta->id,
                    'numero' => $planCuota->numero,
                    'fecha_vencimiento' => $planCuota->fechaVencimiento,
                    'monto_capital' => $planCuota->montoCapital,
                    'monto_interes' => $planCuota->montoInteres,
                    'monto_total' => $planCuota->montoTotal,
                ]);
            }

            // Abono inicial: persistir + aplicar FIFO
            if ($abonoInicial > 0) {
                $venta->refresh(); // hace que las cuotas recién creadas estén disponibles
                $abono = $venta->abonos()->create([
                    'user_id' => $userId,
                    'fecha' => $data['fecha'],
                    'monto' => $abonoInicial,
                ]);
                $this->financiamiento->aplicarAbono($venta, $abono);
            }

            // Emitir factura con consecutivo atómico. Dentro de la misma transacción
            // para que la venta nunca quede creada sin factura asociada.
            $this->facturaService->emitirParaVenta($venta);

            return $venta->fresh();
        });

        return response()->json($venta, 201);
    }

    public function show(int $id): JsonResponse
    {
        return response()->json(Venta::findOrFail($id));
    }

    public function update(Request $request, int $id): JsonResponse
    {
        $venta = Venta::with(['items', 'cuotas', 'abonos'])->findOrFail($id);
        $tieneItems = $venta->items->isNotEmpty();
        $tieneCuotas = $venta->cuotas->isNotEmpty();

        $rules = [
            'cliente_id' => 'required|integer|exists:clientes,id',
            'descripcion' => 'nullable|string',
            'fecha' => 'required|date',
        ];
        if (!$tieneItems && !$tieneCuotas) {
            // Solo se permite cambiar valor_total en ventas legacy sin items ni cuotas.
            $rules['valor_total'] = 'required|numeric|min:0.01';
        }
        $data = $request->validate($rules);

        // No se puede reasignar la venta a un cliente en mora: evadiría el bloqueo
        // que aplica al crear ventas (misma regla de negocio).
        if ((int) $data['cliente_id'] !== (int) $venta->cliente_id
            && $this->mora->clienteEnMora((int) $data['cliente_id'])) {
            return $this->error422(
                'No se puede reasignar la venta a un cliente en mora. Debe ponerse al día primero.',
                ['cliente_id'],
            );
        }

        if ($tieneItems || $tieneCuotas) {
            unset($data['valor_total']);
        } else {
            $pagado = (float) $venta->abonos()->sum('monto');
            if ((float) $data['valor_total'] + 0.001 < $pagado) {
                return $this->error422(
                    "El valor total no puede ser menor que lo ya abonado ({$pagado}).",
                    ['valor_total'],
                );
            }
        }

        $venta->update($data);
        return response()->json($venta->fresh());
    }

    /**
     * Borrar una venta: devuelve el stock de cada item antes de eliminar.
     * CASCADE limpia cuotas, abonos, aplicaciones e items en orden.
     */
    public function destroy(int $id): JsonResponse
    {
        $venta = Venta::with('items')->findOrFail($id);

        DB::transaction(function () use ($venta): void {
            foreach ($venta->items as $item) {
                if ($item->producto_id) {
                    Producto::where('id', $item->producto_id)->increment('cantidad', $item->cantidad);
                }
            }
            $venta->delete();
        });

        return response()->json(['ok' => true]);
    }

    // ────────────────────────────────────────────────────────────────────
    // Helpers privados
    // ────────────────────────────────────────────────────────────────────

    /**
     * @param  array<int, array{producto_id?: int|null, nombre: string, cantidad: int, precio_unitario: float}>  $items
     * @return list<string>  Mensajes de error; vacío si todo bien.
     */
    private function verificarStock(array $items): array
    {
        $necesidades = [];
        foreach ($items as $it) {
            if (!empty($it['producto_id'])) {
                $pid = (int) $it['producto_id'];
                $necesidades[$pid] = ($necesidades[$pid] ?? 0) + (int) $it['cantidad'];
            }
        }

        $faltas = [];
        foreach ($necesidades as $pid => $necesita) {
            $p = Producto::find($pid);
            if (!$p) {
                $faltas[] = "Producto #{$pid} no existe.";
                continue;
            }
            if ((int) $p->cantidad < $necesita) {
                $faltas[] = "Stock insuficiente para «{$p->nombre}»: hay {$p->cantidad}, se requieren {$necesita}.";
            }
        }
        return $faltas;
    }

    /**
     * @param  array<int, array{producto_id?: int|null, nombre: string, cantidad: int, precio_unitario: float}>  $items
     */
    private function crearItemsYDescontarStock(Venta $venta, array $items): void
    {
        foreach ($items as $it) {
            $cantidad = (int) $it['cantidad'];
            $precio = (float) $it['precio_unitario'];
            $venta->items()->create([
                'producto_id' => $it['producto_id'] ?? null,
                'nombre' => $it['nombre'],
                'cantidad' => $cantidad,
                'precio_unitario' => $precio,
                'subtotal' => round($cantidad * $precio, 2),
            ]);
            if (!empty($it['producto_id'])) {
                Producto::where('id', $it['producto_id'])->decrement('cantidad', $cantidad);
            }
        }
    }

    /**
     * @param  array<int, array{nombre: string, cantidad: int}>  $items
     */
    private function derivarDescripcion(?string $explicita, array $items): string
    {
        if (!empty($explicita)) {
            return $explicita;
        }
        if (!empty($items)) {
            return collect($items)
                ->map(function (array $it): string {
                    $cant = (int) $it['cantidad'];
                    $nombre = $it['nombre'] ?? 'ítem';
                    return $cant > 1 ? "{$cant}× {$nombre}" : $nombre;
                })
                ->implode(', ');
        }
        return '(sin descripción)';
    }

    /**
     * @param  list<string>  $campos  Campos a los que se asocia el error en la respuesta.
     */
    private function error422(string $mensaje, array $campos): JsonResponse
    {
        return response()->json([
            'message' => $mensaje,
            'errors' => array_fill_keys($campos, [$mensaje]),
        ], 422);
    }
}
