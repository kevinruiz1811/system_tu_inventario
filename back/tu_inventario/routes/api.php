<?php

use App\Http\Controllers\AbonoController;
use App\Http\Controllers\AdminUserController;
use App\Http\Controllers\AuthController;
use App\Http\Controllers\ClienteController;
use App\Http\Controllers\HealthController;
use App\Http\Controllers\ProductoController;
use App\Http\Controllers\StockItemController;
use App\Http\Controllers\VentaController;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;
use App\Http\Controllers\RutaController;

// Health check público (sin auth) para monitoreo y diagnóstico en prod.
Route::get('/health', [HealthController::class, 'index']);

Route::post('/login', [AuthController::class, 'login']);
Route::get('/rutas', [RutaController::class, 'index']);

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

    // Catálogo de productos
    Route::get('/productos', [ProductoController::class, 'index']);
    Route::post('/productos', [ProductoController::class, 'store']);
    Route::get('/productos/{id}', [ProductoController::class, 'show']);
    Route::put('/productos/{id}', [ProductoController::class, 'update']);
    Route::delete('/productos/{id}', [ProductoController::class, 'destroy']);

    // Existencias (Stock.jsx → stock_data)
    Route::get('/stock', [StockItemController::class, 'index']);
    Route::post('/stock', [StockItemController::class, 'store']);
    Route::get('/stock/{id}', [StockItemController::class, 'show']);
    Route::put('/stock/{id}', [StockItemController::class, 'update']);
    Route::delete('/stock/{id}', [StockItemController::class, 'destroy']);

    // Clientes
    Route::get('/clientes', [ClienteController::class, 'index']);
    Route::post('/clientes', [ClienteController::class, 'store']);
    Route::get('/clientes/{id}', [ClienteController::class, 'show']);
    Route::put('/clientes/{id}', [ClienteController::class, 'update']);
    Route::delete('/clientes/{id}', [ClienteController::class, 'destroy']);

    // Ventas a crédito
    Route::get('/ventas', [VentaController::class, 'index']);
    Route::post('/ventas', [VentaController::class, 'store']);
    Route::get('/ventas/{id}', [VentaController::class, 'show']);
    Route::put('/ventas/{id}', [VentaController::class, 'update']);
    Route::delete('/ventas/{id}', [VentaController::class, 'destroy']);

    //Ruta de cobro
    

    // Abonos (siempre en el contexto de una venta)
    Route::post('/ventas/{venta}/abonos', [AbonoController::class, 'store']);
    Route::delete('/ventas/{venta}/abonos/{abono}', [AbonoController::class, 'destroy']);

    // Administración de usuarios del sistema
    Route::get('/usuarios', [AdminUserController::class, 'index']);
    Route::post('/usuarios', [AdminUserController::class, 'store']);
    Route::get('/usuarios/{id}', [AdminUserController::class, 'show']);
    Route::put('/usuarios/{id}', [AdminUserController::class, 'update']);
    Route::delete('/usuarios/{id}', [AdminUserController::class, 'destroy']);
});
