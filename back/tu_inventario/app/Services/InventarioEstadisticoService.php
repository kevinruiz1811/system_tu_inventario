<?php

declare(strict_types=1);

namespace App\Services;

use App\Models\Producto;
use App\Models\VentaItem;
use Carbon\Carbon;
use Illuminate\Support\Facades\DB;

/**
 * Métricas estadísticas del inventario: top vendidos, rotación, ABC y días sin venta.
 *
 * Diseño:
 *   - Una sola query JOIN por métrica (no N+1).
 *   - ABC sigue la ley de Pareto: A ≤ 80%, B ≤ 95%, C resto.
 *   - "Días sin venta" usa la fecha de la venta (no la creación), porque puede
 *     haber asincronía entre vender y registrar.
 *   - Defensivo contra productos con precio o cantidad en 0.
 */
final class InventarioEstadisticoService
{
    private const STOCK_MINIMO_FALLBACK = 5;

    /**
     * @return array{
     *   resumen: array<string, mixed>,
     *   top_vendidos: list<array<string, mixed>>,
     *   productos_lentos: list<array<string, mixed>>,
     *   clase_abc: array{a: int, b: int, c: int, sin_ventas: int},
     *   abc_detalle: list<array<string, mixed>>
     * }
     */
    public function estadisticas(int $diasSinVenta = 60, int $limitTop = 10, int $limitLentos = 10): array
    {
        $ventasPorProducto = $this->agregarVentasPorProducto();

        return [
            'resumen' => $this->resumen(),
            'top_vendidos' => $this->topVendidos($ventasPorProducto, $limitTop),
            'productos_lentos' => $this->productosLentos($diasSinVenta, $limitLentos),
            'clase_abc' => $this->resumenClaseAbc($ventasPorProducto),
            'abc_detalle' => $this->detalleAbc($ventasPorProducto),
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public function resumen(): array
    {
        $productos = Producto::query()->get(['id', 'cantidad', 'precio', 'stock_minimo']);

        $totalReferencias = $productos->count();
        $totalUnidades = (int) $productos->sum('cantidad');
        $valoracion = $productos->reduce(
            fn ($acc, $p) => $acc + (float) $p->cantidad * (float) $p->precio,
            0.0,
        );
        $agotados = $productos->filter(fn ($p) => (int) $p->cantidad === 0)->count();
        $stockBajo = $productos->filter(function ($p) {
            $cant = (int) $p->cantidad;
            $min = (int) $p->stock_minimo ?: self::STOCK_MINIMO_FALLBACK;
            return $cant > 0 && $cant <= $min;
        })->count();

        return [
            'total_referencias' => $totalReferencias,
            'total_unidades' => $totalUnidades,
            'valoracion_inventario' => round($valoracion, 2),
            'agotados' => $agotados,
            'stock_bajo' => $stockBajo,
        ];
    }

    /**
     * Productos rankeados por unidades vendidas (ya agregadas).
     *
     * @param  array<int, array{nombre: string, codigo: string|null, categoria: string|null, unidades: int, valor: float}>  $ventasPorProducto
     * @return list<array<string, mixed>>
     */
    private function topVendidos(array $ventasPorProducto, int $limit): array
    {
        $items = [];
        foreach ($ventasPorProducto as $productoId => $datos) {
            $items[] = [
                'producto_id' => $productoId,
                'nombre' => $datos['nombre'],
                'codigo' => $datos['codigo'],
                'categoria' => $datos['categoria'],
                'unidades_vendidas' => $datos['unidades'],
                'valor_vendido' => round($datos['valor'], 2),
            ];
        }
        usort($items, fn ($a, $b) => $b['unidades_vendidas'] <=> $a['unidades_vendidas']);
        return array_slice($items, 0, $limit);
    }

    /**
     * Productos sin venta en los últimos N días (o que nunca se vendieron).
     *
     * @return list<array<string, mixed>>
     */
    private function productosLentos(int $diasSinVenta, int $limit): array
    {
        // Última fecha de venta por producto (vía venta_items.producto_id → ventas.fecha).
        $ultimasVentas = DB::table('venta_items')
            ->join('ventas', 'venta_items.venta_id', '=', 'ventas.id')
            ->whereNotNull('venta_items.producto_id')
            ->select('venta_items.producto_id', DB::raw('MAX(ventas.fecha) as ultima_venta'))
            ->groupBy('venta_items.producto_id')
            ->pluck('ultima_venta', 'producto_id');

        $productos = Producto::query()->get(['id', 'nombre', 'codigo', 'categoria', 'cantidad']);
        $hoy = Carbon::now();
        $items = [];

        foreach ($productos as $p) {
            $ultimaStr = $ultimasVentas[$p->id] ?? null;
            $dias = $ultimaStr === null
                ? null
                : (int) Carbon::parse($ultimaStr)->diffInDays($hoy, false);

            $sinVenta = $ultimaStr === null;
            $excede = $dias !== null && $dias >= $diasSinVenta;

            if ($sinVenta || $excede) {
                $items[] = [
                    'producto_id' => $p->id,
                    'nombre' => $p->nombre,
                    'codigo' => $p->codigo,
                    'categoria' => $p->categoria,
                    'cantidad_en_stock' => (int) $p->cantidad,
                    'ultima_venta' => $ultimaStr,
                    'dias_sin_venta' => $dias,
                    'nunca_vendido' => $sinVenta,
                ];
            }
        }

        // Primero los que nunca se vendieron, luego los de más días sin moverse.
        usort($items, function ($a, $b) {
            if ($a['nunca_vendido'] !== $b['nunca_vendido']) {
                return $a['nunca_vendido'] ? -1 : 1;
            }
            return ($b['dias_sin_venta'] ?? 0) <=> ($a['dias_sin_venta'] ?? 0);
        });

        return array_slice($items, 0, $limit);
    }

    /**
     * Conteo de productos en cada clase ABC + cantidad sin ventas.
     *
     * @param  array<int, array{nombre: string, codigo: string|null, categoria: string|null, unidades: int, valor: float}>  $ventasPorProducto
     * @return array{a: int, b: int, c: int, sin_ventas: int}
     */
    private function resumenClaseAbc(array $ventasPorProducto): array
    {
        $detalle = $this->detalleAbc($ventasPorProducto);
        $totalProductos = Producto::query()->count();

        $cuentas = ['a' => 0, 'b' => 0, 'c' => 0];
        foreach ($detalle as $d) {
            $cuentas[strtolower($d['clase'])]++;
        }
        $cuentas['sin_ventas'] = max(0, $totalProductos - count($detalle));
        return $cuentas;
    }

    /**
     * Análisis ABC: ordena productos por valor vendido descendente, calcula
     * % acumulado y clasifica.
     *   A: hasta 80% del valor acumulado
     *   B: 80% - 95%
     *   C: 95% - 100%
     *
     * @param  array<int, array{nombre: string, codigo: string|null, categoria: string|null, unidades: int, valor: float}>  $ventasPorProducto
     * @return list<array<string, mixed>>
     */
    private function detalleAbc(array $ventasPorProducto): array
    {
        $items = [];
        $valorTotal = 0.0;
        foreach ($ventasPorProducto as $productoId => $datos) {
            $items[] = [
                'producto_id' => $productoId,
                'nombre' => $datos['nombre'],
                'codigo' => $datos['codigo'],
                'unidades_vendidas' => $datos['unidades'],
                'valor_vendido' => round($datos['valor'], 2),
            ];
            $valorTotal += $datos['valor'];
        }
        if ($valorTotal <= 0) {
            return [];
        }

        usort($items, fn ($a, $b) => $b['valor_vendido'] <=> $a['valor_vendido']);

        $acumulado = 0.0;
        foreach ($items as &$item) {
            $acumulado += $item['valor_vendido'];
            $pct = ($acumulado / $valorTotal) * 100;
            $item['porcentaje_acumulado'] = round($pct, 2);
            $item['clase'] = match (true) {
                $pct <= 80 => 'A',
                $pct <= 95 => 'B',
                default => 'C',
            };
        }
        return $items;
    }

    /**
     * Agrega ventas por producto en una sola query JOIN.
     * Esta es la "fuente de verdad" para top vendidos y ABC.
     *
     * @return array<int, array{nombre: string, codigo: string|null, categoria: string|null, unidades: int, valor: float}>
     */
    private function agregarVentasPorProducto(): array
    {
        $rows = DB::table('venta_items')
            ->join('productos', 'venta_items.producto_id', '=', 'productos.id')
            ->whereNotNull('venta_items.producto_id')
            ->select([
                'venta_items.producto_id',
                'productos.nombre',
                'productos.codigo',
                'productos.categoria',
                DB::raw('SUM(venta_items.cantidad) as total_unidades'),
                DB::raw('SUM(venta_items.subtotal) as total_valor'),
            ])
            ->groupBy('venta_items.producto_id', 'productos.nombre', 'productos.codigo', 'productos.categoria')
            ->get();

        $agregado = [];
        foreach ($rows as $row) {
            $agregado[(int) $row->producto_id] = [
                'nombre' => $row->nombre,
                'codigo' => $row->codigo,
                'categoria' => $row->categoria,
                'unidades' => (int) $row->total_unidades,
                'valor' => (float) $row->total_valor,
            ];
        }
        return $agregado;
    }
}
