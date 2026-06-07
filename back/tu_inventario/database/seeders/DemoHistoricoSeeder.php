<?php

declare(strict_types=1);

namespace Database\Seeders;

use App\Models\Cliente;
use App\Models\Cuota;
use App\Models\Producto;
use App\Models\Venta;
use App\Services\FacturaService;
use App\Services\FinanciamientoService;
use App\Services\MoraService;
use Carbon\Carbon;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

/**
 * Seeder de datos históricos 2025-2026 para demos y pruebas integrales.
 *
 * Cómo correrlo:
 *   php artisan db:seed --class=DemoHistoricoSeeder
 *
 * Garantías:
 *   - Determinista: mismo input → mismo output (mt_srand fijo).
 *   - Idempotente: si detecta clientes "DEMO-*" ya existentes, no inserta nada.
 *   - Usa los services reales (FinanciamientoService, FacturaService) para que
 *     los datos pasen por la misma lógica que produciría un usuario real.
 */
final class DemoHistoricoSeeder extends Seeder
{
    private const SEMILLA = 42;
    private const PREFIJO_DOC = 'DEMO-';

    public function __construct(
        private readonly FinanciamientoService $financiamiento,
        private readonly FacturaService $facturaService,
        private readonly MoraService $mora,
    ) {}

    public function run(): void
    {
        // El guard debe consultar el ÍNDICE CIEGO (documento_hash), no la columna
        // `documento` que está cifrada con IV aleatorio: un LIKE sobre el ciphertext
        // nunca coincide y rompía la idempotencia (el seeder se re-ejecutaba y
        // duplicaba productos al fallar por documento_hash único).
        if (Cliente::where('documento_hash', Cliente::hashDocumento(self::PREFIJO_DOC . '1098123451'))->exists()) {
            $this->command?->warn('Los datos DEMO ya existen — seeder skipped.');
            return;
        }

        mt_srand(self::SEMILLA);

        $productos = $this->crearProductos();
        $clientes = $this->crearClientes();
        $this->crearVentasHistoricas($clientes, $productos);
        $this->recalcularEstadosDemo();

        $this->command?->info('Datos DEMO insertados:');
        $this->command?->line(sprintf(
            '  · %d clientes · %d productos · %d ventas (con cuotas, abonos y facturas)',
            count($clientes),
            count($productos),
            Venta::query()->count(),
        ));
    }

    // ────────────────────────────── productos ──────────────────────────────

    /** @return list<Producto> */
    private function crearProductos(): array
    {
        // [nombre, código, categoría, stock, precio, stock_mínimo]
        $defs = [
            ['Chaqueta para hombre',        'CHQ-H',  'Hombre',     120, 150_000, 15],
            ['Chaqueta para dama',          'CHQ-D',  'Dama',       110, 145_000, 15],
            ['Camiseta de Colombia',        'CAM-COL','Deportivo',  200,  95_000, 25],
            ['Pantalón Jogger para hombre', 'JOG-H',  'Hombre',     150,  85_000, 20],
            ['Pantalón Jogger para dama',   'JOG-D',  'Dama',       150,  80_000, 20],
            ['Jean para hombre',            'JEAN-H', 'Hombre',     130, 120_000, 15],
            ['Jean para dama',              'JEAN-D', 'Dama',       130, 115_000, 15],
            ['Camisa formal para hombre',   'CMS-H',  'Hombre',     100,  75_000, 12],
            ['Blusa para dama',             'BLS-D',  'Dama',       140,  65_000, 18],
            ['Hoodie / buzo con capota',    'HOOD',   'Unisex',     160, 130_000, 20],
            ['Sudadera deportiva',          'SUD',    'Deportivo',  180, 110_000, 20],
            ['Vestido para dama',           'VST-D',  'Dama',        90, 140_000, 10],
            ['Camiseta básica',             'CMB',    'Unisex',     300,  35_000, 40],
            ['Gorra',                       'GOR',    'Accesorios', 250,  40_000, 30],
            ['Conjunto deportivo',          'CONJ',   'Deportivo',  100, 175_000, 12],
        ];

        $productos = [];
        foreach ($defs as [$nombre, $codigo, $categoria, $cantidad, $precio, $stockMin]) {
            $productos[] = Producto::create([
                'nombre' => $nombre,
                'codigo' => $codigo,
                'categoria' => $categoria,
                'cantidad' => $cantidad,
                'precio' => $precio,
                'stock_minimo' => $stockMin,
            ]);
        }
        return $productos;
    }

    // ────────────────────────────── clientes ──────────────────────────────

