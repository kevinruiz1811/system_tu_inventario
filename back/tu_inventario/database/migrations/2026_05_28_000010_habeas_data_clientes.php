<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Cumplimiento Ley 1581/2012 (Habeas Data) — auditoría 3.1:
 *   - Consentimiento del titular (autorización de tratamiento con fecha/hora).
 *   - Autorización del tercero de referencia.
 *   - Cifrado en reposo de datos sensibles (cédula, teléfono, dirección, ingresos
 *     y datos del tercero). Las columnas pasan a TEXT para alojar el texto cifrado.
 *   - Índice ciego (documento_hash) para mantener unicidad y búsqueda sin
 *     exponer la cédula en claro.
 */
return new class extends Migration
{
    public function up(): void
    {
        // 1) Quitar la unicidad de documento (pasa al índice ciego documento_hash).
        Schema::table('clientes', function (Blueprint $table) {
            $table->dropUnique('clientes_documento_unique');
        });

        // 2) Columnas de consentimiento + índice ciego.
        Schema::table('clientes', function (Blueprint $table) {
            $table->string('documento_hash', 64)->nullable()->after('documento');
            $table->boolean('autorizacion_datos')->default(false)->after('referencia_relacion');
            $table->timestamp('autorizacion_datos_at')->nullable()->after('autorizacion_datos');
            $table->boolean('referencia_autoriza')->default(false)->after('autorizacion_datos_at');
            $table->unique('documento_hash');
        });

        // 3) Ampliar a TEXT las columnas que se cifrarán (el cifrado de Laravel
        //    produce cadenas largas que no caben en varchar(50/255), y los campos
        //    numéricos no pueden seguir siendo decimal).
        Schema::table('clientes', function (Blueprint $table) {
            $table->text('documento')->change();
            $table->text('telefono')->nullable()->change();
            $table->text('direccion')->nullable()->change();
            $table->text('ingreso_base')->nullable()->change();
            $table->text('obligaciones_mensuales')->nullable()->change();
            $table->text('referencia_nombre')->nullable()->change();
            $table->text('referencia_telefono')->nullable()->change();
        });
    }

    public function down(): void
    {
        Schema::table('clientes', function (Blueprint $table) {
            $table->dropUnique(['documento_hash']);
            $table->dropColumn(['documento_hash', 'autorizacion_datos', 'autorizacion_datos_at', 'referencia_autoriza']);
        });
    }
};
