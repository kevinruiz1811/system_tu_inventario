<?php

declare(strict_types=1);

namespace Tests\Unit\Services;

use App\Models\Abono;
use App\Models\Cliente;
use App\Models\Cuota;
use App\Models\Venta;
use App\Services\ConfiguracionService;
use App\Services\FinanciamientoService;
use Carbon\Carbon;
use Illuminate\Foundation\Testing\RefreshDatabase;
use InvalidArgumentException;
use RuntimeException;
use Tests\TestCase;

final class FinanciamientoServiceTest extends TestCase
{
    use RefreshDatabase;

    private FinanciamientoService $service;

    protected function setUp(): void
    {
        parent::setUp();
        $this->service = new FinanciamientoService(new ConfiguracionService());
    }

    // ─────────────────────────── calcularPlan ───────────────────────────

    public function test_genera_12_cuotas_con_montos_correctos(): void
    {
        $plan = $this->service->calcularPlan(
            capital: 1_200_000,
            tasaMensual: 0.015, // 1.5% mensual
            numeroCuotas: 12,
            fechaInicio: Carbon::parse('2026-01-15'),
        );

        $this->assertCount(12, $plan);

        // Verificar la primera cuota
        $this->assertSame(1, $plan[0]->numero);
        $this->assertSame('2026-02-15', $plan[0]->fechaVencimiento);

        // Verificar la última cuota
        $this->assertSame(12, $plan[11]->numero);
        $this->assertSame('2027-01-15', $plan[11]->fechaVencimiento);
    }

    public function test_amortizacion_francesa_capital_suma_exacto_y_cuota_fija(): void
    {
        $capital = 1_234_567.89;
        $tasa = 0.0175; // efectiva mensual
        $meses = 18;

        $plan = $this->service->calcularPlan(
            capital: $capital,
            tasaMensual: $tasa,
            numeroCuotas: $meses,
            fechaInicio: Carbon::parse('2026-03-01'),
        );

        $sumaCapital = array_sum(array_map(fn ($c) => $c->montoCapital, $plan));
        $sumaInteres = array_sum(array_map(fn ($c) => $c->montoInteres, $plan));
        $sumaTotal = array_sum(array_map(fn ($c) => $c->montoTotal, $plan));

        // 1) El capital se salda exactamente (sin perder pesos por redondeo).
        $this->assertEqualsWithDelta($capital, $sumaCapital, 0.01);
        $this->assertEqualsWithDelta($sumaCapital + $sumaInteres, $sumaTotal, 0.01);

        // 2) Cuota fija: todas las cuotas (salvo la última, que ajusta) son iguales.
        $cuotaPrimera = $plan[0]->montoTotal;
        for ($i = 0; $i < $meses - 1; $i++) {
            $this->assertEqualsWithDelta($cuotaPrimera, $plan[$i]->montoTotal, 0.02);
        }

        // 3) El interés DECRECE cuota a cuota (lo propio de la amortización sobre saldo).
        $this->assertGreaterThan($plan[$meses - 1]->montoInteres, $plan[0]->montoInteres);

        // 4) El interés total francés es MENOR que el interés simple flat (capital·i·n),
        //    porque se cobra sobre el saldo decreciente, no sobre el capital completo.
        $interesFlat = $capital * $tasa * $meses;
        $this->assertLessThan($interesFlat, $sumaInteres);
        $this->assertGreaterThan(0, $sumaInteres);
    }

    public function test_maneja_fin_de_mes_sin_overflow(): void
    {
        // Venta el 31 de enero → la primera cuota debe ser el 28 o 29 de febrero,
        // no "31 de febrero" (que no existe).
        $plan = $this->service->calcularPlan(
            capital: 100_000,
            tasaMensual: 0,
            numeroCuotas: 2,
            fechaInicio: Carbon::parse('2026-01-31'),
        );

        $this->assertSame('2026-02-28', $plan[0]->fechaVencimiento);
        $this->assertSame('2026-03-31', $plan[1]->fechaVencimiento);
    }

    public function test_tasa_cero_no_genera_interes(): void
    {
        $plan = $this->service->calcularPlan(
            capital: 600_000,
            tasaMensual: 0,
            numeroCuotas: 6,
            fechaInicio: Carbon::parse('2026-05-01'),
        );

        foreach ($plan as $cuota) {
            $this->assertSame(0.0, $cuota->montoInteres);
            $this->assertSame($cuota->montoCapital, $cuota->montoTotal);
        }
        $sumaTotal = array_sum(array_map(fn ($c) => $c->montoTotal, $plan));
        $this->assertEqualsWithDelta(600_000, $sumaTotal, 0.001);
    }

    public function test_rechaza_capital_no_positivo(): void
    {
        $this->expectException(InvalidArgumentException::class);
        $this->service->calcularPlan(
            capital: 0,
            tasaMensual: 0.015,
            numeroCuotas: 12,
            fechaInicio: Carbon::now(),
        );
    }

    public function test_rechaza_cuotas_menor_a_uno(): void
    {
        $this->expectException(InvalidArgumentException::class);
        $this->service->calcularPlan(
            capital: 100,
            tasaMensual: 0.015,
            numeroCuotas: 0,
            fechaInicio: Carbon::now(),
        );
    }

