# ADR 0004: Contratos de API (REST + OpenAPI + JWT/RBAC)

## Estado

Aceptado

## Ámbito

Transversal — contratos de API, autenticación JWT/RBAC y observabilidad para todo el sistema.

## Contexto

El `AGENTS.md` obliga a exponer el backend mediante "APIs asíncronas", con autenticación por tokens
firmados y control estricto de roles (cada endpoint valida scopes antes de procesar). El frontend
es React. Los eventos entre módulos no son llamadas HTTP síncronas: van por el bus (ADR 0007).

## Decisión

- Exponer una API **REST JSON** versionada (`/api/v1/...`), con contrato **OpenAPI** autogenerado
  por FastAPI.
- Autenticación/autorización *(enmendado `v2`, Gate Humano `CC-01 v1.2` — 14/12/2026)*: **JWT firmado + RBAC por rol predefinido revalidado contra MySQL (`S-05`)**.
  - **Catálogo oficial de 6 perfiles (`DUDA-01 = A`, `PA-08`, `PA-10`):** `admin` (acceso total + exclusivo `/api/v1/backoffice/usuarios*` y `/api/v1/backoffice/perfiles`), `supervisor` (Reportes + `/salud`), `farmaceutico` (Despacho + consulta Reclamos `require_consulta`/`POST /reembolso` + Reportes), `operador` (Inventario/`PA-02` + consulta Reclamos `require_consulta`/`POST /reembolso` + Reportes), `motorizado` (Hoja de ruta `/despacho` + inspección en campo `require_inspector` junto a `admin`, `DA-04 A`), `cliente` (Storefront; rol inmutable en edición administrativa).
  - **Centralización `S-05` (`DA-03 A1`):** dependencia compartida en `backend/src/core/rbac.py` reutilizando `Depends(get_db_session)` (lectura por PK, 0 conexiones extra del pool) en los 7 puntos protegidos (`auth/me`, `usuarios`, `despacho`, `inventario`, `reclamos`, `reportes`, `pagos`/`ocr`, `carrito`). El JWT incluye claim `tv` (`token_version`). Respuestas: **`401 Unauthorized`** si el usuario no existe, está `suspendido`/inactivo o `tv != token_version`; **`403 Forbidden`** si el rol no está autorizado o si `debe_cambiar_password == true` (exceptuando `GET /api/v1/auth/me` y `POST /api/v1/auth/cambiar-contrasena` para soportar recarga F5 y cambio obligatorio).
  - **Postura `S-17` (`DA-05 A`):** el control efectivo se realiza por rol predefinido validado contra BD; el claim `scopes: [rol]` se mantiene por compatibilidad retroactiva y los scopes granulares se difieren al futuro CRUD dinámico de roles (`DUDA-01`).
  - **Nuevos endpoints `HU-12`:** `GET/POST /api/v1/backoffice/usuarios`, `GET/PATCH /api/v1/backoffice/usuarios/{id}`, `POST /api/v1/backoffice/usuarios/{id}/{reenviar-activacion,recuperar-contrasena}`, `GET /api/v1/backoffice/perfiles` (todos `require_admin`), y `POST /api/v1/auth/cambiar-contrasena` (emite nuevo JWT `LoginResponse` con `token_version` incrementado, `DA-02 A`).
- Todo payload de petición/evento tipado y validado con **Pydantic** (y **Zod** en frontend, ratificado en `DA-06 A` para `HU-12` y delta `/registro`).
- **Sesión Guest (S-02):** Identificada mediante cookie `HttpOnly; SameSite=Lax; Secure` firmada por
  el servidor, protegiendo carritos anónimos contra scripts maliciosos.
- **Jobs Asíncronos (W-04):** Procesos diferidos como OCR operan bajo el patrón de Job con polling
  controlado:
  - `POST /api/v1/ocr/recetas` -> `HTTP 202 Accepted` devolviendo `{ job_id, estado: "procesando", poll_interval_ms: 1500 }`.
  - `GET /api/v1/ocr/jobs/{job_id}` -> `HTTP 200` con estado (`procesando`, `completado`, `requiere_validacion`, `error`).
- **Observabilidad:** Endpoint `GET /api/v1/health` que sondea el estado de conexión a MySQL, RabbitMQ
  y Meilisearch, respondiendo `200 OK` o `503 Service Unavailable`.

## Alternativas consideradas

- **GraphQL** — queries flexibles para el catálogo, pero añade tooling y riesgo para un equipo
  chico y no aporta para el resto de flujos (carrito, pedidos, pagos).
- **gRPC** — alto rendimiento entre módulos, pero incompatible con React puro (exige gateway) y
  sobredimensionado para el MVP.

## Consecuencias

- Documentación de contrato gratis (Swagger/OpenAPI) y contratos validados de extremo a extremo.
- Trade-off: REST fija la forma de la respuesta por endpoint; si el frontend necesitara armar
  respuestas a medida para la lista infinita, podría requerir endpoints compuestos adicionales.
- Trade-off (`v2`, `S-05` / `DA-03 A1`): cada petición autenticada agrega 1 lectura por Primary Key en MySQL (`< 0.5 ms` en loopback sobre la misma `AsyncSession`) a cambio de revocación instantánea de privilegios y cierre de la ventana de 60 minutos de `SECURITY-REPORT.md` `S-05`.
