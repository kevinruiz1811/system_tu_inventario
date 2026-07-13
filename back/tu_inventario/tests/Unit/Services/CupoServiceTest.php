<?php

declare(strict_types=1);

namespace Tests\Unit\Services;

use App\Services\ConfiguracionService;
use App\Services\CupoService;
use App\Services\FinanciamientoService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use InvalidArgumentException;
use Tests\TestCase;

final class CupoServiceTest extends TestCase
{
    use RefreshDatabase;

    private CupoService $cupo;

    protected function setUp(): void
    {
        parent::setUp();
        $config = new ConfiguracionService();
        $this->cupo = new CupoService($config, new FinanciamientoService($config));
    }

    public function test_cupo_es_el_valor_presente_de_la_capacidad_de_pago(): void
    {
        // Ingreso 2.000.000, 30% → cuota máx 600.000.
        // Cupo = VP de 600.000 a 24% E.A. (i mensual ≈ 1,8088%) durante 12 meses.
        $r = $this->cupo->calcular(ingresoBase: 2_000_000, obligacionesMensuales: 0, numeroCuotas: 12);

        $this->assertEqualsWithDelta(600_000, $r->cuotaMaxima, 0.5);

        // Valor presente esperado ≈ 6.420.000 (≠ a la suma simple 7.200.000).
        $i = (1.24 ** (1 / 12)) - 1;
        $esperado = 600_000 * (1 - (1 + $i) ** (-12)) / $i;
        $this->assertEqualsWithDelta($esperado, $r->cupoTotal, 1.0);

        // El cupo (valor presente) es MENOR que la suma simple cuota×n.
        $this->assertLessThan(600_000 * 12, $r->cupoTotal);
    }

    public function test_obligaciones_existentes_reducen_la_capacidad_y_el_cupo(): void
    {
        $sin = $this->cupo->calcular(ingresoBase: 2_000_000, obligacionesMensuales: 0, numeroCuotas: 12);
        $con = $this->cupo->calcular(ingresoBase: 2_000_000, obligacionesMensuales: 200_000, numeroCuotas: 12);

        $this->assertSame(400_000.0, (float) $con->cuotaMaxima); // 600k − 200k
        $this->assertLessThan($sin->cupoTotal, $con->cupoTotal);
    }

    public function test_sin_capacidad_de_pago_el_cupo_es_cero(): void
    {
        // Obligaciones ≥ 30% del ingreso → no hay capacidad → cupo 0.
        $r = $this->cupo->calcular(ingresoBase: 1_000_000, obligacionesMensuales: 400_000, numeroCuotas: 12);
        $this->assertSame(0.0, $r->cupoTotal);
        $this->assertSame(0.0, $r->cuotaMaxima);
    }

    public function test_rechaza_ingreso_no_positivo(): void
    {
        $this->expectException(InvalidArgumentException::class);
        $this->cupo->calcular(ingresoBase: 0);
    }
}
