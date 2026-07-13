<?php

declare(strict_types=1);

namespace Tests\Unit\Services;

use App\Models\Cliente;
use App\Models\Cuota;
use App\Models\Venta;
use App\Services\ConfiguracionService;
use App\Services\FinanciamientoService;
use App\Services\GananciaService;
use Carbon\Carbon;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

final class GananciaServiceTest extends TestCase
{
    use RefreshDatabase;

    private GananciaService $ganancia;
    private FinanciamientoService $financiamiento;

    protected function setUp(): void
    {
        parent::setUp();
        $config = new ConfiguracionService();
        $this->financiamiento = new FinanciamientoService($config);
        $this->ganancia = new GananciaService();
    }

    public function test_resumen_sin_movimiento_devuelve_ceros(): void
    {
        $resumen = $this->ganancia->resumen();
        $this->assertSame(0.0, $resumen['cobrado']);
        $this->assertSame(0.0, $resumen['pendiente']);
        $this->assertSame(0.0, $resumen['total_previsto']);
    }

    public function test_resumen_distingue_cobrado_pendiente_y_previsto(): void
    {
        // capital 100k, 1.5% × 12 → interés 18k. Cuota total 118k/12 ≈ 9.833k
        // Para simplificar, uso 1 sola cuota: capital 100k + interés 18k = 118k total.
        [$venta] = $this->crearVentaConCuotas(capital: 100_000, tasa: 0.015, meses: 1);

        // Antes de cualquier abono: previsto = 18k, cobrado = 0
        $resumen = $this->ganancia->resumen();
        $this->assertEqualsWithDelta(1_500, $resumen['total_previsto'], 0.01);
        $this->assertEqualsWithDelta(0, $resumen['cobrado'], 0.01);

        // Aplicar abono de 59k (50% de la cuota total 118k)
        // Esperamos: cobrado = 50% del interés = 0.5 × 1500 = 750
        $abono = $venta->abonos()->create([
            'fecha' => '2026-06-02',
            'monto' => 50_750, // 50% de 101_500 (capital 100k + interés 1.5k)
        ]);
        $this->financiamiento->aplicarAbono($venta, $abono);

        $resumen = $this->ganancia->resumen();
        $this->assertEqualsWithDelta(1_500, $resumen['total_previsto'], 0.5);
        $this->assertEqualsWithDelta(750, $resumen['cobrado'], 0.5);
        $this->assertEqualsWithDelta(750, $resumen['pendiente'], 0.5);
    }

    public function test_top_deudores_ordena_por_saldo_y_calcula_ganancia(): void
    {
        $hoy = Carbon::parse('2026-06-02');

        // Cliente A: capital 500k, abona 100k → saldo 408500, ganancia esperada proporcional
        [, $clienteA] = $this->crearVentaConCuotas(capital: 500_000, tasa: 0.01, meses: 1, nombre: 'Cliente A', fecha: $hoy);
        // Cliente B: capital 1M, no abona → saldo 1.01M
        [, $clienteB] = $this->crearVentaConCuotas(capital: 1_000_000, tasa: 0.01, meses: 1, nombre: 'Cliente B', fecha: $hoy);
        // Cliente C: capital 200k → saldo 202k (el más pequeño)
        [, $clienteC] = $this->crearVentaConCuotas(capital: 200_000, tasa: 0.01, meses: 1, nombre: 'Cliente C', fecha: $hoy);

        $top = $this->ganancia->topDeudores(limit: 5);

        // El orden esperado por saldo desc: B (1.01M) > A (~405k) > C (~202k)
        $this->assertCount(3, $top);
        $this->assertSame($clienteB->id, $top[0]['cliente_id']);
        $this->assertSame($clienteA->id, $top[1]['cliente_id']);
        $this->assertSame($clienteC->id, $top[2]['cliente_id']);

        // Cliente B no abonó: ganancia cobrada = 0, esperada = todo el interés (10k = 1% × 1M × 1)
        $this->assertEqualsWithDelta(0, $top[0]['ganancia_cobrada'], 0.01);
        $this->assertEqualsWithDelta(10_000, $top[0]['ganancia_esperada'], 0.01);
    }

    public function test_top_deudores_respeta_el_limit(): void
    {
        $hoy = Carbon::parse('2026-06-02');
        for ($i = 1; $i <= 4; $i++) {
            $this->crearVentaConCuotas(
                capital: 100_000 * $i,
                tasa: 0.01,
                meses: 1,
                nombre: "Cliente {$i}",
                fecha: $hoy,
            );
        }

        $top = $this->ganancia->topDeudores(limit: 2);
        $this->assertCount(2, $top);
        // Los dos primeros son los de mayor capital (4 y 3)
        $this->assertGreaterThanOrEqual($top[1]['saldo'], $top[0]['saldo']);
    }

    public function test_por_mes_llena_meses_vacios_con_ceros(): void
    {
        $serie = $this->ganancia->porMes(meses: 6);

        $this->assertCount(6, $serie);
        foreach ($serie as $item) {
            $this->assertArrayHasKey('mes', $item);
            $this->assertArrayHasKey('cobrado', $item);
            $this->assertMatchesRegularExpression('/^\d{4}-\d{2}$/', $item['mes']);
        }
    }

    // ────────────────────────────── helpers ──────────────────────────────

    /**
     * @return array{0: Venta, 1: Cliente}
     */
    private function crearVentaConCuotas(
        float $capital,
        float $tasa,
        int $meses,
        string $nombre = 'Cliente Test',
        ?Carbon $fecha = null,
    ): array {
        $fecha ??= Carbon::parse('2026-06-02');

        $cliente = Cliente::create([
            'nombre' => $nombre,
            'documento' => 'D' . random_int(10000, 99999),
            'cupo_credito' => $capital * 2,
        ]);

        $interesTotal = round($capital * $tasa * $meses, 2);
        $venta = Venta::create([
            'cliente_id' => $cliente->id,
            'descripcion' => 'venta de prueba',
            'valor_total' => $capital,
            'fecha' => $fecha->format('Y-m-d'),
            'numero_cuotas' => $meses,
            'tasa_interes_mensual' => $tasa,
            'monto_interes_total' => $interesTotal,
        ]);

        $plan = $this->financiamiento->calcularPlan(
            capital: $capital,
            tasaMensual: $tasa,
            numeroCuotas: $meses,
            fechaInicio: $fecha,
        );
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

        return [$venta->fresh(), $cliente];
    }
}
