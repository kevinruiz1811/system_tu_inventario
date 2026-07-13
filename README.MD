# TuInventario — SurtiHogar

Sistema de gestión de **inventario y ventas a crédito** para un microcomercio de ropa.
Modela el crédito con **amortización francesa**, valida el **techo legal de usura** y
dimensiona el cupo del cliente por **capacidad de pago**.

> ⚠️ Los documentos que genera son **comprobantes internos de venta**, no facturas
> electrónicas DIAN. Ver `front/src/components/legal/LegalDocs.jsx`.

---

## Stack

| Capa | Tecnología |
|------|------------|
| Backend / API | Laravel 12 · PHP 8.2 · Laravel Sanctum (auth por token) |
| Frontend | React 19 · Vite · Material UI · Recharts |
| Base de datos | MySQL (prod) / SQLite (dev) |
| Pruebas | PHPUnit (30 pruebas unitarias) |
| Despliegue | Railway (backend + BD) · Vercel (frontend) |

Estructura del repositorio:

```
system_tu_inventario/
├── back/tu_inventario/   # API Laravel
├── front/                # SPA React + Vite
└── entregable_pitch/     # Material del video pitch (docx, pptx, figuras)
```

---

## Arranque local

### Backend (`back/tu_inventario`)

```bash
cd back/tu_inventario
composer install
copy .env.example .env          # Windows  (cp en Linux/Mac)
php artisan key:generate
# Base de datos SQLite por defecto:
New-Item -ItemType File database/database.sqlite   # Windows
# touch database/database.sqlite                    # Linux/Mac

php artisan migrate --seed --force                  # crea admin + configuración
php artisan db:seed --class=DemoHistoricoSeeder --force   # datos demo (opcional)
php artisan serve                                   # http://127.0.0.1:8000
```

### Frontend (`front`)

```bash
cd front
npm install
# .env.local  →  VITE_API_URL=http://localhost:8000/api
npm run dev                                         # http://localhost:5173
```

### Credenciales de acceso

```
Usuario:     AdminSurtiHogar
Contraseña:  TuInvAdminSurt#2208
```

---

## Variables de entorno (backend `.env`)

| Variable | Descripción |
|----------|-------------|
| `APP_KEY` | Clave de cifrado de Laravel. **Requerida** (cifra los datos personales en reposo). |
| `APP_TIMEZONE` | `America/Bogota` (hora Colombia). |
| `DB_CONNECTION` | `sqlite` (dev) o `mysql` (prod). |
| `SANCTUM_*` | Configuración de tokens. |

El frontend usa `VITE_API_URL` (URL base de la API, sin slash final).

---

## Comandos útiles (artisan)

| Comando | Qué hace |
|---------|----------|
| `php artisan migrate --seed --force` | Migra y siembra admin + configuración |
| `php artisan db:seed --class=DemoHistoricoSeeder --force` | Carga datos demo 2025-2026 |
| `php artisan cartera:reconciliar [--corregir]` | Verifica/repara la integridad de la cartera |
| `php artisan usura:verificar` | Verifica que el techo de usura esté vigente |
| `php artisan test --testsuite=Unit` | Corre las pruebas unitarias |

> El techo de usura (`tasa_usura_ea` y `tasa_usura_vigencia`) **debe actualizarse cada
> mes** con la certificación de la Superintendencia Financiera. Si vence, el sistema
> **bloquea las ventas** automáticamente.

---

## Diagrama de despliegue

```
   [ Navegador ]
        │  HTTPS
        ▼
  [ Vercel ]  front (React/Vite)  --VITE_API_URL-->  [ Railway ]  API Laravel
                                                            │
                                                            ▼
                                                     [ Base de datos ]
                                                     (MySQL / Postgres)
```

---

## Cumplimiento y seguridad

- **Habeas Data (Ley 1581/2012):** datos personales sensibles cifrados en reposo;
  consentimiento del titular y del tercero de referencia registrado con fecha/hora;
  política de privacidad y términos accesibles (`/privacidad`, `/terminos`); derecho de
  acceso vía `GET /api/clientes/{id}/datos-personales`.
- **Usura:** validación automática contra el techo certificado; bloqueo si está vencido.
- **Control de acceso por rol:** middleware `rol:` protege configuración y usuarios.
- **Accesibilidad:** se recomienda auditar con axe/Lighthouse antes de release público.

---

## Pruebas

```bash
cd back/tu_inventario
php artisan test --testsuite=Unit     # 30 pruebas, 122 aserciones
```

Cubren: amortización francesa, aplicación FIFO de abonos, cálculo de cupo por valor
presente, interés de mora capado a usura, y consecutivos de comprobante.
