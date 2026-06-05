<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Casts\Attribute;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * Una cuota del plan de pago de una venta a crédito.
 *
 * El campo monto_pagado se mantiene actualizado por FinanciamientoService
 * (denormalizado para velocidad de query) y debe coincidir con la suma de
 * abono_aplicaciones.monto_aplicado para esta cuota.
 *
 * @property int $id
 * @property int $venta_id
 * @property int $numero
 * @property string $fecha_vencimiento
 * @property string $monto_capital
 * @property string $monto_interes
 * @property string $monto_total
 * @property string $monto_pagado
 * @property string $estado
 * @property string|null $pagada_at
 */
class Cuota extends Model
{
    protected $table = 'cuotas';

    public const ESTADO_PENDIENTE = 'pendiente';
    public const ESTADO_PARCIAL = 'parcial';
    public const ESTADO_ATRASADA = 'atrasada';
    public const ESTADO_PAGADA = 'pagada';

    /** @var list<string> */
    public const ESTADOS = [
        self::ESTADO_PENDIENTE,
        self::ESTADO_PARCIAL,
        self::ESTADO_ATRASADA,
        self::ESTADO_PAGADA,
    ];

    protected $fillable = [
        'venta_id',
        'numero',
        'fecha_vencimiento',
        'monto_capital',
        'monto_interes',
        'monto_total',
        'monto_pagado',
        'estado',
        'pagada_at',
    ];

    protected $appends = ['interes_mora', 'dias_mora'];

    protected function casts(): array
    {
        return [
            'numero' => 'integer',
            'fecha_vencimiento' => 'date:Y-m-d',
            'monto_capital' => 'decimal:2',
            'monto_interes' => 'decimal:2',
            'monto_total' => 'decimal:2',
            'monto_pagado' => 'decimal:2',
            'pagada_at' => 'datetime',
        ];
    }

    public function venta(): BelongsTo
    {
        return $this->belongsTo(Venta::class);
    }

    public function aplicaciones(): HasMany
    {
        return $this->hasMany(AbonoAplicacion::class);
    }

    /**
     * Interés de mora acumulado a hoy para esta cuota (0 si no está vencida o ya pagada).
     */
    protected function interesMora(): Attribute
    {
        return Attribute::get(
            fn (): float => app(\App\Services\MoraService::class)->interesCuota($this),
        );
    }

    /**
     * Días en mora de esta cuota (0 si no está vencida o ya pagada).
     */
    protected function diasMora(): Attribute
    {
        return Attribute::get(
            fn (): int => app(\App\Services\MoraService::class)->diasMoraCuota($this),
        );
    }
}
