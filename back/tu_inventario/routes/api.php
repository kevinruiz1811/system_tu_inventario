<?php

use App\Http\Controllers\AbonoController;
use App\Http\Controllers\AdminUserController;
use App\Http\Controllers\AuthController;
use App\Http\Controllers\ClienteController;
use App\Http\Controllers\ConfiguracionController;
use App\Http\Controllers\CupoController;
use App\Http\Controllers\CuotasController;
use App\Http\Controllers\FacturaController;
use App\Http\Controllers\GananciaController;
use App\Http\Controllers\HealthController;
use App\Http\Controllers\InventarioController;
use App\Http\Controllers\ProductoController;
use App\Http\Controllers\VentaController;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;
use App\Http\Controllers\RutaController;

// Health check público (sin auth) para monitoreo y diagnóstico en prod.
Route::get('/health', [HealthController::class, 'index']);

// Throttle anti fuerza bruta: máx. 6 intentos de login por minuto por IP.
Route::post('/login', [AuthController::class, 'login'])->middleware('throttle:6,1');

Route::middleware('auth:sanctum')->group(function () {
    // Auth
    Route::post('/auth/logout', [AuthController::class, 'logout']);
    Route::get('/auth/me', function (Request $request) {
        $user = $request->user();
        return [
            'id' => $user->id,
            'name' => $user->name,
            'username' => $user->username,
            'email' => $user->email,
            'rol' => $user->rol,
        ];
    });

    // Catálogo de productos. Lectura abierta a cualquier rol; la gestión del
    // catálogo (precios/stock) y su eliminación son acciones de Administrador.
    Route::get('/productos', [ProductoController::class, 'index']);
    Route::get('/productos/{id}', [ProductoController::class, 'show']);
    Route::post('/productos', [ProductoController::class, 'store'])->middleware('rol:Administrador');
    Route::put('/productos/{id}', [ProductoController::class, 'update'])->middleware('rol:Administrador');
    Route::delete('/productos/{id}', [ProductoController::class, 'destroy'])->middleware('rol:Administrador');

    // Top deudores con ganancia (consumido por el Tablero de control).
    // Debe ir ANTES de /clientes/{id} para que no se interprete "top-deudores" como un id.
    Route::get('/clientes/top-deudores', [GananciaController::class, 'topDeudores']);

    // Reporte de ganancia (sección Ganancia del módulo Reportes).
    Route::get('/reportes/ganancia', [GananciaController::class, 'reporte']);

    // Estadísticas del inventario (top vendidos, ABC, días sin venta).
    Route::get('/reportes/inventario', [InventarioController::class, 'estadisticas']);

    // Clientes
    Route::get('/clientes', [ClienteController::class, 'index']);
    Route::post('/clientes', [ClienteController::class, 'store']);
    Route::get('/clientes/{id}', [ClienteController::class, 'show']);
    // Derecho de acceso del titular (Habeas Data, auditoría 3.1). Export de datos
    // personales descifrados → restringido a Administrador.
    Route::get('/clientes/{id}/datos-personales', [ClienteController::class, 'datosPersonales'])->middleware('rol:Administrador');
    Route::put('/clientes/{id}', [ClienteController::class, 'update']);
    // Supresión: acción sensible → solo Administrador.
    Route::delete('/clientes/{id}', [ClienteController::class, 'destroy'])->middleware('rol:Administrador');

    // Ventas a crédito
    Route::get('/ventas', [VentaController::class, 'index']);
    Route::post('/ventas', [VentaController::class, 'store']);
    Route::get('/ventas/{id}', [VentaController::class, 'show']);
    Route::put('/ventas/{id}', [VentaController::class, 'update']);
    Route::delete('/ventas/{id}', [VentaController::class, 'destroy']);

    //Ruta de cobro
    Route::get('/rutas', [RutaController::class, 'index']);

    // Abonos (siempre en el contexto de una venta)
    Route::post('/ventas/{venta}/abonos', [AbonoController::class, 'store']);
    Route::delete('/ventas/{venta}/abonos/{abono}', [AbonoController::class, 'destroy']);

    // Factura: idempotente. Útil para ventas legacy que no la tenían al crearse.
    Route::post('/ventas/{venta}/factura/emitir', [FacturaController::class, 'emitir']);

    // Configuración del sistema (tasa interés, % cupo, usura…) — solo Administrador,
    // porque cambia parámetros legales/financieros sensibles (auditoría 2.1 / 3.2).
    Route::get('/configuracion', [ConfiguracionController::class, 'index']);
    Route::put('/configuracion', [ConfiguracionController::class, 'update'])->middleware('rol:Administrador');

    // Calculadora de cupo preaprobado (no persiste; preview en vivo desde el front).
    Route::post('/cupo/calcular', [CupoController::class, 'calcular']);

    // Preview del plan de cuotas (no persiste; el front lo muestra mientras digita).
    Route::post('/cuotas/preview', [CuotasController::class, 'preview']);

    // Administración de usuarios del sistema — solo Administrador (auditoría 2.1).
    Route::middleware('rol:Administrador')->group(function () {
        Route::get('/usuarios', [AdminUserController::class, 'index']);
        Route::post('/usuarios', [AdminUserController::class, 'store']);
        Route::get('/usuarios/{id}', [AdminUserController::class, 'show']);
        Route::put('/usuarios/{id}', [AdminUserController::class, 'update']);
        Route::delete('/usuarios/{id}', [AdminUserController::class, 'destroy']);
    });
});
