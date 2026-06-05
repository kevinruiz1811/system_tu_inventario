<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/**
 * Configuración global del sistema (key-value).
 *
 * No contiene lógica de negocio. La lectura/escritura tipada se hace
 * a través de App\Services\ConfiguracionService.
 *
 * @property int $id
 * @property string $clave
 * @property string $valor
 * @property string|null $descripcion
 */
class Configuracion extends Model
{
    protected $table = 'configuracion';

    protected $fillable = [
        'clave',
        'valor',
        'descripcion',
    ];
}
