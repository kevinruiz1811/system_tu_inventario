<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;

use App\Models\Cliente;

class RutaController extends Controller
{
    public function index()
    {
        $clientes = Cliente::with(['ventas.abonos'])->get();

        $data = $clientes->map(function ($cliente) {

            $deudaTotal = 0;
            $ventasPendientes = 0;

            foreach ($cliente->ventas as $venta) {

                $saldo = (float) $venta->saldo;

                if ($saldo > 0) {
                    $deudaTotal += $saldo;
                    $ventasPendientes++;
                }
            }

            return [
                'id' => $cliente->id,
                'nombre' => $cliente->nombre,
                'telefono' => $cliente->telefono,
                'direccion' => $cliente->direccion,

                'deuda_total' => round($deudaTotal, 2),
                'ventas_pendientes' => $ventasPendientes,

                // Para cuando agregues geolocalización
                'latitud' => $cliente->latitud,
                'longitud' => $cliente->longitud,
            ];
        })
        ->filter(fn ($cliente) => $cliente['deuda_total'] > 0)
        ->values();

        return response()->json($data);
    }
}
