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
        // Credenciales del administrador (rotadas tras hallazgo de auditoría 2.2).
        $user = User::query()->firstOrCreate(
            ['email' => 'adminsurtihogar@surtihogar.local'],
            [
                'name' => 'AdminSurtiHogar',
                'password' => Hash::make('TuInvAdminSurt#2208'),
            ]
        );

        $dirty = false;
        if ($user->username !== 'AdminSurtiHogar') {
            $user->username = 'AdminSurtiHogar';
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
                'clave' => 'tasa_interes_ea',
                'valor' => '0.24',
                'descripcion' => 'Tasa de financiación EFECTIVA ANUAL aplicada a las ventas a crédito (ej: 0.24 = 24% E.A.). Debe estar por debajo del techo de usura.',
            ],
            [
                'clave' => 'tasa_mora_ea',
                'valor' => '0.2879',
                'descripcion' => 'Tasa de mora EFECTIVA ANUAL sobre el saldo de cuotas vencidas. Se capa automáticamente al techo de usura.',
            ],
            [
                'clave' => 'tasa_usura_ea',
                'valor' => '0.2879',
                'descripcion' => 'Techo legal de usura (E.A.) para crédito de consumo y ordinario. Certificado mensual por la Superfinanciera — actualizar cada mes.',
            ],
            [
                'clave' => 'tasa_usura_vigencia',
                'valor' => '2026-06-30',
                'descripcion' => 'Fecha hasta la cual el techo de usura es válido (último día del mes certificado). Si se vence, el sistema BLOQUEA nuevas ventas hasta actualizarlo (auditoría 3.2).',
            ],
            [
                'clave' => 'cupo_porcentaje_ingreso',
                'valor' => '0.30',
                'descripcion' => 'Porcentaje del ingreso base destinado a la cuota mensual máxima (capacidad de pago). Recomendado 30%, máximo legal 40%.',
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
