<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('clientes', function (Blueprint $table) {
            // Ingreso reportado por el cliente. Base para calcular cupo preaprobado.
            // Nullable: clientes legacy no lo tienen.
            $table->decimal('ingreso_base', 12, 2)->nullable()->after('cupo_credito');

            // Persona de referencia: una sola, requerida al crear (vía validación de API).
            // Si en el futuro se necesitan varias, se promueve a tabla `cliente_referencias`.
            $table->string('referencia_nombre')->nullable()->after('ingreso_base');
            $table->string('referencia_telefono', 50)->nullable()->after('referencia_nombre');
            $table->string('referencia_relacion', 50)->nullable()->after('referencia_telefono');
        });
    }

    public function down(): void
    {
        Schema::table('clientes', function (Blueprint $table) {
            $table->dropColumn([
                'ingreso_base',
                'referencia_nombre',
                'referencia_telefono',
                'referencia_relacion',
            ]);
        });
    }
};
