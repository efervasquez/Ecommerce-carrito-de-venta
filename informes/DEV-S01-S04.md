# Informe DEV — Ronda 1 de fixes de seguridad: S-01 y S-04

- **Rol:** DEV · **Ronda:** 1 de fixes de seguridad (SECURITY-REPORT.md, pase 2)
- **Rama:** `security/fix-s01-s04` (desde `main` @ `be7b2ca`) — **pusheada a `origin`**
- **Rutas tocadas (solo rutas DEV):** `backend/src/config.py`, `backend/src/modules/pagos/gateway.py`,
  `backend/src/modules/pagos/service.py`, `backend/.env.example`, `.github/workflows/ci.yml`
- **Rutas NO tocadas:** `backend/tests/**` (TESTER), `docs/**`, `adrs/**`, `PRD.md`, `SECURITY-REPORT.md` (LEAD),
  `backend/.env` (entorno local, gitignorado), `backend/web.config`
- **Commits:**

| Commit | Contenido |
|---|---|
| `0325100` | `[DEV] security(s01): JWT_SECRET sin default y arranque fail-closed en produccion (S-01)` + `JWT_SECRET` de prueba en el paso de pytest de CI |
| `f1ddd25` | `[DEV] security(s04): bandera SANDBOX_PAGOS=true para el fallback whsec_test y para sandbox-confirmar (S-04, 403 fail-closed)` |
| `31f36d0` | `[DEV] security(s01): JWT_SECRET fail-closed en todos los entornos (decision A7 opcion A) + ejemplo >=32 bytes en .env.example y JWT_SECRET de CI` |
| (docs) | Este informe |

---

## 1. S-01 (CRITICAL) — `JWT_SECRET` sin default y arranque fail-closed

**Decisión humana A7 (Opción A, 18/12/2026): fail-closed en TODOS los entornos.** El fix quedó
extendido a `development`/`test` en el commit `31f36d0` (antes el check era solo para `production`,
lo que el TESTER detectó como rojo A7 en el arbitraje).

### Cambios (`backend/src/config.py`)

1. **Se eliminó el default público:** `jwt_secret: str = Field(default="", alias="JWT_SECRET")`
   (antes `default="insecure-dev-secret-cambiar-en-produccion"`, línea 34).
2. **Validación en `model_validator(mode="after")` → `validar_jwt_secret`:** `Settings` no se
   construye (y por lo tanto la app no arranca) si `JWT_SECRET` cumple alguna de:
   - ausente / vacío (incluye solo espacios → se rechaza por longitud),
   - igual al valor histórico `insecure-dev-secret-cambiar-en-produccion`,
   - menor de `JWT_SECRET_MIN_BYTES = 32` bytes (medido en bytes UTF-8).
3. Constantes `JWT_SECRET_HISTORICO` y `JWT_SECRET_MIN_BYTES` documentan el hallazgo.
4. Sin secreto efímero generado, sin ramas por entorno: una sola regla para todos los entornos.

### Evidencia de verificación (check manual propio, sin pytest, sin tocar tests)

Script desechable del DEV (`Settings(...)` con `_env_file=None` y entorno controlado):

| Caso | Given | Resultado |
|---|---|---|
| A1 | `APP_ENV=production`, `JWT_SECRET` ausente | `ValidationError` ✅ |
| A2 | `APP_ENV=production`, `JWT_SECRET=""` | `ValidationError` ✅ |
| A3 | `APP_ENV=production`, valor histórico | `ValidationError` ✅ |
| A4 | `APP_ENV=production`, 31 bytes | `ValidationError` ✅ |
| A5 | `APP_ENV=production`, 48 bytes | arranca ✅ |
| A6 | token firmado con el histórico vs. app con secreto fuerte | `InvalidSignatureError` (401 en API) ✅ |
| A7.1–A7.4 | `APP_ENV=development` con ausente / vacío / histórico / 31 bytes | `ValidationError` ✅ |
| A7.5 | `APP_ENV=development`, 48 bytes | arranca ✅ |
| extra | `APP_ENV=test`, 48 bytes · ejemplo de `.env.example` (56 bytes) | arranca ✅ |

