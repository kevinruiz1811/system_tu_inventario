<?php

namespace App\Http\Controllers;

use App\Models\Abono;
use App\Models\Venta;
use Illuminate\Http\Request;

class AbonoController extends Controller
{
    public function store(Request $request, $ventaId)
    {
        $venta = Venta::findOrFail($ventaId);

        $data = $request->validate([
            'fecha' => 'required|date',
            'monto' => 'required|numeric|min:0.01',
        ]);

        $saldo = (float) $venta->saldo;
        if ((float) $data['monto'] > $saldo + 1e-9) {
            return response()->json([
                'message' => "El abono supera el saldo pendiente ({$saldo}).",
                'errors' => ['monto' => ['El abono no puede ser mayor que el saldo.']],
            ], 422);
        }

        $abono = $venta->abonos()->create($data);

        return response()->json([
            'abono' => $abono,
            'venta' => $venta->fresh(),
        ], 201);
    }

    public function destroy($ventaId, $abonoId)
    {
        $abono = Abono::where('venta_id', $ventaId)->where('id', $abonoId)->firstOrFail();
        $abono->delete();

        return Venta::findOrFail($ventaId);
    }
}
