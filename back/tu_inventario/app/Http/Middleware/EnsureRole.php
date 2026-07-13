<?php

declare(strict_types=1);

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Control de acceso por rol (auditoría 2.1 / 3.1).
 *
 * Uso en rutas:  ->middleware('rol:Administrador')
 * Acepta varios roles:  ->middleware('rol:Administrador,Supervisor')
 *
 * El rol se lee de users.rol. Se aplica DESPUÉS de auth:sanctum.
 */
final class EnsureRole
{
    public function handle(Request $request, Closure $next, string ...$roles): Response
    {
        $user = $request->user();

        if ($user === null) {
            return response()->json(['message' => 'No autenticado.'], 401);
        }

        if (!empty($roles) && !in_array((string) $user->rol, $roles, true)) {
            return response()->json([
                'message' => 'No tienes permisos para esta acción. Rol requerido: ' . implode(' o ', $roles) . '.',
            ], 403);
        }

        return $next($request);
    }
}
