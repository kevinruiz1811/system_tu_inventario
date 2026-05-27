<?php

namespace App\Http\Controllers;

use App\Models\Producto;
use App\Models\Venta;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class VentaController extends Controller
{
    public function index()
    {
        return Venta::query()->orderByDesc('id')->get();
    }

    public function store(Request $request)
    {
        $data = $request->validate([
            'cliente_id' => 'required|integer|exists:clientes,id',
            'descripcion' => 'nullable|string',
            'valor_total' => 'nullable|numeric|min:0',
            'fecha' => 'required|date',
            'abono_inicial' => 'nullable|numeric|min:0',
            'items' => 'nullable|array',
            'items.*.producto_id' => 'nullable|integer|exists:productos,id',
            'items.*.nombre' => 'required_with:items|string|max:255',
            'items.*.cantidad' => 'required_with:items|integer|min:1',
            'items.*.precio_unitario' => 'required_with:items|numeric|min:0',
        ]);

        $items = $data['items'] ?? [];
        $tieneItems = !empty($items);

        // Si hay items, el total se calcula desde ellos (no se confía en el front).
        $valorTotal = $tieneItems
            ? array_reduce(
                $items,
                fn ($s, $it) => $s + (int) $it['cantidad'] * (float) $it['precio_unitario'],
                0.0,
            )
            : (float) ($data['valor_total'] ?? 0);

        if ($valorTotal <= 0) {
            return response()->json([
                'message' => 'El valor total debe ser mayor que cero.',
                'errors' => ['valor_total' => ['El valor total debe ser mayor que cero.']],
            ], 422);
        }

        $abonoInicial = (float) ($data['abono_inicial'] ?? 0);
        if ($abonoInicial > $valorTotal) {
            return response()->json([
                'message' => 'El abono inicial no puede ser mayor que el valor total.',
                'errors' => ['abono_inicial' => ['El abono inicial no puede ser mayor que el valor total.']],
            ], 422);
        }

        // Validar stock disponible ANTES de crear nada.
        if ($tieneItems) {
            $faltantes = [];
            // Sumar cantidades por producto por si el mismo producto aparece dos veces.
            $necesidades = [];
            foreach ($items as $it) {
                if (!empty($it['producto_id'])) {
                    $pid = (int) $it['producto_id'];
                    $necesidades[$pid] = ($necesidades[$pid] ?? 0) + (int) $it['cantidad'];
                }
            }
            foreach ($necesidades as $pid => $necesita) {
                $p = Producto::find($pid);
                if (!$p) {
                    $faltantes[] = "Producto #{$pid} no existe.";
                    continue;
                }
                if ((int) $p->cantidad < $necesita) {
                    $faltantes[] = "Stock insuficiente para «{$p->nombre}»: hay {$p->cantidad}, se requieren {$necesita}.";
                }
            }
            if (!empty($faltantes)) {
                return response()->json([
                    'message' => $faltantes[0],
                    'errors' => ['items' => $faltantes],
                ], 422);
            }
        }

        // Descripción derivada de los items si no viene explícita.
        $descripcion = $data['descripcion'] ?? null;
        if (empty($descripcion) && $tieneItems) {
            $descripcion = collect($items)->map(function ($it) {
                $cant = (int) $it['cantidad'];
                $nombre = $it['nombre'] ?? 'ítem';
                return $cant > 1 ? "{$cant}× {$nombre}" : $nombre;
            })->implode(', ');
        }
        if (empty($descripcion)) {
            $descripcion = '(sin descripción)';
        }

        $venta = DB::transaction(function () use ($data, $items, $tieneItems, $valorTotal, $abonoInicial, $descripcion) {
            $venta = Venta::create([
                'cliente_id' => $data['cliente_id'],
                'descripcion' => $descripcion,
                'valor_total' => $valorTotal,
                'fecha' => $data['fecha'],
            ]);

            if ($tieneItems) {
                foreach ($items as $it) {
                    $cantidad = (int) $it['cantidad'];
                    $precio = (float) $it['precio_unitario'];
                    $venta->items()->create([
                        'producto_id' => $it['producto_id'] ?? null,
                        'nombre' => $it['nombre'],
                        'cantidad' => $cantidad,
                        'precio_unitario' => $precio,
                        'subtotal' => $cantidad * $precio,
                    ]);
                    // Descontar stock para items con producto vinculado.
                    if (!empty($it['producto_id'])) {
                        Producto::where('id', $it['producto_id'])->decrement('cantidad', $cantidad);
                    }
                }
            }

            if ($abonoInicial > 0) {
                $venta->abonos()->create([
                    'fecha' => $data['fecha'],
                    'monto' => $abonoInicial,
                ]);
            }

            return $venta->fresh();
        });

        return response()->json($venta, 201);
    }

    public function show($id)
    {
        return Venta::findOrFail($id);
    }

    public function update(Request $request, $id)
    {
        $venta = Venta::with('items')->findOrFail($id);
        $hasItems = $venta->items->count() > 0;

        $rules = [
            'cliente_id' => 'required|integer|exists:clientes,id',
            'descripcion' => 'nullable|string',
            'fecha' => 'required|date',
        ];
        if (!$hasItems) {
            // Solo se puede modificar valor_total si la venta no tiene items
            // (las que sí tienen items derivan el total de ellos).
            $rules['valor_total'] = 'required|numeric|min:0.01';
        }
        $data = $request->validate($rules);

        if ($hasItems) {
            unset($data['valor_total']);
        } else {
            $pagado = (float) $venta->abonos()->sum('monto');
            if ((float) $data['valor_total'] + 1e-9 < $pagado) {
                return response()->json([
                    'message' => "El valor total no puede ser menor que lo ya abonado ({$pagado}).",
                    'errors' => ['valor_total' => ['Existen abonos por un valor mayor al nuevo total.']],
                ], 422);
            }
        }

        $venta->update($data);

        return $venta->fresh();
    }

    public function destroy($id)
    {
        $venta = Venta::with('items')->findOrFail($id);

        DB::transaction(function () use ($venta) {
            // Devolver el stock antes de borrar (CASCADE elimina items y abonos).
            foreach ($venta->items as $it) {
                if ($it->producto_id) {
                    Producto::where('id', $it->producto_id)->increment('cantidad', $it->cantidad);
                }
            }
            $venta->delete();
        });

        return response()->json(['ok' => true]);
    }
}
