<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * Pivote M:N entre abonos y cuotas. Registra cuánto de un abono fue a cada cuota.
 *
 * @property int $id
 * @property int $abono_id
 * @property int $cuota_id
 * @property string $monto_aplicado
 */
class AbonoAplicacion extends Model
{
    protected $table = 'abono_aplicaciones';

    protected $fillable = [
        'abono_id',
        'cuota_id',
        'monto_aplicado',
    ];

    protected function casts(): array
    {
        return [
            'monto_aplicado' => 'decimal:2',
        ];
    }

    public function abono(): BelongsTo
    {
        return $this->belongsTo(Abono::class);
    }

    public function cuota(): BelongsTo
    {
        return $this->belongsTo(Cuota::class);
    }
}
