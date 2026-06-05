<?php

declare(strict_types=1);

namespace Database\Seeders;

use App\Models\Configuracion;
use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;

final class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        $this->seedAdminUser();
        $this->seedConfiguracion();
    }

    private function seedAdminUser(): void
    {
        $user = User::query()->firstOrCreate(
            ['email' => 'admin@surtihogar.local'],
            [
                'name' => 'admin',
                'password' => Hash::make('admin'),
            ]
        );

        $dirty = false;
        if (empty($user->username)) {
            $user->username = 'admin';
            $dirty = true;
        }
        if (empty($user->rol)) {
            $user->rol = 'Administrador';
            $dirty = true;
        }
        if ($dirty) {
            $user->save();
        }
    }

    /**
     * Siembra los defaults conocidos. firstOrCreate respeta valores
     * personalizados que el admin haya editado vía UI.
     */
    private function seedConfiguracion(): void
    {
        $defaults = [
            [
                'clave' => 'tasa_interes_mensual',
                'valor' => '0.015',
                'descripcion' => 'Tasa de interés mensual simple aplicada a las ventas a crédito (ej: 0.015 = 1.5% mensual).',
            ],
            [
                'clave' => 'tasa_mora_mensual',
                'valor' => '0.025',
                'descripcion' => 'Tasa de interés de mora mensual aplicada al saldo de cuotas vencidas (ej: 0.025 = 2.5% mensual).',
            ],
            [
                'clave' => 'cupo_porcentaje_ingreso',
                'valor' => '0.25',
                'descripcion' => 'Porcentaje del ingreso base usado para calcular la cuota mensual máxima de un cliente.',
            ],
            [
                'clave' => 'cupo_numero_cuotas_max',
                'valor' => '12',
                'descripcion' => 'Número máximo de cuotas usado para calcular el cupo preaprobado.',
            ],
            [
                'clave' => 'factura_prefijo',
                'valor' => 'FAC',
                'descripcion' => 'Prefijo del consecutivo de factura (ej: FAC-2026-00001).',
            ],
        ];

        foreach ($defaults as $cfg) {
            Configuracion::query()->firstOrCreate(
                ['clave' => $cfg['clave']],
                ['valor' => $cfg['valor'], 'descripcion' => $cfg['descripcion']],
            );
        }
    }
}
