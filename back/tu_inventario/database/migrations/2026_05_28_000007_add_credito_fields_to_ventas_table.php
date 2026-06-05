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
            // Nullable: ventas creadas antes de Fase 3 no tienen plan de cuotas;
            // el accessor saldo y el front detectan ese caso y caen al modelo legacy.
            $table->unsignedSmallInteger('numero_cuotas')->nullable()->after('fecha');

            // Snapshot de la tasa al crear la venta. Si el admin cambia la tasa global
            // después, las ventas previas conservan la tasa original que pagó el cliente.
            // 5,4 cubre tasas mensuales hasta 9.9999% que es más que suficiente.
            $table->decimal('tasa_interes_mensual', 5, 4)->nullable()->after('numero_cuotas');

            // Suma de monto_interes de todas las cuotas. Útil para reportes y para que el
            // front no tenga que sumar las cuotas para mostrar "interés total" o "ganancia".
            $table->decimal('monto_interes_total', 12, 2)->default(0)->after('tasa_interes_mensual');
        });
    }

    public function down(): void
    {
        Schema::table('ventas', function (Blueprint $table) {
            $table->dropColumn(['numero_cuotas', 'tasa_interes_mensual', 'monto_interes_total']);
        });
    }
};
