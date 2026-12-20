# Informe DEV — Ronda 3 lote A: S-12 · S-14 · S-16 · N-01

- **Rol:** DEV · **Ronda:** 3 · **Lote:** A (higiene de config y superficie)
- **Spec:** `contratos/CONTRATO-R3A-S14-S12-S16-N01.md` v1 (orquestador como autoridad)
- **Rama:** `security/fix-r3a` — commits `367e7cb` (S-12), `3a61cee` (S-14), `1bf241e` (S-16), más este informe
- **Rutas tocadas (solo DEV):**
  - `backend/src/config.py` (S-12), `backend/.env.example` (S-12)
  - `backend/src/modules/reclamos/service.py` (S-14)
  - `backend/src/main.py`, `backend/src/modules/health/router.py` (S-16)
- **Rutas NO tocadas:** `backend/tests/**` (TESTER; ya hay `test_s10_abuso_s12/s14/s16_*` en el árbol),
  `UPLOADS_DIR` (no se movió), S-13, S-03/S-06/S-07/S-09/S-11, `.gitignore` (lo hizo el LEAD),
  `backend/.env` (lo maneja el orquestador).

---

## 1. S-12 — Sin credenciales por defecto en producción

`config.py`: nuevo `model_validator` `validar_credenciales_produccion`. **Solo** cuando
`APP_ENV=production` falla el arranque si:

- `MYSQL_PASSWORD` ausente/vacío/`ecommerce_pass`,
- `RABBITMQ_URL` ausente/vacío o contiene `guest:guest`,
- `MEILISEARCH_API_KEY` vacía.

En desarrollo se conservan los defaults (no-regresión S12e; distinto de S-01/A7/S-02 que son
fail-closed en todos los entornos). `.env.example` documenta el requisito de producción.

**Evidencia (9 checks, verde):** prod + `ecommerce_pass`/vacío/ausente → excepción; prod +
`guest:guest`/vacío/`guest:guest` embebido → excepción; prod + key Meilisearch vacía → excepción;
prod + credenciales reales → arranca; dev + defaults → arranca.

## 2. S-14 — Magic bytes + tope 5 MB en evidencias de reclamo

`reclamos/service.py`:

- `_validar_archivo` ahora es `async`, valida **magic bytes** además de extensión/MIME declarado:
  JPEG `FF D8 FF`, PNG `89 50 4E 47 0D 0A 1A 0A`, PDF `25 50 44 46` (helper `_coincide_magic_bytes`).
  Lee solo 8 bytes de cabecera y hace `seek(0)`. Invalidez → `422` con el mensaje actual
  «Formato de archivo no soportado. Debe ser JPG, PNG o PDF.».
- `_guardar_archivo` impone **tope 5 MB por archivo**: lee por bloques de 1 MB (sin cargar todo en
  memoria) y, al superar `MAX_EVIDENCIA_BYTES`, lanza `413` «El archivo excede el tamaño máximo
  permitido (5 MB).» y borra el archivo parcial.
- Los callers pasan a `await self._validar_archivo(...)`.

**Evidencia (15 checks, verde):** magic bytes jpg/png/pdf correctos e incorrectos; `.jpg` con bytes
PNG/basura → 422; `.pdf` con basura → 422; extensión `.txt` → 422; MIME genérico
(`application/octet-stream`) con magic bytes válidos → aceptado; 6 MB → 413 (con mensaje exacto);
archivo válido → se guarda.

## 3. S-16 — docs/OpenAPI y health mínimos en producción

- `main.py`: en `APP_ENV=production` → `docs_url=None`, `redoc_url=None`, `openapi_url=None`
  (→ `/docs`, `/redoc`, `/api/v1/openapi.json` devuelven `404`). En desarrollo se conservan.
- `health/router.py`: en producción `GET /api/v1/health` → `200 {"status":"ok"}` sin sondeo de
  MySQL/RabbitMQ. En desarrollo se conserva el sondeo detallado.

**Evidencia (2 escenarios, verde):** dev → `docs_url='/docs'`, `/docs` 200, `/openapi` 200, health
con `mysql`/`rabbitmq`; prod → `docs_url=None`, `/docs`/`/redoc`/`/openapi` 404, health
`200 {"status":"ok"}`.

## 4. N-01 — Dependencia `node-semver` (ReDoS)

**Ya resuelto: sin cambios necesarios.** Verificado en el árbol actual:

- `npm audit --audit-level=low` → `found 0 vulnerabilities`
- `pnpm audit --audit-level=low` → `No known vulnerabilities found`
- Ninguno de los lockfiles (`package-lock.json`, `pnpm-lock.yaml`) referencia `semver`/`node-semver`
  en el árbol de dependencias (las versiones actuales de Vite/Vitest/TS ya no lo traen vulnerable).

No ejecuté `npm audit fix` (sería no-op) ni modifiqué `frontend/package.json`/lockfiles, para no
introducir churn en un lockfile ya limpio. El LEAD re-ejecuta el audit en el veredicto (N01a).

## 5. Cómo se prueba a mano

```powershell
cd backend
# S-12: arranque en produccion sin credenciales reales -> falla
$env:APP_ENV="production"
.venv\Scripts\python.exe -c "import src.config; print(src.config.Settings())"  # -> ValidationError (S-12)

# S-16: con credenciales reales de prod, docs/health minimos
$env:MYSQL_PASSWORD="real"; $env:RABBITMQ_URL="amqp://u:p@h:5672/"; $env:MEILISEARCH_API_KEY="k"
.venv\Scripts\python.exe -c "import src.main; print(src.main.app.docs_url)"  # -> None
```

## 6. Variables de entorno, migraciones y dependencias

- **S-12:** sin variable nueva; en producción `MYSQL_PASSWORD`, `RABBITMQ_URL` y
  `MEILISEARCH_API_KEY` deben ser reales (no default).
- **Migraciones de BD:** ninguna. **Dependencias nuevas:** ninguna (HMAC/bytes de stdlib).
- **N-01:** sin cambios de dependencias.

## 7. Notas para LEAD/TESTER/orquestador

- **Arranque en producción** ahora exige credenciales reales de MySQL/RabbitMQ/Meilisearch (además
  de `JWT_SECRET`/`GUEST_CART_SECRET`). `backend/.env` local lo maneja el orquestador (no lo toqué).
- **Impacto en la suite existente (para TESTER):** los tests que registren reclamos con evidencias
  sintéticas ahora deben usar magic bytes reales (JPG/PNG/PDF) y respetar 5 MB; los que arranquen
  `Settings` con `APP_ENV=production` necesitan credenciales no-default. Los tests S-16 en producción
  deben esperar 404 en docs y `{"status":"ok"}` en health.
- No corrí pytest (lane para TESTER). Verificación con checks manuales (9 S-12 + 15 S-14 + 2
  escenarios S-16 + 2 audits N-01).
