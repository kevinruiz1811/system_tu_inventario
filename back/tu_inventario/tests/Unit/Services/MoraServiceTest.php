<?php

declare(strict_types=1);

namespace Tests\Unit\Services;

use App\Models\Cliente;
use App\Models\Cuota;
use App\Models\Venta;
use App\Services\ConfiguracionService;
use App\Services\MoraService;
use Carbon\Carbon;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

final class MoraServiceTest extends TestCase
{
    use RefreshDatabase;

    private MoraService $mora;

    protected function setUp(): void
    {
        parent::setUp();
        $this->mora = new MoraService(new ConfiguracionService());
    }

    public function test_cliente_sin_cuotas_vencidas_no_esta_en_mora(): void
    {
        [$cliente] = $this->crearVentaConCuota(
            fechaVencimiento: Carbon::now()->addMonth()->format('Y-m-d'),
            montoTotal: 100_000,
            montoPagado: 0,
        );
        $this->assertFalse($this->mora->clienteEnMora($cliente->id));
    }

    public function test_cliente_con_cuota_vencida_y_saldo_esta_en_mora(): void
    {
        [$cliente] = $this->crearVentaConCuota(
            fechaVencimiento: Carbon::now()->subMonths(2)->format('Y-m-d'),
            montoTotal: 100_000,
            montoPagado: 30_000,
        );
        $this->assertTrue($this->mora->clienteEnMora($cliente->id));
    }

    public function test_cliente_con_cuota_vencida_pero_pagada_no_esta_en_mora(): void
    {
        [$cliente] = $this->crearVentaConCuota(
            fechaVencimiento: Carbon::now()->subMonths(2)->format('Y-m-d'),
            montoTotal: 100_000,
            montoPagado: 100_000,
        );
        $this->assertFalse($this->mora->clienteEnMora($cliente->id));
    }

    public function test_interes_de_mora_se_calcula_sobre_el_saldo_y_los_dias(): void
    {
        // Cuota vencida hace exactamente 30 días, saldo 100k, tasa mora 2.5%/mes.
        // Esperado: 100_000 × 0.025 × (30/30) = 2_500.
        [, , $cuota] = $this->crearVentaConCuota(
            fechaVencimiento: Carbon::now()->subDays(30)->format('Y-m-d'),
            montoTotal: 100_000,
            montoPagado: 0,
        );
        $interes = $this->mora->interesCuota($cuota, 0.025);
        $this->assertEqualsWithDelta(2_500, $interes, 1.0);
    }

    public function test_cuota_no_vencida_no_genera_mora(): void
    {
        [, , $cuota] = $this->crearVentaConCuota(
            fechaVencimiento: Carbon::now()->addDays(10)->format('Y-m-d'),
            montoTotal: 100_000,
            montoPagado: 0,
        );
        $this->assertSame(0.0, $this->mora->interesCuota($cuota, 0.025));
        $this->assertSame(0, $this->mora->diasMoraCuota($cuota));
    }

    /**
     * @return array{0: Cliente, 1: Venta, 2: Cuota}
     */
    private function crearVentaConCuota(
        string $fechaVencimiento,
        float $montoTotal,
        float $montoPagado,
    ): array {
        $cliente = Cliente::create([
            'nombre' => 'Test',
            'documento' => 'D' . random_int(10000, 99999),
            'cupo_credito' => 1_000_000,
        ]);
        $venta = Venta::create([
            'cliente_id' => $cliente->id,
            'descripcion' => 'venta de prueba',
            'valor_total' => $montoTotal,
            'fecha' => Carbon::now()->subMonths(3)->format('Y-m-d'),
            'numero_cuotas' => 1,
            'tasa_interes_mensual' => 0.015,
            'monto_interes_total' => 0,
        ]);
        $cuota = Cuota::create([
            'venta_id' => $venta->id,
            'numero' => 1,
            'fecha_vencimiento' => $fechaVencimiento,
            'monto_capital' => $montoTotal,
            'monto_interes' => 0,
            'monto_total' => $montoTotal,
            'monto_pagado' => $montoPagado,
        ]);
        return [$cliente, $venta->fresh(), $cuota];
    }
}
