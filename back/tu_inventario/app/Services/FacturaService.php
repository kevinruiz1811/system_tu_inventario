<?php

declare(strict_types=1);

namespace App\Services;

use App\Models\Factura;
use App\Models\Venta;
use Illuminate\Support\Facades\DB;

/**
 * Emisión de facturas con consecutivo atómico.
 *
 * Formato: <prefijo>-<año>-<sufijo de 5 dígitos>  (ej: FAC-2026-00001)
 * El prefijo viene de `configuracion.factura_prefijo`. El sufijo se reinicia
 * cada año (consecutivos separados por año fiscal).
 *
 * Idempotencia: si una venta ya tiene factura, `emitirParaVenta` la devuelve sin
 * crear una nueva. Esto permite llamarla con seguridad desde la creación de venta
 * Y desde un endpoint "emitir si falta" para ventas legacy.
 */
final class FacturaService
{
    public function __construct(
        private readonly ConfiguracionService $configuracion,
    ) {}

    /**
     * Devuelve la factura de la venta. Si no existe, la crea con un consecutivo único.
     *
     * Se ejecuta dentro de una transacción + lockForUpdate para evitar consecutivos
     * duplicados si dos admins crean ventas simultáneamente. Soporta nesting
     * (Laravel usa savepoints) si el caller ya está en transacción.
     */
    public function emitirParaVenta(Venta $venta): Factura
    {
        return DB::transaction(function () use ($venta): Factura {
            $existente = $venta->factura()->first();
            if ($existente !== null) {
                return $existente;
            }

            $prefijo = $this->configuracion->get('factura_prefijo', 'FAC') ?? 'FAC';
            $year = now()->format('Y');

            // Buscar el último consecutivo del año actual, con lock para evitar
            // que dos transacciones lean el mismo número y lo dupliquen.
            $ultimo = Factura::query()
                ->where('numero_consecutivo', 'like', "{$prefijo}-{$year}-%")
                ->lockForUpdate()
                ->orderByDesc('id')
                ->first();

            $siguiente = $ultimo === null
                ? 1
                : $this->extraerSufijo($ultimo->numero_consecutivo) + 1;

            $numero = sprintf('%s-%s-%05d', $prefijo, $year, $siguiente);

            return Factura::create([
                'venta_id' => $venta->id,
                'numero_consecutivo' => $numero,
                'emitida_at' => now(),
            ]);
        });
    }

    /**
     * Dado "FAC-2026-00042" devuelve 42.
     * Si el formato es inesperado, devuelve 0 para evitar romper la generación.
     */
    private function extraerSufijo(string $numeroConsecutivo): int
    {
        $pos = strrpos($numeroConsecutivo, '-');
        if ($pos === false) {
            return 0;
        }
        return (int) substr($numeroConsecutivo, $pos + 1);
    }
}
