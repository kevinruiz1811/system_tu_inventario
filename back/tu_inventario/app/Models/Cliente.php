<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * Cliente con datos personales protegidos bajo Ley 1581/2012 (auditoría 3.1).
 *
 * Los campos sensibles (documento/cédula, teléfono, dirección, ingresos y datos
 * del tercero de referencia) se cifran en reposo mediante el cast 'encrypted'.
 * El documento conserva unicidad y búsqueda por DB a través de un índice ciego
 * (documento_hash = SHA-256 del documento normalizado), sin exponer la cédula.
 */
class Cliente extends Model
{
    protected $table = 'clientes';

    protected $fillable = [
        'nombre',
        'documento',
        'telefono',
        'direccion',
        'cupo_credito',
        'latitud',
        'longitud',
        'ingreso_base',
        'obligaciones_mensuales',
        'referencia_nombre',
        'referencia_telefono',
        'referencia_relacion',
        'autorizacion_datos',
        'autorizacion_datos_at',
        'referencia_autoriza',
    ];

    protected function casts(): array
    {
        return [
            // Datos sensibles cifrados en reposo.
            'documento' => 'encrypted',
            'telefono' => 'encrypted',
            'direccion' => 'encrypted',
            'ingreso_base' => 'encrypted',
            'obligaciones_mensuales' => 'encrypted',
            'referencia_nombre' => 'encrypted',
            'referencia_telefono' => 'encrypted',
            // No sensibles / no cifrados.
            'cupo_credito' => 'decimal:2',
            'autorizacion_datos' => 'boolean',
            'autorizacion_datos_at' => 'datetime',
            'referencia_autoriza' => 'boolean',
        ];
    }

    protected static function booted(): void
    {
        // Mantiene el índice ciego sincronizado con el documento en cada guardado.
        static::saving(function (Cliente $cliente): void {
            $cliente->documento_hash = self::hashDocumento($cliente->documento);
        });
    }

    /**
     * Hash determinista del documento normalizado, usado como índice ciego para
     * unicidad y búsqueda sin desencriptar (Ley 1581).
     */
    public static function hashDocumento(?string $documento): ?string
    {
        $doc = trim((string) $documento);
        if ($doc === '') {
            return null;
        }
        return hash('sha256', mb_strtolower($doc));
    }

    public function ventas(): HasMany
    {
        return $this->hasMany(Venta::class);
    }
}
