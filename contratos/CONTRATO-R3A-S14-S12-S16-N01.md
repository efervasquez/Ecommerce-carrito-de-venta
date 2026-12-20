# CONTRATO — R3A Higiene de configuración y superficie (S-14 · S-12 · S-16 · N-01)

**Tipo:** Feature (lote de fixes de higiene/config de seguridad, con no-regresión)
**Versión:** v1
**Estado:** Aprobado (orquestador como autoridad, 20/12/2026 — sin gate humano adicional)
**Origen:** `SECURITY-REPORT.md` S-14, S-12, S-16, N-01 (pase 2) — encargo del orquestador (ronda 3, lote A)

---

## Paquete de contexto

| Fuente | Por qué entra |
|---|---|
| `SECURITY-REPORT.md` S-14 (líneas 290-304) | Uploads bajo raíz web + sin `.gitignore` + sin tope por archivo. Remediation: `.gitignore`, magic bytes, tope por archivo. |
| `SECURITY-REPORT.md` S-12 (líneas 258-272) | Defaults de credenciales MySQL/RabbitMQ/Meilisearch. Remediation: sin defaults en producción. |
| `SECURITY-REPORT.md` S-16 (líneas 317-331) | `/docs`, `/redoc`, `/openapi.json`, `/health` públicos. Remediation: `docs_url=None` en prod; health mínimo. |
| `SECURITY-REPORT.md` N-01 (líneas 241-256) | ReDoS en `node-semver` (transitiva build). Remediation: `npm audit fix`. |
| `backend/src/config.py`, `main.py`, `modules/health/router.py`, `modules/reclamos/{service,router}.py`, `.gitignore` | Código/config actual de la interfaz observable. |

## Interfaz observable

- Arranque de la app (`Settings`/app factory) según `APP_ENV`.
- API HTTP: `POST /api/v1/reclamos` (alta con evidencias), `GET /api/v1/health`, `GET /docs`, `GET /redoc`, `GET /api/v1/openapi.json`.
- Comando `npm audit` (o `pnpm audit`) sobre `frontend/`.

## Comportamiento

### 1. S-14 — Evidencias de reclamos: magic bytes + tope por archivo + `.gitignore`

**Entrada**

```text
POST /api/v1/reclamos   (multipart: pedido_numero, producto_id, motivo, descripcion?, foto_producto, foto_comprobante)
```

**Casos**

| Caso | Entrada | Salida esperada | Origen |
|---|---|---|---|
| S14a — magic bytes inválidos | `foto_producto` con extensión `.jpg` pero contenido que no es JPEG | `422` «Formato de archivo no soportado. Debe ser JPG, PNG o PDF.» | S-14 remediation («validar magic bytes»); mensaje actual conservado |
| S14b — magic bytes válidos | `.jpg`/`.png`/`.pdf` con magic bytes correctos | `201` (se acepta y guarda) | S-14 + comportamiento actual conservado |
| S14c — supera tope | archivo válido > **5 MB** | `413` «El archivo excede el tamaño máximo permitido (5 MB).» | S-14 remediation («tope por archivo») + verificación sugerida («413 al superar tope») — ver Decisión 1 |
| S14d — no-regresión PDF | `foto_comprobante` `.pdf` válido | `201` (se acepta) | comportamiento actual conservado |
| S14e — `.gitignore` (LEAD) | — | `backend/uploads/` añadido a `.gitignore` (no se versiona) | S-14 remediation («añadir `uploads/` a `.gitignore`») |

### 2. S-12 — Credenciales de servicios: sin defaults en producción

**Entrada**

```text
Arranque de la app (carga de Settings) bajo APP_ENV=production / development
```

**Casos**

| Caso | Entrada | Salida esperada | Origen |
|---|---|---|---|
| S12a — MySQL default en prod | `APP_ENV=production`, `MYSQL_PASSWORD` ausente/vacío/`ecommerce_pass` | arranque falla (excepción) | S-12 remediation («sin defaults en producción») |
| S12b — RabbitMQ default en prod | `APP_ENV=production`, `RABBITMQ_URL` ausente/vacío/default `amqp://guest:guest@localhost:5672/` (o contiene `guest:guest`) | arranque falla (excepción) | S-12 |
| S12c — Meilisearch key vacía en prod | `APP_ENV=production`, `MEILISEARCH_API_KEY` vacía | arranque falla (excepción) | S-12 |
| S12d — control prod OK | `APP_ENV=production`, credenciales reales (no default) | arranca | S-12 |
| S12e — dev conservado | `APP_ENV=development`, defaults actuales | arranca (no-regresión) | S-12 («valores actuales solo para desarrollo») |

