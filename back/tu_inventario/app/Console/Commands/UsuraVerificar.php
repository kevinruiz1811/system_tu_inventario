<?php

declare(strict_types=1);

namespace App\Console\Commands;

use App\Services\FinanciamientoService;
use Illuminate\Console\Command;

/**
 * Recordatorio/guardarraíl del techo de usura (auditoría 3.2).
 *
 * Pensado para ejecutarse de forma programada (mensual). Si la vigencia del
 * techo de usura está vencida o por vencer, alerta para que el administrador
 * lo actualice con la certificación de la Superfinanciera. Mientras esté
 * vencido, VentaController bloquea nuevas ventas.
 *
 * Uso:  php artisan usura:verificar
 */
final class UsuraVerificar extends Command
{
    protected $signature = 'usura:verificar';

    protected $description = 'Verifica que el techo de usura esté vigente y alerta si está por vencer';

    public function handle(FinanciamientoService $fin): int
    {
        $vigencia = $fin->usuraVigenciaFecha();
        $tasa = round($fin->tasaUsuraEa() * 100, 2);

        $this->line("Techo de usura configurado: {$tasa}% E.A.");
        $this->line('Vigencia: ' . ($vigencia ?? 'NO DEFINIDA'));

        if (!$fin->usuraVigente()) {
            $this->error('✗ El techo de usura está VENCIDO. Las ventas están BLOQUEADAS.');
            $this->warn('Actualiza "tasa_usura_ea" y "tasa_usura_vigencia" con la certificación del mes (Superfinanciera).');
            return self::FAILURE;
        }

        $this->info('✓ El techo de usura está vigente.');
        $this->line('Recuerda actualizarlo cada mes con la nueva certificación.');
        return self::SUCCESS;
    }
}