    /** @return list<Cliente> */
    private function crearClientes(): array
    {
        $defs = [
            ['Carlos Ramírez',     '1098123451', 'Cra 12 #4-32',     '3001112233', 'Sandra Ramírez',  '3102223344', 'Familiar', 2_400_000],
            ['Ana Lucía Torres',   '1098123452', 'Cl 20 #7-15',      '3002223344', 'Pedro Torres',    '3103334455', 'Familiar', 1_800_000],
            ['Luis Felipe Gómez',  '1098123453', 'Tv 5 #9-1',        '3003334455', 'María Gómez',     '3104445566', 'Familiar', 3_200_000],
            ['Sofía Vélez',        '1098123454', 'Cl 10 #2-44',      '3004445566', 'Jorge Vélez',     '3105556677', 'Laboral',  2_000_000],
            ['Andrés Hurtado',     '1098123455', 'Cra 8 #5-12',      '3005556677', 'Lucía Hurtado',   '3106667788', 'Familiar', 1_500_000],
            ['Paola Cifuentes',    '1098123456', 'Cl 15 #3-8',       '3006667788', 'Amanda Cifuentes','3107778899', 'Familiar', 2_800_000],
            ['Diego Marín',        '1098123457', 'Cra 4 #11-22',     '3007778899', 'Camilo Marín',    '3108889900', 'Amigo',    1_200_000],
            ['Mariana Restrepo',   '1098123458', 'Tv 18 #6-3',       '3008889900', 'Olga Restrepo',   '3109990011', 'Familiar', 3_600_000],
            ['Ricardo Mejía',      '1098123459', 'Cl 22 #1-9',       '3009990011', 'Beatriz Mejía',   '3001234567', 'Familiar', 4_000_000],
            ['Catalina Ortega',    '1098123460', 'Cra 16 #5-7',      '3001234500', 'Hernán Ortega',   '3002345678', 'Familiar', 2_200_000],
            ['Esteban Lozada',     '1098123461', 'Cl 30 #8-11',      '3002345600', 'Juliana Lozada',  '3003456789', 'Familiar', 1_900_000],
            ['Valentina Reyes',    '1098123462', 'Cra 9 #14-3',      '3003456700', 'Mateo Reyes',     '3004567890', 'Familiar', 2_500_000],
            ['Felipe Cárdenas',    '1098123463', 'Tv 7 #2-19',       '3004567800', 'Adriana Cárdenas','3005678901', 'Laboral',  3_100_000],
            ['Natalia Sierra',     '1098123464', 'Cl 5 #4-6',        '3005678900', 'Eduardo Sierra',  '3006789012', 'Familiar', 1_700_000],
            ['Sebastián Quintero', '1098123465', 'Cra 11 #6-2',      '3006789000', 'Patricia Quintero','3007890123','Familiar', 2_300_000],
        ];

        $tasaEa = $this->financiamiento->tasaEaConfigurada();
        $i = $this->financiamiento->eaAMensual($tasaEa);
        $n = 12;

        $clientes = [];
        foreach ($defs as $idx => $d) {
            $ingreso = (float) $d[7];
            // Algunos clientes tienen obligaciones existentes (para demostrar el efecto en el cupo).
            $obligaciones = ($idx % 3 === 0) ? round($ingreso * 0.12, 2) : 0.0;

            // Cupo por capacidad de pago + valor presente (mismo modelo que CupoService).
            $cuotaMax = max(0, $ingreso * 0.30 - $obligaciones);
            $cupo = $i > 0
                ? round($cuotaMax * (1 - (1 + $i) ** (-$n)) / $i, 2)
                : round($cuotaMax * $n, 2);

            $clientes[] = Cliente::create([
                'nombre' => $d[0],
                'documento' => self::PREFIJO_DOC . $d[1],
                'direccion' => $d[2],
                'telefono' => $d[3],
                'referencia_nombre' => $d[4],
                'referencia_telefono' => $d[5],
                'referencia_relacion' => $d[6],
                'ingreso_base' => $ingreso,
                'obligaciones_mensuales' => $obligaciones,
                'cupo_credito' => $cupo,
                // Habeas Data: consentimiento registrado (datos demo).
                'autorizacion_datos' => true,
                'autorizacion_datos_at' => now(),
                'referencia_autoriza' => true,
            ]);
        }
        return $clientes;
    }

    // ────────────────────────────── ventas ──────────────────────────────

