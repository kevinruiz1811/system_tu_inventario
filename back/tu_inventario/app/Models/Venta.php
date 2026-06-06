<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Casts\Attribute;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;

/**
 * @property int $id
 * @property int $cliente_id
 * @property int|null $user_id
 * @property string $descripcion
 * @property string $valor_total       Capital (suma de items). NO incluye interés.
 * @property string $fecha
 * @property int|null $numero_cuotas
 * @property string|null $tasa_interes_mensual  Snapshot al crear la venta
 * @property string $monto_interes_total        Suma de cuotas.monto_interes
 */
class Venta extends Model
{
    protected $table = 'ventas';

    protected $fillable = [
        'cliente_id',
        'user_id',
        'descripcion',
        'valor_total',
        'fecha',
        'numero_cuotas',
        'tasa_interes_ea',
        'tasa_interes_mensual',
        'monto_interes_total',
    ];

    protected $with = ['abonos', 'items', 'user', 'cuotas', 'factura'];

    protected $appends = [
        'saldo',
        'estado',
        'registrado_por',
        'monto_a_pagar',
        'tiene_mora',
        'numero_factura',
        'interes_mora',
        'dias_mora',
    ];

    protected function casts(): array
    {
        return [
            'valor_total' => 'decimal:2',
            'fecha' => 'date:Y-m-d',
            'numero_cuotas' => 'integer',
            'tasa_interes_ea' => 'decimal:4',
            'tasa_interes_mensual' => 'decimal:4',
            'monto_interes_total' => 'decimal:2',
        ];
    }

    public function cliente(): BelongsTo
    {
        return $this->belongsTo(Cliente::class);
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function abonos(): HasMany
    {
        return $this->hasMany(Abono::class)->orderByDesc('fecha');
    }

    public function items(): HasMany
    {
        return $this->hasMany(VentaItem::class);
    }

    public function cuotas(): HasMany
    {
        return $this->hasMany(Cuota::class)->orderBy('numero');
    }

    public function factura(): HasOne
    {
        return $this->hasOne(Factura::class);
    }

    /**
     * Atajo para que el front lea `venta.numero_factura` sin navegar la relación.
     * Devuelve null si la venta aún no tiene factura emitida (típico en legacy).
     */
    protected function numeroFactura(): Attribute
    {
        return Attribute::get(fn () => $this->factura?->numero_consecutivo);
    }

    protected function registradoPor(): Attribute
    {
        return Attribute::get(fn () => $this->user?->name);
    }

    /**
     * Monto total a pagar (capital + interés).
     * Para ventas legacy sin plan de cuotas, devuelve solo el capital.
     */
    protected function montoAPagar(): Attribute
    {
        return Attribute::get(function () {
            return round(
                (float) $this->valor_total + (float) $this->monto_interes_total,
                2,
            );
        });
    }

    /**
     * Saldo pendiente. Si hay cuotas, se calcula de ellas (modelo nuevo).
     * Si no hay cuotas (venta legacy), se calcula de los abonos sin plan (modelo viejo).
     */
    protected function saldo(): Attribute
    {
        return Attribute::get(function () {
            if ($this->cuotas->isNotEmpty()) {
                return round(
                    (float) $this->cuotas->sum('monto_total')
                    - (float) $this->cuotas->sum('monto_pagado'),
                    2,
                );
            }
            $abonado = (float) $this->abonos->sum('monto');
            return round((float) $this->valor_total - $abonado, 2);
        });
    }

    protected function estado(): Attribute
    {
        return Attribute::get(fn (): string => $this->saldo <= 0 ? 'pagada' : 'pendiente');
    }

    /**
     * True si la venta tiene al menos una cuota vencida con saldo.
     * Se calcula en vivo (no depende del estado almacenado, que puede estar desfasado).
     */
    protected function tieneMora(): Attribute
    {
        return Attribute::get(fn (): bool => $this->diasMoraValor() > 0);
    }

    /**
     * Interés de mora total acumulado a hoy. 0 si la venta está al día.
     */
    protected function interesMora(): Attribute
    {
        return Attribute::get(
            fn (): float => app(\App\Services\MoraService::class)->interesVenta($this),
        );
    }

    /**
     * Máximo de días en mora entre las cuotas de la venta.
     */
    protected function diasMora(): Attribute
    {
        return Attribute::get(fn (): int => $this->diasMoraValor());
    }

    /**
     * Helper memoizado por instancia para no recalcular días de mora varias veces
     * (lo usan tiene_mora y dias_mora en el mismo serializado).
     */
    private ?int $diasMoraCache = null;

    private function diasMoraValor(): int
    {
        if ($this->diasMoraCache === null) {
            $this->diasMoraCache = app(\App\Services\MoraService::class)->diasMoraVenta($this);
        }
        return $this->diasMoraCache;
    }
}
