<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * @property int $id
 * @property int $venta_id
 * @property string $numero_consecutivo
 * @property \Illuminate\Support\Carbon $emitida_at
 */
class Factura extends Model
{
    protected $table = 'facturas';

    protected $fillable = [
        'venta_id',
        'numero_consecutivo',
        'emitida_at',
    ];

    protected function casts(): array
    {
        return [
            'emitida_at' => 'datetime',
        ];
    }

    public function venta(): BelongsTo
    {
        return $this->belongsTo(Venta::class);
    }
}