    /**
     * @param  list<Cliente>  $clientes
     * @param  list<Producto> $productos
     */
    private function crearVentasHistoricas(array $clientes, array $productos): void
    {
        // ~72 ventas cubriendo TODO 2025 y 2026 hasta junio.
        // Una tienda de ropa rota rápido: 4-7 ventas a crédito por mes.
        // Clusters de temporada: mitad de año (junio), regreso a clases (sep),
        // y fin de año/navidad (nov-dic).
        $fechasObjetivo = [
            // ── 2025 ──
            '2025-01-09', '2025-01-18', '2025-01-27',
            '2025-02-06', '2025-02-15', '2025-02-24',
            '2025-03-05', '2025-03-14', '2025-03-22', '2025-03-29',
            '2025-04-04', '2025-04-12', '2025-04-21', '2025-04-28',
            '2025-05-03', '2025-05-10', '2025-05-17', '2025-05-24', '2025-05-31',
            '2025-06-06', '2025-06-13', '2025-06-20', '2025-06-27',   // cluster mitad de año
            '2025-07-05', '2025-07-15', '2025-07-25',
            '2025-08-04', '2025-08-14', '2025-08-23',
            '2025-09-02', '2025-09-09', '2025-09-16', '2025-09-24',   // regreso a clases
            '2025-10-03', '2025-10-13', '2025-10-22', '2025-10-30',
            '2025-11-07', '2025-11-15', '2025-11-21', '2025-11-28',   // cluster fin de año
            '2025-12-03', '2025-12-09', '2025-12-15', '2025-12-20', '2025-12-26',
            // ── 2026 ──
            '2026-01-08', '2026-01-17', '2026-01-26',
            '2026-02-05', '2026-02-14', '2026-02-23',
            '2026-03-04', '2026-03-13', '2026-03-21', '2026-03-28',
            '2026-04-03', '2026-04-11', '2026-04-20', '2026-04-27',
            '2026-05-02', '2026-05-09', '2026-05-16', '2026-05-23', '2026-05-30',
            '2026-06-02',
        ];

        $numClientes = count($clientes);
        $numProductos = count($productos);

        foreach ($fechasObjetivo as $i => $fecha) {
            $clienteIdx = $i % $numClientes;
            $cliente = $clientes[$clienteIdx];
            $fechaCarbon = Carbon::parse($fecha);

            // ── Coherencia con la regla de negocio ──────────────────────────
            // A un cliente que YA está en mora a esta fecha (cuota vencida sin
            // pagar) NO se le puede registrar una nueva venta. Reutilizamos la
            // MISMA verificación que aplica VentaController::store en producción,
            // evaluada en la fecha de la venta. Así los datos históricos nunca
            // muestran "compras de más" hechas estando en mora.
            if ($this->mora->clienteEnMora($cliente->id, $fechaCarbon)) {
                continue;
            }

            $producto = $productos[mt_rand(0, $numProductos - 1)];
            // Ropa: se compra en cantidades pequeñas (1-3 prendas por venta a crédito).
            $cantidad = mt_rand(1, 3);
            // Plazos cortos: la ropa es de bajo monto, se paga en 1, 3 o 6 cuotas.
            $numeroCuotas = [1, 3, 3, 6, 6][mt_rand(0, 4)];

            // Perfil de pago por cliente, para tener un mix realista y demostrable:
            //   - Últimos 4 clientes: buenos pagadores → SIEMPRE al día (se les puede vender).
            //   - Primeros 3 clientes: morosos → su primera venta entra en mora y, a
            //     partir de ahí, dejan de recibir ventas (por la regla anterior).
            //   - El resto: comportamiento mixto.
            if ($clienteIdx >= $numClientes - 4) {
                $patronPago = ($i % 2 === 0) ? 'al_dia' : 'adelantado';
            } elseif ($clienteIdx < 3) {
                $patronPago = ($i % 2 === 0) ? 'sin_pago' : 'parcial';
            } else {
                $patronPago = ['al_dia', 'parcial', 'sin_pago', 'adelantado'][$i % 4];
            }

            $this->crearUnaVenta(
                cliente: $cliente,
                producto: $producto,
                cantidad: $cantidad,
                fechaVenta: $fecha,
                numeroCuotas: $numeroCuotas,
                patronPago: $patronPago,
            );
        }
    }

    /**
     * Recalcula el estado persistido de TODAS las cuotas según la fecha actual.
     * Sin esto, las cuotas vencidas que nunca recibieron abono ("sin_pago") nacen
     * con estado "pendiente" en vez de "atrasada" (desfase de datos).
     */
    private function recalcularEstadosDemo(): void
    {
        foreach (Venta::with('cuotas')->get() as $venta) {
            $this->financiamiento->recalcularEstados($venta);
        }
    }

