<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Casts\Attribute;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Abono extends Model
{
    protected $table = 'abonos';

    protected $fillable = [
        'venta_id',
        'user_id',
        'fecha',
        'monto',
    ];

    protected $with = ['user', 'aplicaciones'];

    protected $appends = ['registrado_por'];

    protected function casts(): array
    {
        return [
            'monto' => 'decimal:2',
            'fecha' => 'date:Y-m-d',
        ];
    }

    public function venta(): BelongsTo
    {
        return $this->belongsTo(Venta::class);
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function aplicaciones(): HasMany
    {
        return $this->hasMany(AbonoAplicacion::class);
    }

    protected function registradoPor(): Attribute
    {
        return Attribute::get(fn () => $this->user?->name);
    }
}
