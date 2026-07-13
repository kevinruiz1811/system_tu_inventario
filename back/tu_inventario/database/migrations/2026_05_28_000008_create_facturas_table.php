<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('facturas', function (Blueprint $table) {
            $table->id();
            // 1:1 con venta — la unicidad evita doble emisión por race condition.
            $table->foreignId('venta_id')->unique()->constrained('ventas')->cascadeOnDelete();
            // Formato: FAC-2026-00001 (configurable vía 'factura_prefijo').
            $table->string('numero_consecutivo', 30)->unique();
            $table->timestamp('emitida_at');
            $table->timestamps();

            $table->index('numero_consecutivo');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('facturas');
    }
};
