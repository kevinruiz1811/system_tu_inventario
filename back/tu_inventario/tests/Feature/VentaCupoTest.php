<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\Cliente;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class VentaCupoTest extends TestCase
{
    use RefreshDatabase;

    private function actingAdmin(): void
    {
        Sanctum::actingAs(User::factory()->create(['rol' => 'Administrador']));
    }

    private function crearCliente(float $cupo): Cliente
    {
        return Cliente::create([
            'nombre' => 'Cliente Prueba',
            'documento' => 'TEST-' . $cupo,
            'telefono' => '3000000000',
            'direccion' => 'Calle 1',
            'ingreso_base' => 2_000_000,
            'obligaciones_mensuales' => 0,
            'cupo_credito' => $cupo,
            'autorizacion_datos' => true,
            'autorizacion_datos_at' => now(),
            'referencia_autoriza' => true,
        ]);
    }

    public function test_venta_que_supera_el_cupo_es_rechazada(): void
    {
        $this->actingAdmin();
        $cliente = $this->crearCliente(cupo: 500_000);

        $resp = $this->postJson('/api/ventas', [
            'cliente_id' => $cliente->id,
            'valor_total' => 1_000_000, // supera el cupo de 500.000
            'fecha' => '2026-06-01',
            'numero_cuotas' => 3,
        ]);

        $resp->assertStatus(422);
        $resp->assertJsonValidationErrors(['cupo_credito']);
        $this->assertDatabaseCount('ventas', 0);
    }

    public function test_venta_dentro_del_cupo_se_crea(): void
    {
        $this->actingAdmin();
        $cliente = $this->crearCliente(cupo: 2_000_000);

        $resp = $this->postJson('/api/ventas', [
            'cliente_id' => $cliente->id,
            'valor_total' => 300_000, // dentro del cupo
            'fecha' => '2026-06-01',
            'numero_cuotas' => 3,
        ]);

        $resp->assertCreated();
        $this->assertDatabaseCount('ventas', 1);
    }
}
