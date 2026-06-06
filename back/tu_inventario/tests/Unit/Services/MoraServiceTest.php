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

    public function test_interes_de_mora_efectivo_sobre_saldo_y_dias(): void
    {
        // Cuota vencida hace 30 días, saldo 100k, mora 28,79% E.A. (tope usura).
        // Interés efectivo: 100_000 × [(1 + 0,2879)^(30/365) − 1] ≈ $2.101.
        [, , $cuota] = $this->crearVentaConCuota(
            fechaVencimiento: Carbon::now()->subDays(30)->format('Y-m-d'),
            montoTotal: 100_000,
            montoPagado: 0,
        );
        $esperado = 100_000 * ((1 + 0.2879) ** (30 / 365) - 1);
        $interes = $this->mora->interesCuota($cuota, 0.2879);
        $this->assertEqualsWithDelta($esperado, $interes, 5.0);
    }

    public function test_la_mora_se_capa_al_techo_de_usura(): void
    {
        // Si configuran mora por encima de la usura, debe capar a la usura.
        \App\Models\Configuracion::query()->updateOrCreate(['clave' => 'tasa_mora_ea'], ['valor' => '0.90']);
        \App\Models\Configuracion::query()->updateOrCreate(['clave' => 'tasa_usura_ea'], ['valor' => '0.2879']);
        $mora = new MoraService(new ConfiguracionService());
        $this->assertEqualsWithDelta(0.2879, $mora->tasaMoraEa(), 1e-9);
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
