<?php

use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

// Auditoría 3.2: recordatorio mensual para actualizar el techo de usura.
// El día 1 de cada mes alerta si la vigencia está vencida (las ventas se
// bloquean automáticamente mientras no se actualice).
Schedule::command('usura:verificar')->monthlyOn(1, '08:00');

// Auditoría 1.5: verificación periódica de integridad de la cartera.
Schedule::command('cartera:reconciliar')->weeklyOn(1, '03:00');
