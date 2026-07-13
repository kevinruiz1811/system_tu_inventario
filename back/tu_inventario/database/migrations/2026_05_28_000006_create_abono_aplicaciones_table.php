<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Tabla M:N que registra cómo se distribuye un abono entre una o más cuotas.
 *
 * Diseño FIFO: cuando llega un abono, el FinanciamientoService crea
 * abono_aplicaciones en orden cronológico de cuotas pendientes hasta
 * agotar el monto del abono.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('abono_aplicaciones', function (Blueprint $table) {
            $table->id();
            $table->foreignId('abono_id')->constrained('abonos')->cascadeOnDelete();
            $table->foreignId('cuota_id')->constrained('cuotas')->cascadeOnDelete();
            $table->decimal('monto_aplicado', 12, 2);
            $table->timestamps();

            $table->index('abono_id');
            $table->index('cuota_id');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('abono_aplicaciones');
    }
};