Además, arranque de la app factory real:
- `import src.main` **sin** `JWT_SECRET` → `ValidationError` (exit 1) ✅ fail-closed.
- `import src.main` **con** `JWT_SECRET` de ejemplo → `app factory OK, rutas = 15` (exit 0) ✅.

### `.env.example` (ruta DEV, instrucción del orquestador con la decisión A7)

- Se reemplazó el valor histórico por el ejemplo de desarrollo
  `dev-ejemplo-0123456789abcdef-antes-de-usar-en-produccion` (56 bytes ≥ 32) con comentario que
  aclara que es **solo un ejemplo**, cómo generar uno fuerte
  (`python -c "import secrets; print(secrets.token_urlsafe(48))"`) y que en producción se define
  como variable de entorno del sistema **fuera de la raíz web**, nunca en claro en el repo ni en
  `web.config`.

### CI (`.github/workflows/ci.yml`)

`JWT_SECRET: s10-ci-jwt-secret-0123456789abcdef-pruebas` (42 bytes, solo CI, nunca producción)
añadido a **los dos pasos que cargan `src.config`**:

- paso **Migraciones Alembic** (`alembic/env.py:8,18` llama `get_settings()`),
- paso **Ejecutar suite Pytest**.

Sin esta variable, cualquier paso que importe `Settings` fallaría por el nuevo fail-closed.

---

## 2. S-04 (HIGH) — banda explícita `SANDBOX_PAGOS=true` (fail-closed, 403)

### Cambios

1. **`backend/src/config.py`:** nuevo campo
   `sandbox_pagos: bool = Field(default=False, alias="SANDBOX_PAGOS")` → **por defecto apagado**.
2. **`backend/src/modules/pagos/gateway.py` — `verify_webhook_signature`:** el fallback `whsec_test`
   solo se usa si `stripe_webhook_secret` está vacío **y** `SANDBOX_PAGOS=true` **y** no es
   producción; en caso contrario `return False` (el endpoint del webhook responde
   `400 Firma de webhook inválida.` → el pago **no** se confirma).
   - Se normalizó la comparación de entorno (`.strip().lower()`): antes `APP_ENV=Production`
     (con mayúscula) **abría** el fallback; ahora producción siempre cierra.
   - Se mantiene intacto el uso de un secreto real/explícito configurado
     (`STRIPE_WEBHOOK_SECRET`): si está definido, se verifica con él sin pedir la bandera.
3. **`backend/src/modules/pagos/service.py` — `confirmar_sandbox`:** segundo guard con
   **403** si `SANDBOX_PAGOS` no está activo. **Mismo `detail`** que el guard de
   producción/clave real (`"Confirmación sandbox deshabilitada en este entorno."`): no se filtra
   configuración al cliente y cualquier aserción existente sobre el texto sigue valiendo.

**Orden de guards en el endpoint (importa para los tests):**

1. `APP_ENV=production` o clave Stripe real → **403** (mensaje original, sin cambios)
2. `SANDBOX_PAGOS` apagado → **403** (nuevo, `SECURITY-REPORT.md:135`)
3. prefijo distinto de `pi_test_` → **400** (se conserva; el caso B6 del plan usa bandera activa
   y por eso sigue en 400)
4. no encontrado / sin pertenencia → **404**

### Evidencia de verificación (check manual propio, sin pytest)

| Caso | Resultado |
|---|---|
| B4 webhook firmado con `whsec_test`, sin bandera, sin `STRIPE_WEBHOOK_SECRET` | `False` → rechazado ✅ |
| B5 ídem con `SANDBOX_PAGOS=true`, `APP_ENV=development` | `True` → aceptado ✅ |
| webhook con bandera en `APP_ENV=production` | `False` → siempre cerrado ✅ |
| B1 `POST /pagos/{id}/sandbox-confirmar` sin bandera | **403** ✅ |
| B3 ídem con bandera en `APP_ENV=production` | **403** (mensaje original) ✅ |
| B6 prefijo distinto de `pi_test_` con bandera activa | **400** ✅ |
| sin bandera + prefijo inválido | **403** (manda el gate de bandera) ✅ |