    private function crearUnaVenta(
        Cliente $cliente,
        Producto $producto,
        int $cantidad,
        string $fechaVenta,
        int $numeroCuotas,
        string $patronPago,
    ): void {
        $capital = (float) $producto->precio * $cantidad;
        $tasaEa = $this->financiamiento->tasaEaConfigurada();
        $tasaMensual = $this->financiamiento->eaAMensual($tasaEa);
        $fechaCarbon = Carbon::parse($fechaVenta);
        $hoy = Carbon::parse('2026-06-02');

        // Plan francés: el interés total sale de la suma de las cuotas.
        $plan = $this->financiamiento->calcularPlan(
            capital: $capital,
            tasaMensual: $tasaMensual,
            numeroCuotas: $numeroCuotas,
            fechaInicio: $fechaCarbon,
        );
        $interesTotal = round(array_sum(array_map(fn ($c) => $c->montoInteres, $plan)), 2);

        DB::transaction(function () use (
            $cliente, $producto, $cantidad, $fechaVenta, $numeroCuotas,
            $patronPago, $capital, $tasaEa, $tasaMensual, $interesTotal, $plan, $fechaCarbon, $hoy,
        ): void {
            $venta = Venta::create([
                'cliente_id' => $cliente->id,
                'descripcion' => "{$cantidad}× {$producto->nombre}",
                'valor_total' => $capital,
                'fecha' => $fechaVenta,
                'numero_cuotas' => $numeroCuotas,
                'tasa_interes_ea' => $tasaEa,
                'tasa_interes_mensual' => $tasaMensual,
                'monto_interes_total' => $interesTotal,
            ]);

            $venta->items()->create([
                'producto_id' => $producto->id,
                'nombre' => $producto->nombre,
                'cantidad' => $cantidad,
                'precio_unitario' => $producto->precio,
                'subtotal' => $capital,
            ]);
            Producto::where('id', $producto->id)->decrement('cantidad', $cantidad);

            foreach ($plan as $p) {
                Cuota::create([
                    'venta_id' => $venta->id,
                    'numero' => $p->numero,
                    'fecha_vencimiento' => $p->fechaVencimiento,
                    'monto_capital' => $p->montoCapital,
                    'monto_interes' => $p->montoInteres,
                    'monto_total' => $p->montoTotal,
                ]);
            }

            $venta->refresh();
            $this->aplicarPatronDePago($venta, $patronPago, $fechaCarbon, $hoy);

            $this->facturaService->emitirParaVenta($venta);
        });
    }

    /**
     * Genera los abonos según el patrón histórico de cada cliente.
     * Los abonos pasan por FinanciamientoService::aplicarAbono → FIFO real.
     */
    private function aplicarPatronDePago(Venta $venta, string $patron, Carbon $fechaVenta, Carbon $hoy): void
    {
        $cuotas = $venta->cuotas->sortBy('numero')->values();

        switch ($patron) {
            case 'al_dia':
                // Paga cada cuota el día de vencimiento, mientras esté en el pasado.
                foreach ($cuotas as $cuota) {
                    $venc = Carbon::parse($cuota->fecha_vencimiento);
                    if ($venc->greaterThan($hoy)) break;
                    $this->registrarAbono($venta, (float) $cuota->monto_total, $venc->format('Y-m-d'));
                    $venta->refresh();
                }
                break;

            case 'parcial':
                // Paga 60% de cada cuota pasada, queda en mora parcial.
                foreach ($cuotas as $cuota) {
                    $venc = Carbon::parse($cuota->fecha_vencimiento);
                    if ($venc->greaterThan($hoy)) break;
                    $monto = round((float) $cuota->monto_total * 0.6, 2);
                    if ($monto <= 0) continue;
                    $this->registrarAbono($venta, $monto, $venc->format('Y-m-d'));
                    $venta->refresh();
                }
                break;

            case 'sin_pago':
                // No registra ningún abono — todas las cuotas vencidas quedan atrasadas.
                break;

            case 'adelantado':
                // Paga todo en un único abono al mes siguiente de la venta.
                $totalAPagar = (float) $venta->monto_a_pagar;
                $this->registrarAbono(
                    $venta,
                    $totalAPagar,
                    $fechaVenta->copy()->addMonth()->format('Y-m-d'),
                );
                break;
        }
    }

    private function registrarAbono(Venta $venta, float $monto, string $fecha): void
    {
        $abono = $venta->abonos()->create([
            'fecha' => $fecha,
            'monto' => $monto,
        ]);
        $this->financiamiento->aplicarAbono($venta, $abono);
    }
}
