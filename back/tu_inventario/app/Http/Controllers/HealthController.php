<?php

namespace App\Http\Controllers;

use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Throwable;

class HealthController extends Controller
{
    /**
     * GET /api/health — endpoint público para monitoreo.
     *
     * Devuelve HTTP 200 cuando todo está OK y HTTP 503 cuando algún check
     * está caído o degradado. Pensado para alertas externas (Uptime Robot,
     * Better Stack, Pingdom, etc.) y para verificar a ojo en producción.
     *
     * Se evita filtrar secretos: solo se muestran detalles de error cuando
     * APP_DEBUG=true.
     */
    public function index()
    {
        $checks = [];
        $allOk = true;
        $showDetails = (bool) config('app.debug');

        // --- App
        $checks['app'] = [
            'status' => 'ok',
            'name' => config('app.name'),
            'env' => config('app.env'),
            'debug' => (bool) config('app.debug'),
            'url' => config('app.url'),
            'timezone' => config('app.timezone'),
            'locale' => config('app.locale'),
            'php' => PHP_VERSION,
            'laravel' => app()->version(),
            'server_time' => now()->toIso8601String(),
        ];

        // --- Database: SELECT 1 + driver + migraciones + tablas de dominio
        try {
            $start = microtime(true);
            DB::connection()->select('SELECT 1 AS ok');
            $latency = round((microtime(true) - $start) * 1000, 2);

            $tables = [
                'users' => DB::table('users')->count(),
                'productos' => DB::table('productos')->count(),
                'clientes' => DB::table('clientes')->count(),
                'ventas' => DB::table('ventas')->count(),
                'venta_items' => DB::table('venta_items')->count(),
                'abonos' => DB::table('abonos')->count(),
            ];

            $migrationsRun = DB::table('migrations')->count();

            $checks['database'] = [
                'status' => 'ok',
                'driver' => DB::connection()->getDriverName(),
                'connection' => config('database.default'),
                'database' => DB::connection()->getDatabaseName(),
                'latency_ms' => $latency,
                'migrations_run' => $migrationsRun,
                'table_counts' => $tables,
            ];
        } catch (Throwable $e) {
            $allOk = false;
            $checks['database'] = [
                'status' => 'down',
                'message' => 'No se pudo conectar con la base de datos.',
                'error' => $showDetails ? $e->getMessage() : null,
            ];
        }

        // --- Cache: round-trip put/get/forget
        try {
            $key = 'health:probe:' . bin2hex(random_bytes(4));
            Cache::put($key, 'pong', 5);
            $value = Cache::get($key);
            Cache::forget($key);
            $ok = $value === 'pong';
            $checks['cache'] = [
                'status' => $ok ? 'ok' : 'degraded',
                'driver' => config('cache.default'),
            ];
            if (!$ok) {
                $allOk = false;
            }
        } catch (Throwable $e) {
            $allOk = false;
            $checks['cache'] = [
                'status' => 'down',
                'message' => 'No se pudo usar el cache.',
                'error' => $showDetails ? $e->getMessage() : null,
            ];
        }

        // --- Storage: directorio de la app es escribible
        try {
            $storagePath = storage_path('app');
            $writable = is_dir($storagePath) && is_writable($storagePath);
            $checks['storage'] = [
                'status' => $writable ? 'ok' : 'degraded',
                'path' => $storagePath,
                'writable' => $writable,
            ];
            if (!$writable) {
                $allOk = false;
            }
        } catch (Throwable $e) {
            $allOk = false;
            $checks['storage'] = [
                'status' => 'down',
                'message' => 'No se pudo verificar el storage.',
                'error' => $showDetails ? $e->getMessage() : null,
            ];
        }

        $response = [
            'status' => $allOk ? 'ok' : 'degraded',
            'timestamp' => now()->toIso8601String(),
            'checks' => $checks,
        ];

        return response()->json($response, $allOk ? 200 : 503);
    }
}