---

## 3. Cómo se prueba a mano

```powershell
# S-01: arranque fail-closed (debe fallar sin la variable)
cd backend
Remove-Item Env:JWT_SECRET -ErrorAction SilentlyContinue
.venv\Scripts\python.exe -c "import src.main"          # -> ValidationError (S-01)

# Con secreto (debe arrancar)
$env:JWT_SECRET="dev-ejemplo-0123456789abcdef-antes-de-usar-en-produccion"
.venv\Scripts\python.exe -c "import src.main; print(len(src.main.app.routes))"   # -> 15

# S-04: sin bandera -> 403; con bandera -> camino KAN-33 restaurado
$env:SANDBOX_PAGOS=$null     # POST /api/v1/pagos/pi_test_.../sandbox-confirmar -> 403
$env:SANDBOX_PAGOS="true"    # -> comportamiento KAN-33 anterior
```

**Corrida de pytest:** **no corrí pytest en esta ronda** (regla de un solo pytest a la vez y el
TESTER está esperando el push para la re-corrida oficial C1 + gate 85). La verificación fue con
los checks manuales de las tablas anteriores, que cubren los 11 casos A (A1–A7.5 + A6) y los 7
casos B de `informes/TESTER-S10-PLAN.md`.

## 4. Variables de entorno y migraciones

- **Nueva:** `SANDBOX_PAGOS` (default `false`) — habilita el fallback `whsec_test` y
  `POST /pagos/{id}/sandbox-confirmar`. Nunca en producción (además el entorno ya la cierra).
- **Cambia de estatus:** `JWT_SECRET` pasa a ser **obligatorio en todos los entornos** (antes
  tenía default público). Sin ella, la app no arranca.
- **Migraciones de BD:** ninguna. **Dependencias nuevas:** ninguna.

## 5. Impacto esperado en la suite existente (para TESTER — C1)

Sin tocar `backend/tests/**`, estos tests quedarán rojos **hasta que el TESTER ajuste su ruta**
(coordinado, ya anticipado en su plan C1):

1. Los que firman tokens con el valor histórico (`backend/tests/test_hu12_gate_rbac_gateway.py`
   líneas 60, 76, 139-149): el secreto efectivo ya no es ese. Ajuste sugerido: leer `JWT_SECRET`
   de entorno (`os.environ["JWT_SECRET"]`), igual que ya hacen con `STRIPE_WEBHOOK_SECRET`.
2. Los que construyan `Settings`/app sin `JWT_SECRET` en entorno → `ValidationError`. Necesitan la
   variable en `conftest`/fixture (o en la corrida local: `$env:JWT_SECRET="..."`).
3. Los de KAN-33 (sandbox-confirmar con bandera apagada → 403) y los del fallback `whsec_test`
   (rechazado sin bandera) → activar `SANDBOX_PAGOS=true` donde el caso lo pida.

En CI la variable ya está puesta (pasos de alembic y pytest), así que el pipeline no falla por
entorno sin la variable.

## 6. Acciones pendientes FUERA de mis rutas (requieren LEAD/humano)

1. **`backend/.env` local (gitignorado, no es ruta DEV):** hoy no define `JWT_SECRET`, así que el
   `uvicorn --reload` en 127.0.0.1:8000 **dejará de arrancar** en el próximo reload (fail-closed
   decidido). Arreglo en una línea, copiando el ejemplo de `.env.example`:
   `JWT_SECRET=dev-ejemplo-0123456789abcdef-antes-de-usar-en-produccion` (o generar uno propio).
   Los tokens locales emitidos antes del cambio quedan inválidos (hay que volver a iniciar sesión).
2. **`backend/web.config`:** no contiene `JWT_SECRET` (correcto: nunca en claro en la raíz web).
   Queda documentar en el runbook de despliegue que el secreto se define como **variable de
   entorno de sistema/máquina** fuera de la raíz web y que sin ella IIS no levanta la app.
3. **Despliegue real:** rotar el secreto en el servidor si en algún momento se usó el histórico.
