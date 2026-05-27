<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Casts\Attribute;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Venta extends Model
{
    protected $table = 'ventas';

    protected $fillable = [
        'cliente_id',
        'descripcion',
        'valor_total',
        'fecha',
    ];

    protected $with = ['abonos', 'items'];

    protected $appends = ['saldo', 'estado'];

    protected function casts(): array
    {
        return [
            'valor_total' => 'decimal:2',
            'fecha' => 'date:Y-m-d',
        ];
    }

    public function cliente(): BelongsTo
    {
        return $this->belongsTo(Cliente::class);
    }

    public function abonos(): HasMany
    {
        return $this->hasMany(Abono::class)->orderByDesc('fecha');
    }

    public function items(): HasMany
    {
        return $this->hasMany(VentaItem::class);
    }

    protected function saldo(): Attribute
    {
        return Attribute::get(function () {
            $abonado = (float) $this->abonos->sum('monto');
            return round((float) $this->valor_total - $abonado, 2);
        });
    }

    protected function estado(): Attribute
    {
        return Attribute::get(function () {
            return $this->saldo <= 0 ? 'pagada' : 'pendiente';
        });
    }
}
