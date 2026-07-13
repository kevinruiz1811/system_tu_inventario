<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('ventas', function (Blueprint $table) {
            // Quién registró la venta. Nullable: ventas viejas no lo tienen,
            // y si se borra el usuario no queremos perder la venta (SET NULL).
            $table->foreignId('user_id')
                ->nullable()
                ->after('cliente_id')
                ->constrained('users')
                ->nullOnDelete();
        });

        Schema::table('abonos', function (Blueprint $table) {
            $table->foreignId('user_id')
                ->nullable()
                ->after('venta_id')
                ->constrained('users')
                ->nullOnDelete();
        });
    }

    public function down(): void
    {
        Schema::table('ventas', function (Blueprint $table) {
            $table->dropConstrainedForeignId('user_id');
        });
        Schema::table('abonos', function (Blueprint $table) {
            $table->dropConstrainedForeignId('user_id');
        });
    }
};
