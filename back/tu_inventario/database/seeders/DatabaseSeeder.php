<?php

namespace Database\Seeders;

use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;

class DatabaseSeeder extends Seeder
{
    /**
     * Seed the application's database.
     */
    public function run(): void
    {
        $user = User::query()->firstOrCreate(
            ['email' => 'admin@surtihogar.local'],
            [
                'name' => 'admin',
                'password' => Hash::make('admin'),
            ]
        );

        // Asegura que el usuario admin tenga los campos nuevos (username, rol)
        // aunque la fila ya existiera de un seed anterior.
        $dirty = false;
        if (empty($user->username)) {
            $user->username = 'admin';
            $dirty = true;
        }
        if (empty($user->rol)) {
            $user->rol = 'Administrador';
            $dirty = true;
        }
        if ($dirty) {
            $user->save();
        }
    }
}
