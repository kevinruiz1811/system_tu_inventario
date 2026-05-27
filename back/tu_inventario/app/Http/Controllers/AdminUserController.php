<?php

namespace App\Http\Controllers;

use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;

class AdminUserController extends Controller
{
    public function index()
    {
        return User::query()
            ->orderByDesc('id')
            ->get(['id', 'name', 'username', 'email', 'rol', 'telefono', 'created_at', 'updated_at']);
    }

    public function store(Request $request)
    {
        $data = $request->validate([
            'nombre' => 'required|string|max:255',
            'usuario_login' => 'required|string|max:255|unique:users,username',
            'correo' => 'required|email|max:255|unique:users,email',
            'rol' => 'required|string|max:50',
            'telefono' => 'nullable|string|max:50',
            'password' => 'nullable|string|min:4',
        ]);

        $user = User::create([
            'name' => $data['nombre'],
            'username' => $data['usuario_login'],
            'email' => $data['correo'],
            'rol' => $data['rol'],
            'telefono' => $data['telefono'] ?? null,
            'password' => Hash::make($data['password'] ?? Str::random(12)),
        ]);

        return response()->json($this->present($user), 201);
    }

    public function show($id)
    {
        return $this->present(User::findOrFail($id));
    }

    public function update(Request $request, $id)
    {
        $user = User::findOrFail($id);

        $data = $request->validate([
            'nombre' => 'required|string|max:255',
            'usuario_login' => 'required|string|max:255|unique:users,username,' . $user->id,
            'correo' => 'required|email|max:255|unique:users,email,' . $user->id,
            'rol' => 'required|string|max:50',
            'telefono' => 'nullable|string|max:50',
            'password' => 'nullable|string|min:4',
        ]);

        $user->name = $data['nombre'];
        $user->username = $data['usuario_login'];
        $user->email = $data['correo'];
        $user->rol = $data['rol'];
        $user->telefono = $data['telefono'] ?? null;
        if (!empty($data['password'])) {
            $user->password = Hash::make($data['password']);
        }
        $user->save();

        return $this->present($user->fresh());
    }

    public function destroy($id)
    {
        return User::destroy($id);
    }

    /**
     * Devuelve el usuario en el shape que espera el front (Users.jsx).
     */
    private function present(User $user): array
    {
        return [
            'id' => $user->id,
            'nombre' => $user->name,
            'usuario_login' => $user->username,
            'correo' => $user->email,
            'rol' => $user->rol,
            'telefono' => $user->telefono,
        ];
    }
}