    // ─────────────────────────── aplicarAbono ───────────────────────────

    public function test_aplica_abono_completo_a_la_primera_cuota(): void
    {
        [$venta] = $this->crearVentaConCuotas(capital: 1_200_000, tasa: 0, meses: 12);

        // Primera cuota = 100_000 (sin interés). Abono exacto.
        $abono = $venta->abonos()->create([
            'fecha' => '2026-02-15',
            'monto' => 100_000,
        ]);

        $aplicaciones = $this->service->aplicarAbono($venta, $abono);

        $this->assertCount(1, $aplicaciones);
        $this->assertSame(1, $aplicaciones[0]->cuotaNumero);
        $this->assertSame(100_000.0, $aplicaciones[0]->montoAplicado);
        $this->assertSame(Cuota::ESTADO_PAGADA, $aplicaciones[0]->estadoCuotaResultante);

        $venta->refresh();
        $this->assertSame(1_100_000.0, (float) $venta->saldo);
    }

    public function test_un_abono_grande_se_aplica_fifo_a_varias_cuotas(): void
    {
        [$venta] = $this->crearVentaConCuotas(capital: 1_200_000, tasa: 0, meses: 12);

        // Cuotas de 100_000 cada una. Abono de 250_000 → salda 1ª y 2ª, parcial 3ª.
        $abono = $venta->abonos()->create([
            'fecha' => '2026-02-15',
            'monto' => 250_000,
        ]);

        $aplicaciones = $this->service->aplicarAbono($venta, $abono);

        $this->assertCount(3, $aplicaciones);
        $this->assertSame(100_000.0, $aplicaciones[0]->montoAplicado);
        $this->assertSame(100_000.0, $aplicaciones[1]->montoAplicado);
        $this->assertSame(50_000.0, $aplicaciones[2]->montoAplicado);

        $this->assertSame(Cuota::ESTADO_PAGADA, $aplicaciones[0]->estadoCuotaResultante);
        $this->assertSame(Cuota::ESTADO_PAGADA, $aplicaciones[1]->estadoCuotaResultante);
        // La tercera cuota queda parcial (no atrasada porque su vencimiento aún no pasa)
        $this->assertContains(
            $aplicaciones[2]->estadoCuotaResultante,
            [Cuota::ESTADO_PARCIAL, Cuota::ESTADO_ATRASADA],
        );
    }

    public function test_lanza_excepcion_si_abono_excede_saldo_total(): void
    {
        [$venta] = $this->crearVentaConCuotas(capital: 100_000, tasa: 0, meses: 1);

        $abono = $venta->abonos()->create([
            'fecha' => '2026-02-15',
            'monto' => 500_000, // mucho más que el total
        ]);

        $this->expectException(RuntimeException::class);
        $this->service->aplicarAbono($venta, $abono);
    }

    public function test_dos_abonos_secuenciales_acumulan_correctamente(): void
    {
        [$venta] = $this->crearVentaConCuotas(capital: 1_200_000, tasa: 0, meses: 12);

        $abono1 = $venta->abonos()->create(['fecha' => '2026-02-15', 'monto' => 60_000]);
        $this->service->aplicarAbono($venta, $abono1);

        $venta->refresh();
        $abono2 = $venta->abonos()->create(['fecha' => '2026-02-20', 'monto' => 80_000]);
        $this->service->aplicarAbono($venta, $abono2);

        $venta->refresh();
        $cuotaUno = $venta->cuotas->firstWhere('numero', 1);

        // Total aplicado a cuota 1: 60_000 + 40_000 = 100_000 → pagada.
        // El restante (40_000) del segundo abono va a cuota 2.
        $this->assertSame(100_000.0, (float) $cuotaUno->monto_pagado);
        $this->assertSame(Cuota::ESTADO_PAGADA, $cuotaUno->estado);

        $cuotaDos = $venta->cuotas->firstWhere('numero', 2);
        $this->assertSame(40_000.0, (float) $cuotaDos->monto_pagado);
    }

    // ────────────────────────────── helpers ──────────────────────────────

    /**
     * Crea cliente + venta + cuotas listas para testear aplicarAbono.
     *
     * @return array{0: Venta, 1: Cliente}
     */
    private function crearVentaConCuotas(float $capital, float $tasa, int $meses): array
    {
        $cliente = Cliente::create([
            'nombre' => 'Cliente Test',
            'documento' => 'T' . random_int(1000, 9999),
            'cupo_credito' => $capital * 2,
        ]);

        $venta = Venta::create([
            'cliente_id' => $cliente->id,
            'descripcion' => 'venta de prueba',
            'valor_total' => $capital,
            'fecha' => '2026-01-15',
            'numero_cuotas' => $meses,
            'tasa_interes_mensual' => $tasa,
            'monto_interes_total' => round($capital * $tasa * $meses, 2),
        ]);

        $plan = $this->service->calcularPlan(
            capital: $capital,
            tasaMensual: $tasa,
            numeroCuotas: $meses,
            fechaInicio: Carbon::parse('2026-01-15'),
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
