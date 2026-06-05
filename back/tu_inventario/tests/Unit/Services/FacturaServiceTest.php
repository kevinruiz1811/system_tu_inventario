<?php

declare(strict_types=1);

namespace Tests\Unit\Services;

use App\Models\Cliente;
use App\Models\Configuracion;
use App\Models\Venta;
use App\Services\ConfiguracionService;
use App\Services\FacturaService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

final class FacturaServiceTest extends TestCase
{
    use RefreshDatabase;

    private FacturaService $service;

    protected function setUp(): void
    {
        parent::setUp();
        // Sembrar la configuración mínima que el service necesita.
        Configuracion::query()->updateOrCreate(
            ['clave' => 'factura_prefijo'],
            ['valor' => 'FAC', 'descripcion' => 'test'],
        );
        $this->service = new FacturaService(new ConfiguracionService());
    }

    public function test_emite_consecutivo_inicial(): void
    {
        $venta = $this->crearVenta();

        $factura = $this->service->emitirParaVenta($venta);

        $year = now()->format('Y');
        $this->assertSame("FAC-{$year}-00001", $factura->numero_consecutivo);
        $this->assertSame($venta->id, $factura->venta_id);
        $this->assertNotNull($factura->emitida_at);
    }

    public function test_consecutivos_son_secuenciales_en_el_mismo_anio(): void
    {
        $v1 = $this->crearVenta();
        $v2 = $this->crearVenta();
        $v3 = $this->crearVenta();

        $f1 = $this->service->emitirParaVenta($v1);
        $f2 = $this->service->emitirParaVenta($v2);
        $f3 = $this->service->emitirParaVenta($v3);

        $year = now()->format('Y');
        $this->assertSame("FAC-{$year}-00001", $f1->numero_consecutivo);
        $this->assertSame("FAC-{$year}-00002", $f2->numero_consecutivo);
        $this->assertSame("FAC-{$year}-00003", $f3->numero_consecutivo);
    }

    public function test_es_idempotente_para_la_misma_venta(): void
    {
        $venta = $this->crearVenta();

        $primera = $this->service->emitirParaVenta($venta);
        $segunda = $this->service->emitirParaVenta($venta);
        $tercera = $this->service->emitirParaVenta($venta);

        // Misma fila de DB las 3 veces — no se crearon facturas duplicadas.
        $this->assertSame($primera->id, $segunda->id);
        $this->assertSame($primera->id, $tercera->id);
        $this->assertSame($primera->numero_consecutivo, $segunda->numero_consecutivo);
    }

    public function test_respeta_prefijo_personalizado_de_configuracion(): void
    {
        Configuracion::query()->updateOrCreate(
            ['clave' => 'factura_prefijo'],
            ['valor' => 'CTA', 'descripcion' => 'test'],
        );
        // Re-instanciar el service para que su cache de petición tome el nuevo valor.
        $service = new FacturaService(new ConfiguracionService());

        $venta = $this->crearVenta();
        $factura = $service->emitirParaVenta($venta);

        $year = now()->format('Y');
        $this->assertSame("CTA-{$year}-00001", $factura->numero_consecutivo);
    }

    // ────────────────────────────── helpers ──────────────────────────────

    private function crearVenta(): Venta
    {
        $cliente = Cliente::create([
            'nombre' => 'Test ' . random_int(1000, 9999),
            'documento' => 'D' . random_int(10000, 99999),
            'cupo_credito' => 1_000_000,
        ]);

        return Venta::create([
            'cliente_id' => $cliente->id,
            'descripcion' => 'venta de prueba',
            'valor_total' => 500_000,
            'fecha' => '2026-06-02',
            'numero_cuotas' => 12,
            'tasa_interes_mensual' => 0.015,
            'monto_interes_total' => 0,
        ]);
    }
}
