<?php

declare(strict_types=1);

namespace App\Services;

use App\Models\Configuracion;

/**
 * Servicio para leer/escribir configuración del sistema.
 *
 * Las claves esperadas y sus defaults se mantienen en self::DEFAULTS.
 * Esto permite que el código de negocio NO se rompa si una clave aún no
 * existe en la DB (por ejemplo, justo después de desplegar una versión
 * nueva que agrega una clave que aún no fue sembrada).
 *
 * Cache de petición: cada lectura se guarda en memoria por la duración
 * del request, evitando N+1 cuando múltiples services consultan la misma clave.
 */
final class ConfiguracionService
{
    /**
     * Defaults de seguridad para todas las claves conocidas del sistema.
     * Si alguna falta en la DB, este es el valor que devuelve el servicio.
     *
     * @var array<string, string>
     */
    private const DEFAULTS = [
        // Tasas expresadas en EFECTIVA ANUAL (E.A.), que es la unidad legal en Colombia.
        'tasa_interes_ea' => '0.24',   // 24% E.A. de financiación (bajo el techo de usura)
        'tasa_mora_ea' => '0.2879',    // tasa de mora E.A. (no puede superar la usura)
        'tasa_usura_ea' => '0.2879',   // TECHO legal vigente (consumo y ordinario). Actualizar mensual.
        'tasa_usura_vigencia' => '2026-06-30', // fecha hasta la que el techo es válido (auditoría 3.2)
        'cupo_porcentaje_ingreso' => '0.30', // 30% del ingreso = capacidad de pago mensual
        'cupo_numero_cuotas_max' => '12',
        'factura_prefijo' => 'FAC',
    ];

    /** @var array<string, string|null> */
    private array $cache = [];

    public function get(string $clave, ?string $default = null): ?string
    {
        if (!array_key_exists($clave, $this->cache)) {
            $row = Configuracion::query()->where('clave', $clave)->first();
            $this->cache[$clave] = $row?->valor;
        }
        return $this->cache[$clave]
            ?? $default
            ?? self::DEFAULTS[$clave]
            ?? null;
    }

    public function getFloat(string $clave, float $default = 0.0): float
    {
        $valor = $this->get($clave);
        return $valor === null ? $default : (float) $valor;
    }

    public function getInt(string $clave, int $default = 0): int
    {
        $valor = $this->get($clave);
        return $valor === null ? $default : (int) $valor;
    }

    public function set(string $clave, string $valor, ?string $descripcion = null): void
    {
        Configuracion::query()->updateOrCreate(
            ['clave' => $clave],
            ['valor' => $valor, 'descripcion' => $descripcion],
        );
        $this->cache[$clave] = $valor;
    }

    /**
     * Devuelve todas las configuraciones existentes en DB, fusionadas con los defaults.
     * Útil para el endpoint GET /api/configuracion.
     *
     * @return array<int, array{clave: string, valor: string, descripcion: string|null, es_default: bool}>
     */
    public function listar(): array
    {
        $enDb = Configuracion::query()->get()->keyBy('clave');

        $resultado = [];
        $clavesConocidas = array_unique([
            ...array_keys(self::DEFAULTS),
            ...$enDb->keys()->all(),
        ]);

        foreach ($clavesConocidas as $clave) {
            $row = $enDb->get($clave);
            $resultado[] = [
                'clave' => $clave,
                'valor' => $row?->valor ?? self::DEFAULTS[$clave] ?? '',
                'descripcion' => $row?->descripcion,
                'es_default' => $row === null,
            ];
        }

        usort($resultado, fn ($a, $b) => strcmp($a['clave'], $b['clave']));
        return $resultado;
    }

    /**
     * Lista las claves conocidas para validación al hacer PUT.
     *
     * @return list<string>
     */
    public static function clavesConocidas(): array
    {
        return array_keys(self::DEFAULTS);
    }
}
