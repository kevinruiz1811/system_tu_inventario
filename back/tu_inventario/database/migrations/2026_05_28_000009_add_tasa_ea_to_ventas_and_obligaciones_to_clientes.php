<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('ventas', function (Blueprint $table) {
            // Snapshot de la tasa pactada, en EFECTIVA ANUAL (unidad legal en Colombia).
            // tasa_interes_mensual pasa a guardar la efectiva MENSUAL derivada de esta.
            $table->decimal('tasa_interes_ea', 6, 4)->nullable()->after('numero_cuotas');
        });

        Schema::table('clientes', function (Blueprint $table) {
            // Obligaciones mensuales que el cliente ya paga en otras deudas.
            // Se restan de su capacidad de pago al calcular el cupo.
            $table->decimal('obligaciones_mensuales', 12, 2)->default(0)->after('ingreso_base');
        });
    }

    public function down(): void
    {
        Schema::table('ventas', function (Blueprint $table) {
            $table->dropColumn('tasa_interes_ea');
        });
        Schema::table('clientes', function (Blueprint $table) {
            $table->dropColumn('obligaciones_mensuales');
        });
    }
};
