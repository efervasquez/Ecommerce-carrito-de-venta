# Ecommerce — Botica la Luz (`Ecommerce-carrito-de-venta`)

Plataforma e-commerce web responsive con catálogo virtualizado, carrito con reserva de stock, automatización OCR de recetas médicas, pasarela de pagos Stripe Sandbox, buzón de despacho logístico, reclamos con logística inversa, contingencia de inventario y reportería de backoffice.

## Estructura principal

- `backend/` — API REST asíncrona en FastAPI (`src/main.py`), workers RabbitMQ (`src/workers/main.py`) y migraciones Alembic (`alembic/versions/`).
- `frontend/` — SPA en React 18 + Vite (`src/App.tsx`), TanStack Query/Virtual (`measureElement`), Zustand, Design System WCAG 2.1 AA con CSS Modules + `tokens.css`, `lucide-react`, fuentes self-hosted (`@fontsource-variable/inter` + `@fontsource/jetbrains-mono`), App Shells (`StorefrontLayout` y `BackofficeLayout` RBAC) y despliegue IIS (`frontend/web.config`).
- `infra/` — Semillas y scripts PowerShell/SQL (`catalogo-seed.json`, `seed-zonas.sql`, `purge-expired-carts.ps1`, `seed-meilisearch.ps1`, `setup-worker-service.ps1`).
- `contratos/`, `informes/`, `HUs/`, `adrs/`, `docs/` — Especificaciones, ADRs (`0001`–`0021`), diseño UX (`docs/ux/`), evaluaciones PM/ARCH, contratos e informes de entrega/veredicto.

## Puesta en marcha local

### 1. Variables de entorno y base de datos
1. Copia `backend/.env.example` a `backend/.env` y configura MySQL (`127.0.0.1:3306`), RabbitMQ (`5672`), `JWT_SECRET` (obligatorio en todos los entornos, mínimo 32 bytes; el arranque falla si falta o usa el valor histórico) y las claves de Stripe en modo test (`STRIPE_*_KEY`). Para probar la confirmación de pago sin pasarela, activa además `SANDBOX_PAGOS=true` (por defecto queda deshabilitada).
2. Ejecuta las migraciones Alembic (`0001` a `0008`):
   ```powershell
   cd backend
   .\.venv\Scripts\alembic.exe upgrade head
   ```

### 2. Backend HTTP y worker
```powershell
cd backend
.\.venv\Scripts\uvicorn.exe src.main:app --reload --port 8000
```
En otra terminal, para iniciar el worker de eventos (`ocr.procesar` / conectividad RabbitMQ):
```powershell
cd backend
.\.venv\Scripts\python.exe -m src.workers.main
```
*(En Windows/IIS 10 se enruta mediante `backend/web.config` con `HttpPlatformHandler` ejecutando `uvicorn src.main:app --port %HTTP_PLATFORM_PORT% --workers 1`.)*

### 3. Frontend
```powershell
cd frontend
npm install
npm run dev
```
Vite levanta en `http://localhost:5173` con proxy `/api` hacia `http://127.0.0.1:8000` (`frontend/vite.config.ts`). Para despliegue estático en Windows/IIS 10 se incluye `frontend/web.config` (SPA fallback, MIME `.woff2`, caché `immutable` y cabeceras CSP/seguridad).

## Pruebas y build

* **Backend:** `cd backend && .\.venv\Scripts\python.exe -m pytest`
* **Frontend:** `cd frontend && npm test`
* **Build frontend:** `cd frontend && npm run build`

## Puertas del sistema (resumen)

* **API `/api/v1` (`backend/src/main.py`):**
  * `/health` (estado de MySQL y RabbitMQ)
  * `/auth/*` (`registro`, `activar`, `recuperar`, `restablecer`, `login`, `cambiar-contrasena`, `me`)
  * `/catalogo/*` (`buscar`, `productos/{producto_id}`)
  * `/carrito`, `/carrito/items`, `/carrito/items/{producto_id}`, `/checkout`
  * `/ocr/recetas`, `/ocr/jobs/{job_id}`, `/ocr/jobs/{job_id}/confirmar`
  * `/zonas`, `/direcciones`, `/pagos/webhook`, `/pagos/{payment_intent_id}`, `/pagos/{payment_intent_id}/sandbox-confirmar`, `/pedidos/{numero}`
  * `/despacho/*` (`pedidos`, `zonas`, `motorizados`, `asignaciones`, `pedidos/pendientes`, `pedidos/mios`, `pedidos/{numero}/auto-asignar`, `pedidos/{numero}/estado`, `pedidos/{numero}/historial`)
  * `/reclamos/*` (alta, listado, detalle, reemplazo, `reembolso` → `405`, evidencias)
  * `/backoffice/productos/*` (listado, detalle, alta, edición y ajuste de stock)
  * `/backoffice/reportes/*` (`ventas`, `pedidos-balance`, `inventario-critico`)
  * `/backoffice/perfiles`, `/backoffice/usuarios/*` (`GET/POST /usuarios`, `GET/PATCH /usuarios/{usuario_id}`, `POST /usuarios/{usuario_id}/reenviar-activacion`, `POST /usuarios/{usuario_id}/recuperar-contrasena`)
* **Pantallas Frontend (`frontend/src/App.tsx`):** `/`, `/catalogo`, `/catalogo/productos/:id`, `/carrito`, `/receta`, `/checkout`, `/pedidos/:numero`, `/registro`, `/activar`, `/login`, `/recuperar`, `/restablecer`, `/cambiar-contrasena`, `/reclamos`, `/reclamos/nuevo`, `/despacho`, `/backoffice/despacho`, `/backoffice/inventario`, `/backoffice/inventario/nuevo`, `/backoffice/inventario/:id/editar`, `/backoffice/reclamos`, `/backoffice/reportes`, `/backoffice/usuarios`, `/backoffice/usuarios/nuevo`, `/backoffice/usuarios/:id/editar`, `/salud`.
