<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('cuotas', function (Blueprint $table) {
            $table->id();
            $table->foreignId('venta_id')->constrained('ventas')->cascadeOnDelete();
            $table->unsignedSmallInteger('numero');
            $table->date('fecha_vencimiento');
            $table->decimal('monto_capital', 12, 2);
            $table->decimal('monto_interes', 12, 2);
            // Denormalizado: capital + interes. Calculado por FinanciamientoService.
            $table->decimal('monto_total', 12, 2);
            // Denormalizado: suma de abono_aplicaciones.monto_aplicado para esta cuota.
            // Mantenido por FinanciamientoService::aplicarAbono.
            $table->decimal('monto_pagado', 12, 2)->default(0);
            // pendiente | parcial | atrasada | pagada
            $table->string('estado', 20)->default('pendiente');
            $table->timestamp('pagada_at')->nullable();
            $table->timestamps();

            $table->unique(['venta_id', 'numero']);
            $table->index(['fecha_vencimiento', 'estado']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('cuotas');
    }
};
