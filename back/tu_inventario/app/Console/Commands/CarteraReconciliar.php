<?php

declare(strict_types=1);

namespace App\Console\Commands;

use App\Services\CarteraService;
use Illuminate\Console\Command;

/**
 * Verifica (y opcionalmente repara) la integridad de la cartera (auditoría 1.5):
 *   - Σ aplicaciones de abono == monto_pagado de cada cuota
 *   - Σ monto_total de cuotas == capital + interés de la venta
 *
 * Uso:
 *   php artisan cartera:reconciliar           (solo reporta)
 *   php artisan cartera:reconciliar --corregir (repara las inconsistencias)
 */
final class CarteraReconciliar extends Command
{
    protected $signature = 'cartera:reconciliar {--corregir : Repara las inconsistencias encontradas}';

    protected $description = 'Verifica la consistencia de monto_pagado y totales de la cartera';

    public function handle(CarteraService $cartera): int
    {
        $corregir = (bool) $this->option('corregir');
        $this->info($corregir ? 'Reconciliando cartera (con corrección)...' : 'Verificando cartera (solo lectura)...');

        $problemas = $cartera->reconciliar(corregir: $corregir);

        if (empty($problemas)) {
            $this->info('✓ Cartera consistente: no se encontraron inconsistencias.');
            return self::SUCCESS;
        }

        $this->warn(count($problemas) . ' inconsistencia(s) encontrada(s):');
        $this->table(
            ['Venta', 'Tipo', 'Detalle'],
            array_map(fn ($p) => [$p['venta_id'], $p['tipo'], $p['detalle']], $problemas),
        );

        if ($corregir) {
            $this->info('Las inconsistencias fueron recalculadas desde la fuente de verdad (aplicaciones).');
            return self::SUCCESS;
        }

        $this->line('Ejecuta con --corregir para repararlas.');
        return self::FAILURE;
    }
}
