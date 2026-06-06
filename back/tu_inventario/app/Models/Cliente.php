<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Cliente extends Model
{
    protected $table = 'clientes';

    protected $fillable = [
        'nombre',
        'documento',
        'telefono',
        'direccion',
        'cupo_credito',
        'ingreso_base',
        'obligaciones_mensuales',
        'referencia_nombre',
        'referencia_telefono',
        'referencia_relacion',
    ];

    protected function casts(): array
    {
        return [
            'cupo_credito' => 'decimal:2',
            'ingreso_base' => 'decimal:2',
            'obligaciones_mensuales' => 'decimal:2',
        ];
    }

    public function ventas(): HasMany
    {
        return $this->hasMany(Venta::class);
    }
}
