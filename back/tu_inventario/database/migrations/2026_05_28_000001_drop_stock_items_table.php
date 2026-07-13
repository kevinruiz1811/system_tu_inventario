<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::dropIfExists('stock_items');
    }

    /**
     * Reversible: recrea la tabla con su estructura original por si se quiere volver atrás.
     */
    public function down(): void
    {
        Schema::create('stock_items', function (Blueprint $table) {
            $table->id();
            $table->string('nombre');
            $table->string('codigo')->index();
            $table->string('categoria');
            $table->unsignedInteger('cantidad')->default(0);
            $table->decimal('precio', 12, 2)->default(0);
            $table->timestamps();
        });
    }
};
