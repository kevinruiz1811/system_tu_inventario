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

// Auditoría 1.5: reconciliación periódica de la cartera. Con --corregir repara
// monto_pagado desfasado y recalcula el estado de las cuotas (marca "atrasada" las
// vencidas sin pago), evitando que el estado persistido quede desactualizado.
Schedule::command('cartera:reconciliar --corregir')->weeklyOn(1, '03:00');