### 3. S-16 — Superficie expuesta: docs/OpenAPI/health según `APP_ENV`

**Casos**

| Caso | Entrada | Salida esperada | Origen |
|---|---|---|---|
| S16a — docs en producción | `APP_ENV=production`, `GET /docs`, `GET /redoc`, `GET /api/v1/openapi.json` | `404` (deshabilitadas) | S-16 remediation («`docs_url=None` en producción») |
| S16b — health mínimo en producción | `APP_ENV=production`, `GET /api/v1/health` | `200` `{"status":"ok"}` (sin detalle de MySQL/RabbitMQ/Meilisearch) | S-16 remediation («/health público solo `{"status":"ok"}`») |
| S16c — dev conservado | `APP_ENV=development`, `/docs`/`/redoc`/`/openapi.json`/`/health` | accesibles y con sondeo detallado (no-regresión) | comportamiento actual conservado |

### 4. N-01 — Dependencia `node-semver`

| Caso | Entrada | Salida esperada | Origen |
|---|---|---|---|
| N01a — audit limpio | `npm audit --audit-level=low` (o `pnpm audit`) en `frontend/` | sin hallazgos (ReDoS `node-semver` resuelto) | N-01 remediation («`npm audit fix`»); verificación sugerida («`npm audit` sin hallazgos») |

N-01 no tiene prueba de backend: se verifica por comando (el LEAD lo re-ejecuta en el veredicto).

## Nombres que no se negocian

| Tipo | Valor exacto |
|---|---|
| Tipos de evidencia permitidos | JPG, PNG, PDF |
| Magic bytes | JPEG `FF D8 FF` · PNG `89 50 4E 47 0D 0A 1A 0A` · PDF `25 50 44 46` |
| Status formato inválido | `422` (mensaje actual conservado) |
| Status supera tope | `413` «El archivo excede el tamaño máximo permitido (5 MB).» |
| Health en producción | `200` `{"status":"ok"}` |
| Docs en producción | `404` (`/docs`, `/redoc`, `/api/v1/openapi.json`) |
| `.gitignore` | `backend/uploads/` |

## Rutas de cada rol

| Rol | Rutas | Origen |
|---|---|---|
| DEV | `backend/src/**` (config, main, reclamos), `backend/.env.example`, `.github/workflows/ci.yml`, `frontend/package.json`, `frontend/pnpm-lock.yaml` (N-01) | AGENTS.md |
| TESTER | `backend/tests/**` (S-12, S-14, S-16) | AGENTS.md |
| LEAD | `.gitignore` (S-14), `contratos/**` | precedente indicado por el orquestador |

## Decisiones propuestas (orquestador como autoridad; puede vetar al leer el arranque)

| # | Decisión | Por qué hace falta | Estado |
|---|---|---|---|
| 1 | **Tope por archivo de evidencia = 5 MB** y status `413` con mensaje «El archivo excede el tamaño máximo permitido (5 MB).» | S-14 pide «tope por archivo» sin fijar valor; el global de IIS es 10 MB. | **Aprobada (20/12/2026, orquestador)** |
| 2 | **S-12 fail-closed solo en producción** (no en dev), fiel a «sin defaults en producción; valores actuales solo para desarrollo». | Distinto de S-01/A7/S-02 (fail-closed en todos los entornos): aquí la remediation es explícita en producción. | **Aprobada (20/12/2026, orquestador)** |

## Fuera del contrato (decide el DEV)

- Implementación interna: validator de `Settings`, helper de magic bytes, forma de leer el tamaño sin cargar todo el archivo en memoria, mecanismo para actualizar `node-semver` (override de pnpm / bump de lockfile).
- **Fuera de alcance (no tocar):** mover `UPLOADS_DIR` fuera de la raíz web (es decisión de despliegue, no de esta ronda); S-13 (`localStorage`), S-03/S-06/S-07/S-09/S-11.

## Preguntas abiertas para el humano

Ninguna (orquestador como autoridad). Las Decisiones 1 y 2 quedan propuestas y el orquestador puede vetarlas al leer el arranque.

## Changelog

| Versión | Fecha | Cambio | Motivo | Aprobado por |
|---|---|---|---|---|
| v1 | 20/12/2026 | Versión inicial | Encargo ronda 3 lote A (S-14/S-12/S-16/N-01) | Orquestador (autoridad) |
