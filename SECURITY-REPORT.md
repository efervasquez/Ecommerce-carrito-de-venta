# Security Pass — E-commerce Botica la Luz (carrito de venta)

Fecha: 18/12/2026 (pase 2 — re-ejecución sobre `main` @ `be7b2ca`; pase 1: 11/12/2026, copia previa en `%TEMP%\SECURITY-REPORT-previous-20261211.md`)

Alcance revisado:
- **Producto / requisitos:** `PRD.md`, `HUs/` (HU-01…HU-12), `ControlCambios/Cambio-01` (CC-01 v1.2), `contratos/` (criterios de seguridad, autorización y abuso).
- **Arquitectura / decisiones:** `adrs/` 0001–0021 (en especial ADR-0004 sesión guest + RBAC por rol, ADR-0013 pagos, ADR-0016 anti-abuso, ADR-0019 perimetral).
- **Código backend:** todos los módulos de `backend/src`, con foco en lo **nuevo desde el 11/12**: `modules/usuarios` (HU-12), `core/rbac.py` (revalidación S-05), `despacho/seed.py` (bootstrap S-08), `pagos/*` (sandbox KAN-33), `carrito/router.py`, `main.py`.
- **Código frontend:** `frontend/src` — rediseños KAN-19…KAN-33, `store/useAuthStore.ts`, `services/`, stubs de Stripe (KAN-33), `vite.config.ts`, `frontend/web.config` (KAN-27).
- **Configuración y despliegue:** `backend/web.config`, `backend/.env.example`, `.gitignore`, `requirements*.txt`, `frontend/package.json`.
- **Tests:** `backend/tests/*` (incluye los 4 archivos `test_hu12_gate_*` y tests KAN-33 de sandbox) y suites de frontend.
- **CI/CD y suministro:** `.github/workflows/ci.yml` (gate de cobertura nuevo), `.github/dependabot.yml`.

Capas omitidas o no verificables desde el repositorio (declaradas explícitamente):
- **Runtime de producción:** no se inspeccionó el servidor IIS real ni sus módulos (Dynamic IP Restrictions, URL Rewrite, ARR) ni variables de entorno del sistema.
- **Cifrado en reposo (TDE/keyring, ADR-0015):** `NO VERIFICADO` — configuración de MySQL, sin artefacto en el repo.
- **Firewall de Windows / binding de MySQL y RabbitMQ:** `NO VERIFICADO` — sin artefactos de firewall en el repo.
- **Pruebas dinámicas / penetración:** revisión estática; no se ejecutaron ataques contra un entorno levantado.

Auditoría de dependencias:
- `python -m pip_audit -r backend/requirements.txt` → **`No known vulnerabilities found`**.
- `npm audit --audit-level=low --prefix frontend` → **`1 moderate`**: `node-semver` ReDoS en range parsing (GHSA-rfgr-cjwv-66j6, transitiva vía `node_modules/semver`, tooling de build — no se empaqueta en el bundle del navegador). Se reporta como hallazgo **N-01**.
- No se ejecutó ninguna acción que modifique lockfiles ni versiones.

## Resumen ejecutivo

El proyecto sigue con una base sólida y **mejoró en las áreas donde el pase 1 pidió cambios**: la revalidación de sesión (S-05) y el seed no destructivo (S-08) quedaron correctamente implementados y testeados, el verbo PATCH ya no queda bloqueado por IIS (S-15), el claim `scopes` se alineó al modelo por rol (S-17) y existe gate de cobertura ≥85% en CI (S-10, parcial). Los 3 hallazgos de mayor impacto del pase 1: **S-01 (secreto JWT por defecto) quedó remediado en PR #38 (19/12/2026)** y **la cookie de carrito guest sin firmar (S-02) en PR #40 (20/12/2026)**; sigue abierta la confianza ciega en `X-Forwarded-For` (S-03).

El cambio funcional más relevante de este periodo es el **endpoint `POST /pagos/{id}/sandbox-confirmar`** (KAN-33): permite confirmar un pago sin pasar por Stripe. Está bloqueado en producción y con clave real configurada (fail-closed), pero amplía el alcance de S-04: en cualquier entorno no productivo mal expuesto, basta una petición autenticada para confirmar un pedido sin pagar, sin necesidad de forjar firmas de webhook. El único hallazgo nuevo de este pase es una vulnerabilidad moderada de dependencias (N-01, tooling de build).

## Fortalezas de seguridad

Controles que ya existen y funcionan; conviene **no tocarlos** al remediar:

- **Revalidación de sesión inmediata (S-05, nuevo).** `src/core/rbac.py:50-106` valida en cada petición que el usuario exista, esté `activo` y que el claim `tv` coincida con `token_version` en MySQL; suspender o cambiar rol surte efecto de inmediato. `require_roles` centraliza autorización (DA-03 A1).
- **Seed bootstrap no destructivo (S-08, nuevo).** `src/modules/despacho/seed.py:78-126` solo crea cuentas cuando no existe ningún `admin` activo, nunca sobrescribe rol/estado/contraseña, y emite log de auditoría `seed_bootstrap_usuario`.
- **Gestión de usuarios con anti-lockout.** Todos los endpoints de `modules/usuarios/router.py` exigen `require_admin`; el servicio impide autodescensión/desactivación (`MSG_ANTI_LOCKOUT_SELF`, `usuarios/service.py:66,367`) y garantiza al menos un admin activo (`lock_active_admin_ids`, `:375`); sin `password_hash` en las respuestas.
- **Endpoint sandbox bloqueado en producción.** `pagos/service.py` (`confirmar_sandbox`) devuelve 403 si `APP_ENV=production` o si hay clave real de Stripe, y 400 si el intento no es `pi_test_` — falla cerrado donde importa.
- **CORS y verbos correctos (S-15, nuevo).** `main.py:77-83` con `allow_methods` incluye PATCH (KAN-27); `backend/web.config:30` permite PATCH; `frontend/web.config` añade HSTS, `X-Frame-Options: DENY` y CSP (`script-src 'self' https://js.stripe.com`).
- **Sin XSS sinks en frontend.** Búsqueda de `dangerouslySetInnerHTML`/`innerHTML`/`eval`/`document.write` en `frontend/src`: sin hallazgos; la cookie guest sigue `HttpOnly; SameSite=Lax` (+`Secure` en producción).
- **Dinero calculado en servidor y webhook firmado.** Mismo estado del pase 1: montos desde BD, HMAC-SHA256 con `hmac.compare_digest` y tolerancia de 5 min (`pagos/gateway.py:90-121`).
- **Aseguramiento en CI.** SAST (`bandit -ll`), `pip-audit`, `npm audit`, gate `--cov-fail-under=85` sobre los 5 módulos críticos (98% actual), y 152 pruebas nuevas del gate en `backend/tests/test_hu12_gate_*` (S-05/S-08/RBAC/gateway).
- **Auditoría de dependencias limpia en runtime.** `pip_audit` sin vulnerabilidades conocidas; único hallazgo npm es de tooling (N-01).

## Findings

**Estado respecto al pase 1 (11/12/2026):** verificados como **remediados**: S-01 (PR #38, 19/12), S-02 (PR #40, 20/12), S-04 (PR #38 + PR #48, 22/12), S-05, S-07 (PR #44, 20/12), S-08, S-09 (PR #44, 20/12), S-12 (PR #42, 20/12), S-13 (PR #46, 22/12), S-14 (PR #42, 20/12), S-15, S-16 (PR #42, 20/12), S-17, N-01 (PR #42, 20/12) · **parcial**: S-10 · **siguen abiertos**: S-06 · **decididos (fix pendiente)**: S-03, S-11 · **nuevos en este pase**: —.

### CRITICAL

#### S-01 — Secreto JWT por defecto público y sin validación de arranque — *(REMEDIADO en PR #38, 19/12/2026)*

- **ID:** S-01
- **Title:** Secreto JWT por defecto público y sin validación de arranque
- **Severity:** CRITICAL → **REMEDIADO** (PR #38, 19/12/2026)
- **Confidence:** HIGH
- **Category:** Secretos en código / autenticación / configuración insegura por defecto
- **Affected artifact:** Código (`backend/src/config.py`, `backend/src/modules/auth/security.py`) y despliegue (`backend/web.config`, `backend/.env`)
- **Location:** `backend/src/config.py:34`, `backend/src/modules/auth/security.py:63-69`, `backend/web.config:15-18`
- **Description:** `JWT_SECRET` tiene como valor por defecto la cadena literal `insecure-dev-secret-cambiar-en-produccion` y ningún arranque lo valida. `web.config` define `APP_ENV=production` pero no define `JWT_SECRET`; cualquier despliegue que no fije el secreto firma y verifica tokens con un valor público.
- **Evidence:**
  - `backend/src/config.py:34` — `default="insecure-dev-secret-cambiar-en-produccion", alias="JWT_SECRET"` (sin validar en `Settings`).
  - `backend/web.config:15-18` — el bloque `environmentVariables` solo declara `APP_ENV`.
  - `backend/tests/test_hu12_gate_rbac_gateway.py:60` — la propia suite de seguridad firma tokens con ese default, lo que confirma que sigue siendo el secreto efectivo cuando la variable no está definida.
- **Attack scenario:** El atacante forja `{"sub":"1","rol":"admin","tv":1,"exp":<futuro>}` firmado con el default y accede a los endpoints `require_admin` (incluidos los nuevos de gestión de usuarios de HU-12: crear staff, cambiar roles, resetear contraseñas). No necesita cuenta ni contraseña.
- **Potential impact:** Toma de control administrativa total, ahora con superficie ampliada: gestión de usuarios y contraseñas del backoffice.
- **Existing mitigation:** Ninguno efectivo. La revalidación S-05 no ayuda: el atacante elige un `sub`/`tv` válidos si conoce (o consulta) la BD… y basta un `sub` de usuario activo.
- **Recommended remediation:** Eliminar el default y fallar el arranque si `APP_ENV=production` y `JWT_SECRET` está vacío o es el valor histórico; exigir longitud mínima (≥32 bytes); definir el secreto como variable de entorno del sistema fuera de la raíz web; rotar al desplegar.
- **Suggested verification:** Test de arranque que con `APP_ENV=production` y secreto ausente/default lance excepción; test que un token firmado con el default sea rechazado en producción.
- **Required change type:** *(cerrado — PR #38, 19/12/2026)*
- **Fix aplicado (PR #38, 19/12/2026):** se eliminó el default y `Settings` valida `JWT_SECRET` en **todos** los entornos (decisión humana A7 = OPCIÓN A): ausente/vacío/histórico/<32 bytes → `ValidationError`. `.env.example` con ejemplo ≥32B y `JWT_SECRET` en CI (alembic + pytest). Verificado por `backend/tests/test_s10_abuso_jwt_secret.py` (A1–A7) y suite completa (506 passed / cobertura 99.34%).

### HIGH

#### S-02 — IDOR en carrito guest: cookie `guest_session_id` no firmada permite operar el carrito de otro usuario — *(REMEDIADO en PR #40, 20/12/2026)*

- **ID:** S-02
- **Title:** IDOR en carrito guest por cookie de sesión no firmada
- **Severity:** HIGH → **REMEDIADO** (PR #40, 20/12/2026)
- **Confidence:** HIGH
- **Category:** Control de acceso roto / IDOR / sesión insegura
- **Affected artifact:** Código (`backend/src/modules/carrito/router.py`, `backend/src/modules/carrito/service.py`) contra `adrs/0004-contratos-api.md`
- **Location:** `backend/src/modules/carrito/router.py:58-75`, `adrs/0004-contratos-api.md:24-25`
- **Description:** Para usuarios no autenticados, el valor de la cookie `guest_session_id` se toma tal cual como `Sesion.id` sin firma ni validación de formato; ADR-0004 exige una cookie firmada por el servidor. Enviando `guest_session_id=user:<id>` se opera sobre el carrito del usuario autenticado correspondiente.
- **Evidence:**
  - `backend/src/modules/carrito/router.py:58` — `session_id = request.cookies.get(GUEST_COOKIE)` sin verificar firma; `:75` — se devuelve como `CartActor` guest.
  - `router.py:50-55` — la sesión autenticada usa el mismo espacio de claves `user:{user_id}`.
  - `adrs/0004-contratos-api.md:24-25` — “cookie … firmada por el servidor”.
- **Attack scenario:** Cualquier visitante envía `Cookie: guest_session_id=user:5` a `GET/PATCH/DELETE /api/v1/carrito…`: lee, modifica o vacía el carrito del usuario 5 y puede lanzar reservas sobre él.
- **Potential impact:** Manipulación del carrito de cualquier usuario y denegación de compra; exposición de intereses de compra (potencial dato de salud).
- **Existing mitigation:** `HttpOnly`/`SameSite=Lax`/`Secure` en producción; flujos guest con topes por sesión. Nada impide fijar el valor desde el cliente.
- **Recommended remediation:** Firmar la cookie (HMAC/`itsdangerous` con secreto dedicado) y validar al leer; rechazar valores con prefijo `user:`; separar el espacio de claves guest (`guest:<uuid>`).
- **Suggested verification:** Tests: cookie `user:<id>` devuelve carrito vacío propio; cookie manipulada se regenera; PATCH con cookie ajena no afecta al titular.
- **Required change type:** *(cerrado — PR #40, 20/12/2026)*
- **Fix aplicado (PR #40, 20/12/2026):** cookie `guest_session_id` firmada por el servidor con `GUEST_CART_SECRET` dedicado (HMAC-SHA256, sin dependencia nueva); al leer se valida la firma y se rechaza el prefijo `user:`; espacio de claves separado `guest:<uuid>` de `user:<id>`. Cookie inválida/manipulada → `200` silencioso + regeneración. `GUEST_CART_SECRET` fail-closed en todos los entornos (≥32 bytes). Verificado por `backend/tests/test_s10_abuso_s02_cookie_guest.py` y `test_s10_abuso_guest_cart_secret.py` (C1–C6 + fail-closed) y suite completa (526 passed / cobertura 99.34%).

#### S-03 — Confianza ciega en `X-Forwarded-For`: rate limiting y topes anti-abuso por IP son evadibles

- **ID:** S-03
- **Title:** Rate limiting y límites por IP evadibles mediante `X-Forwarded-For`
- **Severity:** HIGH
- **Confidence:** HIGH
- **Category:** Control de abuso / denegación de servicio / lógica de negocio
- **Affected artifact:** Código (`backend/src/core/rate_limit.py`, `backend/src/modules/carrito/router.py`) y diseño (`adrs/0016`, `adrs/0019`)
- **Location:** `backend/src/core/rate_limit.py:67`, `backend/src/modules/carrito/router.py` (actor guest), `adrs/0019-seguridad-perimetral-iis.md:24-32`
- **Description:** `_client_ip()` sigue tomando el primer valor de `X-Forwarded-For` sin comprobar proxy de confianza; el mismo valor se usa como `ip_address` del actor guest y como clave del techo de reservas. Sin `dynamicIpSecurity`/`rewrite` en `web.config` (S-06), la primera línea de defensa de ADR-0019 no existe.
- **Evidence:**
  - `backend/src/core/rate_limit.py:67` — `forwarded = request.headers.get("X-Forwarded-For")`.
  - `backend/web.config` completo — sin `<rewrite>` ni `<dynamicIpSecurity>` (verificado en este pase).
- **Attack scenario:** Header rotativo → fuerza bruta sin freno en `/auth/login`, checkouts guest con “IP” nueva cada vez, e inflación del diccionario del limitador (S-09).
- **Potential impact:** Credential stuffing, denegación de inventario y agotamiento de memoria del worker único.
- **Existing mitigation:** Rate limiting en aplicación (evadible), topes por sesión guest, TTL de 24 h con purga.
- **Recommended remediation:** Decisión de arquitectura primero (ver Gobernanza): confiar en el header solo desde proxy de confianza, tomar el salto correcto, habilitar los módulos de IIS de ADR-0019; techo global de reservas y límite por cuenta como defensa adicional.
- **Suggested verification:** Tests con/sin proxy de confianza; 429 sostenido aunque el header cambie; verificación en IIS del módulo de restricciones dinámicas.
- **Required change type:** `DESIGN / ADR CHANGE`

#### S-04 — Bypass de pago en entornos no productivos: webhook con secreto público, `PaymentIntent` falso y nuevo endpoint `sandbox-confirmar` — *(REMEDIADO en PR #38 + PR #48, 22/12/2026)*

- **ID:** S-04
- **Title:** Confirmación de pedidos sin pago cuando faltan secretos de Stripe (ampliado con sandbox KAN-33)
- **Severity:** HIGH → **REMEDIADO** (PR #38, 19/12 + PR #48, 22/12/2026)
- **Confidence:** HIGH
- **Category:** Lógica de negocio / integración de pagos / configuración insegura por defecto
- **Affected artifact:** Código (`backend/src/modules/pagos/gateway.py`, `service.py`, `router.py`) y configuración (`backend/.env`, `frontend/vite.config.ts`)
- **Location:** `backend/src/modules/pagos/gateway.py:20,55-60,96-99`, `backend/src/modules/pagos/service.py` (`confirmar_sandbox`), `backend/src/modules/pagos/router.py` (`POST /pagos/{id}/sandbox-confirmar`)
- **Description:** Sin claves reales el checkout genera `pi_test_<uuid>` local y el webhook acepta la firma `whsec_test` fuera de producción. **Nuevo desde el pase 1 (KAN-33):** existe un endpoint autenticado `POST /pagos/{payment_intent_id}/sandbox-confirmar` que confirma o rechaza un pago sin contactar a Stripe. Está bloqueado en `APP_ENV=production` o con clave real (403) y exige prefijo `pi_test_` (400) + pertenencia del intento al usuario, pero en cualquier entorno no productivo expuesto permite confirmar un pedido sin pagar con una sola petición, sin forjar firmas. Además, el frontend siempre aliasa `@stripe/*` a stubs locales (`vite.config.ts:11-18`, incondicional), o sea que ningún build usa Stripe.js real hoy.
- **Evidence:**
  - `gateway.py:20,96-99` — fallback `whsec_test` cuando falta el secreto y `APP_ENV != "production"`.
  - `gateway.py:55-60` — `pi_test_` determinista sin clave.
  - `pagos/router.py` — `sandbox_confirmar_pago` con `Depends(require_user_id)`; `service.py` (`confirmar_sandbox`) — 403 en producción/clave real, 400 si no es `pi_test_`.
  - `frontend/vite.config.ts:11-18` — alias de Stripe siempre a stubs.
  - `backend/.env` — sin `STRIPE_SECRET_KEY` ni `STRIPE_WEBHOOK_SECRET`; `APP_ENV=development`.
- **Attack scenario:** En staging/demo o local expuesto: registro → checkout → `POST /pagos/pi_test_…/sandbox-confirmar {"resultado":"aprobado"}` → pedido confirmado y stock descontado sin pago. Alternativa clásica (firmar con `whsec_test`) sigue vigente.
- **Potential impact:** Fraude directo (pedidos y salida de inventario sin pago) en cualquier entorno mal expuesto; en producción con `APP_ENV` correcto es solo indisponibilidad de pago.
- **Existing mitigation:** Fail-closed en producción (403/False), monto siempre desde BD, HMAC en tiempo constante, tests KAN-33 PCI-safe.
- **Recommended remediation:** Exigir bandera explícita además del entorno (`SANDBOX_PAGOS=true`) para el endpoint y el fallback `whsec_test`; arranque fallido en producción si faltan claves; comprobar `amount`/`currency` del evento contra `Pago`; decidir el camino a Stripe.js real (hoy los stubs son permanentes).
- **Suggested verification:** Test: en `APP_ENV=development` sin bandera, `sandbox-confirmar` devuelve 403; webhook `whsec_test` rechazado sin bandera; arranque en producción sin claves falla.
- **Required change type:** *(cerrado — PR #48, 22/12/2026)*
- **Fix aplicado (PR #38 + PR #48, 22/12/2026):** bandera explícita `SANDBOX_PAGOS=true` (default `false`) para el fallback `whsec_test` y `POST /pagos/{id}/sandbox-confirmar` (PR #38); `amount`/`currency` del webhook validados **fail-closed** contra `Pago` (ausencia/no-coincidencia → no confirma); y claves `STRIPE_SECRET_KEY`/`STRIPE_WEBHOOK_SECRET` obligatorias (no vacías, sin prefijo `REEMPLAZAR`) en `APP_ENV=production` (PR #48). Verificado por `test_s10_abuso_sandbox_pagos.py` y `test_s10_abuso_s04_resto.py` (suite 574 passed / 98.50%). **Pendiente (fuera de código):** decidir el camino a Stripe.js real (stubs permanentes) — decisión de producto/go-live.

### MEDIUM

#### S-06 — Controles perimetrales de ADR-0019 ausentes en `web.config`

- **ID:** S-06
- **Title:** Faltan Dynamic IP Restrictions y URL Rewrite/WAF declarados en ADR-0019
- **Severity:** MEDIUM
- **Confidence:** MEDIUM
- **Category:** Configuración de despliegue / defensa en profundidad
- **Affected artifact:** `backend/web.config` frente a `adrs/0019-seguridad-perimetral-iis.md`
- **Location:** `backend/web.config` (48 líneas), `adrs/0019-seguridad-perimetral-iis.md:24-43`
- **Description:** Sigue sin existir `<dynamicIpSecurity>` ni `<rewrite>` en el `web.config` del repo (re-verificado en este pase). El rate limiting de aplicación es la única capa y es evadible (S-03).
- **Evidence:** `backend/web.config` — solo `requestFiltering` (`:20-33`) y cabeceras (`:36-45`); búsqueda de `dynamicIpSecurity|rewrite` sin resultados.
- **Attack scenario:** Con S-03, un bot fuerza bruta, escanea rutas y satura el catálogo sin que IIS intervenga.
- **Potential impact:** Pérdida de la defensa en profundidad que ADR-0019 justifica por hardware limitado; amplifica S-03/S-07/S-09.
- **Existing mitigation:** Cabeceras y request filtering sí están; worker único detrás de HttpPlatformHandler.
- **Recommended remediation:** Confirmar los módulos a nivel de servidor; si no, añadir las secciones a `web.config` y documentar en el ADR dónde vive cada capa.
- **Suggested verification:** Prueba de límite por IP (403/429 de IIS), prueba de patrón `UNION SELECT` (403) y revisión de `applicationHost.config`.
- **Required change type:** `CODE FIX`

#### S-07 — Endpoints de carga (OCR y reclamos) sin cuota ni rate limit — *(REMEDIADO en PR #44, 20/12/2026)*

- **ID:** S-07
- **Title:** Cargas autenticadas sin throttling permiten DoS de recursos
- **Severity:** MEDIUM → **REMEDIADO** (PR #44, 20/12/2026)
- **Confidence:** HIGH
- **Category:** Agotamiento de recursos / DoS
- **Affected artifact:** Código (`backend/src/main.py`, `modules/ocr/*`, `modules/reclamos/service.py`)
- **Location:** `backend/src/main.py:66-68`, `backend/src/modules/ocr/router.py:50-70`, `backend/src/modules/reclamos/service.py:514-530`
- **Description:** Solo hay middlewares de auth, catálogo y carrito (`main.py:66-68`); `/ocr/recetas` (10 MB, Tesseract/pypdf) y `/reclamos` (2 archivos sin tope por archivo) siguen sin cuota. Worker único.
- **Evidence:** `main.py:66-68` — tres rate limits, ninguno para OCR/reclamos; `ocr/router.py` sin límite de frecuencia; `reclamos/service.py:526-527` — escritura sin `len` ni tope.
- **Attack scenario:** Cuenta abierta sube recetas de 10 MB en bucle → CPU/RAM saturadas, la API deja de responder.
- **Potential impact:** Denegación de servicio del sitio completo con una sola cuenta.
- **Existing mitigation:** 10 MB globales de IIS, validación extensión/MIME, autenticación, concurrencia 2 en el worker.
- **Recommended remediation:** Rate limit por usuario/IP en `/ocr/recetas` (3–5/min, N jobs/día), tope por archivo en reclamos, cola con rechazo 429/503.
- **Suggested verification:** Tests de 429 por cuota OCR y 413 por archivo grande; prueba de carga.
- **Required change type:** *(cerrado — PR #44, 20/12/2026)*
- **Fix aplicado (PR #44, 20/12/2026):** `POST /api/v1/ocr/recetas` con rate limit **3 req/min por usuario (burst 5)** y **tope diario de 20 jobs** (contador en BD) → `429`. El tope por archivo de evidencias de reclamos ya se cubrió en S-14 (PR #42). Verificado por `backend/tests/test_s10_abuso_s07_ocr_cuota.py`.

#### S-08 — *(REMEDIADO en HU-12)* Seed RBAC no destructivo

- **ID:** S-08
- **Severity:** MEDIUM → **REMEDIADO** (verificado 18/12/2026)
- **Category:** Configuración insegura / gestión de identidades
- **Location:** `backend/src/modules/despacho/seed.py:78-126,178-186`
- **Description:** El seed ahora es bootstrap: solo crea cuentas si no existe ningún `admin` activo, nunca sobrescribe rol/estado/contraseña (`seed.py:81`) y emite auditoría `seed_bootstrap_usuario` (`:121-131`). `ensure_seed_users_once` evita re-ejecución.
- **Required change type:** *(cerrado — sin acción)*

#### S-09 — Estructuras en memoria sin cota: limitador por IP y locks por actor — *(REMEDIADO en PR #44, 20/12/2026)*

- **ID:** S-09
- **Title:** `RateLimiter._requests` y `_actor_locks` crecen sin límite
- **Severity:** MEDIUM → **REMEDIADO** (PR #44, 20/12/2026)
- **Confidence:** HIGH
- **Category:** Agotamiento de recursos / memory leak
- **Affected artifact:** `backend/src/core/rate_limit.py`, `backend/src/modules/carrito/service.py`
- **Location:** `backend/src/core/rate_limit.py:38-50`
- **Description:** `_requests` sigue siendo un `Dict` sin purga de claves vencidas ni cota; con S-03 (IP controlada) el número de claves es ilimitado y el worker es único.
- **Evidence:** `rate_limit.py:38` — `self._requests: Dict[str, Tuple[float, int]] = {}`; `:44-50` solo get/asignación, sin purga.
- **Attack scenario:** Peticiones con `X-Forwarded-For` aleatorio → crecimiento sostenido de RSS hasta reciclar el proceso.
- **Potential impact:** Degradación progresiva y caída del worker único; combinado con S-07 permite DoS con poca tráfico.
- **Existing mitigation:** Ventana fija, `threading.Lock`, TTL de actores, purga de carritos.
- **Recommended remediation:** Estructura con expiración y cota (LRU/TTL con tamaño máximo o purga periódica); acotar `_actor_locks`.
- **Suggested verification:** Test de cota: tras N claves el tamaño no supera el máximo y las vencidas se eliminan; prueba de carga con RSS estable.
- **Required change type:** *(cerrado — PR #44, 20/12/2026)*
- **Fix aplicado (PR #44, 20/12/2026):** `RateLimiter`/`TokenBucketLimiter` con `max_entries=10000` (evicción: purga de vencidas + LRU) y `_actor_locks` acotado a 10000 con TTL 3600s + LRU. Verificado por `backend/tests/test_s10_abuso_s09_memoria.py` + inspección del diff (`_actor_locks`).

#### S-10 — Gate de cobertura y pruebas de abuso *(parcialmente resuelto)*

- **ID:** S-10
- **Severity:** MEDIUM
- **Confidence:** HIGH
- **Category:** Aseguramiento / proceso
- **Affected artifact:** `.github/workflows/ci.yml`, `backend/tests/*`
- **Location:** `.github/workflows/ci.yml` (gate `--cov-fail-under=85`, 5 objetivos)
- **Description:** **Resuelto parcialmente:** el CI sí instala `pytest-cov` y exige ≥85% agregado sobre `rbac`, `rate_limit`, `usuarios`, `auth`, `pagos` (98% actual), con `--cov-report=term-missing`; SAST y auditorías también corren. **Sigue faltando:** no existen tests para los vectores de abuso de S-01…S-04 (búsqueda en `backend/tests/` sin coincidencias para `guest_session_id=user:`, firmas con `whsec_test` maliciosas, token firmado con el default rechazado en producción, `X-Forwarded-For` rotado).
- **Evidence:** PR #27 (gate) y `backend/tests/test_hu12_gate_*`; grep de vectores de abuso S-01…S-04 sin resultados.
- **Potential impact:** Las correcciones de S-01…S-04 podrían regresarse sin que nada lo detecte.
- **Recommended remediation:** Añadir los tests de abuso como red de seguridad permanente junto con cada fix.
- **Suggested verification:** Un PR que reintroduzca el secreto por defecto o quite la firma de la cookie debe fallar el CI.
- **Required change type:** `TEST FIX`

#### S-11 — Reservas de 24 h sin pago y sin techo por cuenta autenticada

- **ID:** S-11
- **Title:** Denegación de inventario mediante cuentas autenticadas que reservan sin comprar
- **Severity:** MEDIUM
- **Confidence:** HIGH
- **Category:** Lógica de negocio / abuso de funcionalidad / requisito
- **Affected artifact:** Código (`backend/src/modules/carrito/service.py`) y requisito (`adrs/0016`)
- **Location:** `backend/src/modules/carrito/service.py:279-299`, `adrs/0016-anti-abuso-carrito-guest.md:52-53`
- **Description:** Sin cambios desde el pase 1: el autenticado reserva stock con TTL de 24 h sin tope de SKUs ni de reservas concurrentes por cuenta; ADR-0016 deja los topes “a definir por PM/BA”.
- **Evidence:** `carrito/service.py` — `reserva_expira_en = utcnow() + 24 h`; tope 3 u/SKU para todos, sin techo de SKUs.
- **Attack scenario:** 20 cuentas con correos desechables reservan el stock crítico a diario sin pagar.
- **Potential impact:** Desabastecimiento de medicamentos esenciales y pérdida de ventas.
- **Existing mitigation:** Tope 3 u/SKU, TTL y purga programada.
- **Recommended remediation:** Decisión de producto (ver Gobernanza): topes por cuenta, reservas concurrentes, exigencia de inicio de pago.
- **Suggested verification:** Casos de aceptación con topes; 409/429 al superar el techo.
- **Required change type:** `PRODUCT / REQUIREMENT CHANGE`

### LOW

#### N-01 — Vulnerabilidad moderada en dependencia de build `node-semver` (nuevo en este pase) — *(REMEDIADO en PR #42, 20/12/2026)*

- **ID:** N-01
- **Title:** ReDoS en `node-semver` (GHSA-rfgr-cjwv-66j6) vía dependencias transitivas de build
- **Severity:** LOW → **REMEDIADO** (PR #42, 20/12/2026)
- **Confidence:** HIGH
- **Category:** Dependencias / supply chain
- **Affected artifact:** `frontend/package.json` (árbol `node_modules/semver`)
- **Location:** salida de `npm audit --audit-level=low` (18/12/2026): “node-semver has Regular Expression Denial of Service (ReDoS) in range parsing … fix available via `npm audit fix`”
- **Description:** `npm audit` reporta 1 moderado en `node-semver`, transitiva del tooling de build. No se empaqueta en el bundle del navegador; el vector requiere que un proceso de build reciba rangos de versión maliciosos de fuente no confiable.
- **Evidence:** salida literal de `npm audit`; `pip_audit` limpio.
- **Potential impact:** DoS en CI/build si un paquete malicioso publica rangos manipulados; sin impacto en runtime del usuario.
- **Existing mitigation:** No forma parte del código servido; Dependabot activo.
- **Recommended remediation:** `npm audit fix` en una ventana de mantenimiento (no ejecutado aquí: el pase no modifica el proyecto) o esperar la siguiente actualización de Dependabot.
- **Suggested verification:** `npm audit` sin hallazgos tras el fix.
- **Required change type:** *(cerrado — PR #42, 20/12/2026)*
- **Fix aplicado (PR #42, 20/12/2026):** `node-semver` ya fue eliminado del árbol de dependencias por Dependabot; sin cambios en `frontend/`. Verificado: `npm audit --audit-level=low` → 0 vulnerabilidades.

#### S-12 — Credenciales por defecto de MySQL, RabbitMQ y Meilisearch embebidas como defaults — *(REMEDIADO en PR #42, 20/12/2026)*

- **ID:** S-12
- **Title:** Defaults de credenciales conocidas para servicios internos
- **Severity:** LOW → **REMEDIADO** (PR #42, 20/12/2026)
- **Confidence:** HIGH
- **Category:** Secretos / configuración insegura por defecto
- **Location:** `backend/src/config.py:22,29,45` (`ecommerce_pass`, `guest:guest@localhost:5672`, API key de Meilisearch vacía)
- **Description:** Sin cambios desde el pase 1; el impacto depende del aislamiento de red, no verificable desde el repo.
- **Attack scenario:** Despliegue que omita `MYSQL_PASSWORD`/`RABBITMQ_URL` queda accesible con credenciales públicas si el puerto se expone.
- **Potential impact:** Acceso a datos de pedidos/usuarios/salud si falla el aislamiento; publicación/consumo de eventos falsos.
- **Existing mitigation:** `.env` ignorado; `AGENTS.md` §8 exige loopback; pool acotado.
- **Recommended remediation:** Sin defaults en producción (fallar al iniciar); valores actuales solo para desarrollo.
- **Suggested verification:** Arranque en producción sin credenciales → fallo; `netstat`/firewall confirman loopback.
- **Required change type:** *(cerrado — PR #42, 20/12/2026)*
- **Fix aplicado (PR #42, 20/12/2026):** `Settings` valida credenciales en `APP_ENV=production` (fail-closed): `MYSQL_PASSWORD` ausente/vacío/`ecommerce_pass`, `RABBITMQ_URL` ausente/vacío/default o `guest:guest`, `MEILISEARCH_API_KEY` vacía → excepción de arranque. Development conserva defaults. Verificado por `backend/tests/test_s10_abuso_s12_credenciales.py`.

#### S-13 — Token de acceso en `localStorage` — *(REMEDIADO en PR #46, 22/12/2026)*

- **ID:** S-13
- **Title:** JWT accesible desde JavaScript en el navegador
- **Severity:** LOW → **REMEDIADO** (PR #46, 22/12/2026)
- **Confidence:** HIGH
- **Category:** Manejo de sesión en cliente
- **Location:** `frontend/src/store/useAuthStore.ts:20,24,28`
- **Description:** Sin cambios: el token sigue en `localStorage`; cualquier XSS futura lo exfiltraría (TTL 1 h).
- **Evidence:** `useAuthStore.ts:20` (`localStorage.setItem('access_token', …)`), `:28` (lectura).
- **Potential impact:** Robo de sesión de cliente o backoffice.
- **Existing mitigation:** CSP estricta (backend y `frontend/web.config`), sin sinks XSS en el frontend, TTL 1 h + revocación S-05.
- **Recommended remediation:** Cookie `HttpOnly; Secure; SameSite=Strict` con CSRF, o Bearer en memoria + refresh token.
- **Suggested verification:** Token ilegible desde consola tras la migración; tests de CSRF.
- **Required change type:** *(cerrado — PR #46, 22/12/2026)*
- **Fix aplicado (PR #46, 22/12/2026) — ⚠️ CAMBIO QUE ROMPE el auth del frontend:** token JWT fuera de `localStorage`, ahora en cookie `access_token` (HttpOnly, `SameSite=Strict`, `Secure` en prod, `Max-Age=3600`) + CSRF double-submit (cookie `csrf_token` no-HttpOnly + header `X-CSRF-Token`, `403` «CSRF token inválido o ausente.»). Precedencia **Bearer-first** (decisión humana): `Authorization` Bearer → sin CSRF; cookie-only → con CSRF. Nuevo `POST /auth/logout`. Frontend con `credentials:'include'`. Verificado: backend 558 passed/98.77%, frontend 254 passed. **Nota:** el borrado físico de la cookie en el navegador queda `NO VERIFICADO` (se verifica `Max-Age=0`).

#### S-14 — Evidencias de reclamos bajo la raíz del sitio y sin tope por archivo — *(REMEDIADO en PR #42, 20/12/2026)*

- **ID:** S-14
- **Title:** Almacenamiento de evidencias con validación solo por extensión/MIME declarado
- **Severity:** LOW → **REMEDIADO** (PR #42, 20/12/2026)
- **Confidence:** MEDIUM
- **Category:** Manejo de archivos / exposición de datos
- **Location:** `backend/src/modules/reclamos/service.py:53,526-527`, `.gitignore`
- **Description:** Sin cambios: `UPLOADS_DIR = Path(os.getcwd()) / "uploads" / "reclamos"` sigue bajo la raíz del sitio; `uploads/` sigue sin estar en `.gitignore` (verificado en este pase).
- **Evidence:** `reclamos/service.py:53`; `git check-ignore backend/uploads` sin resultados.
- **Potential impact:** Exposición de PII si cambia la configuración de IIS; consumo de disco; artefactos de prueba podrían colarse en commits.
- **Existing mitigation:** Descarga autenticada con verificación de pertenencia; nombres UUID; 10 MB globales.
- **Recommended remediation:** Guardar fuera de la raíz web; validar magic bytes; tope por archivo; añadir `uploads/` a `.gitignore`.
- **Suggested verification:** Acceso directo a `/uploads/…` → 404/403; archivo inválido → rechazo; 413 al superar tope.
- **Required change type:** *(cerrado — PR #42, 20/12/2026)*
- **Fix aplicado (PR #42, 20/12/2026):** validación de magic bytes (JPEG/PNG/PDF) + tope de 5 MB por archivo (`413`) en `reclamos/service.py`; `backend/uploads/` añadido a `.gitignore` (LEAD). Verificado por `backend/tests/test_s10_abuso_s14_archivos.py`. **Fuera de alcance (pendiente despliegue):** mover `UPLOADS_DIR` fuera de la raíz web.

#### S-15 — *(REMEDIADO, KAN-27)* IIS rechazaba `PATCH`

- **ID:** S-15
- **Severity:** LOW → **REMEDIADO** (verificado 18/12/2026)
- **Category:** Configuración / disponibilidad
- **Location:** `backend/web.config:30` (`<add verb="PATCH" allowed="true" />`), `backend/src/main.py` (CORS `allow_methods` con PATCH)
- **Description:** Ambos PATCH (carrito e inventario) quedan permitidos en IIS y CORS; tests KAN-27 de regresión.
- **Required change type:** *(cerrado — sin acción)*

### INFO

#### S-16 — Superficie de información expuesta sin autenticación (docs, OpenAPI, health) — *(REMEDIADO en PR #42, 20/12/2026)*

- **ID:** S-16
- **Title:** Documentación OpenAPI y estado de infraestructura públicos
- **Severity:** INFO → **REMEDIADO** (PR #42, 20/12/2026)
- **Confidence:** HIGH
- **Category:** Divulgación de información
- **Location:** `backend/src/main.py:56-58`, `backend/src/modules/health/router.py`
- **Description:** Sin cambios: `/docs`, `/redoc`, `/api/v1/openapi.json` y `/api/v1/health` (con estado de MySQL/RabbitMQ) siguen públicos y sin condicionar a `APP_ENV`.
- **Evidence:** `main.py:56-58` — `docs_url="/docs"` etc. sin condición.
- **Potential impact:** Reconocimiento del contrato completo y del estado de infraestructura.
- **Existing mitigation:** No expone datos de negocio ni versiones.
- **Recommended remediation:** `docs_url=None` en producción; `/health` público solo `{"status":"ok"}`.
- **Suggested verification:** En producción `/docs` → 404 y `/health` sin detalle.
- **Required change type:** *(cerrado — PR #42, 20/12/2026)*
- **Fix aplicado (PR #42, 20/12/2026):** en `APP_ENV=production`, `docs_url=None`/`redoc_url=None`/`openapi_url=None` (404) y `GET /api/v1/health` devuelve `{"status":"ok"}` sin sondeo. Development conserva docs + health detallado. Verificado por `backend/tests/test_s10_abuso_s16_superficie.py`.

#### S-17 — *(RESUELTO, DA-05)* Claim `scopes` decorativo

- **ID:** S-17
- **Severity:** INFO → **RESUELTO** (verificado 18/12/2026)
- **Category:** Autorización / alineación con el diseño
- **Location:** `adrs/0004-contratos-api.md` (RBAC por rol predefinido, enmienda DA-05 de CC-01 v1.2)
- **Description:** La decisión DA-05 (aprobada por el humano, CC-01 `v1.2`) fija RBAC por rol predefinido y actualiza ADR-0004; el claim `scopes` queda como alias del rol y la divergencia contrato/código se cierra.
- **Required change type:** *(cerrado — sin acción)*

## Prioridad

1. **S-01 (JWT por defecto)** — sigue siendo la puerta de entrada total; ahora da acceso también a la gestión de usuarios de HU-12.
2. **S-02 (IDOR de carrito)** — arreglo localizado, no depende de infraestructura.
3. **S-03 (XFF) + S-06 (IIS)** — requieren la decisión de topología (Gobernanza) y habilitan S-09/S-11 y la fuerza bruta.
4. **S-04 (bypass de pago)** — añadir bandera explícita de sandbox además del chequeo de entorno; decidir el camino a Stripe.js real (hoy permanente en stubs).
5. **S-07 (cargas sin cuota)** y **S-09 (memoria sin cota)** — caminos cortos a caída del worker único.
6. **S-10 restante** — tests de abuso de S-01…S-04 como red permanente.
7. **N-01** — `npm audit fix` en la próxima ventana de mantenimiento.
8. **S-11** — decisión de producto; puede esperar al cierre del MVP.
9. **S-12…S-14** — higiene de configuración (S-14: añadir `uploads/` a `.gitignore` es de bajo riesgo).
10. **S-16** — ajuste de superficie.

## Gobernanza / Decisión requerida

**✅ DECIDIDOS el 18/12/2026 (aprobación humana: "recomendado en todos" para ambos). Formalización: `PRD.md` (`PA-13`, `RF-03.7`), `adrs/0019` §6 y `adrs/0016`.**

- **S-03 — `DESIGN / ADR CHANGE` — ✅ DECIDIDO (18/12/2026).** *Decisión:* confiar en `X-Forwarded-For` solo cuando el peer sea proxy de confianza (loopback/ARR), tomando el último salto; si llega directo, ignorar el header. Habilitar en el servidor IIS real `DynamicIpRestrictions` (W-01) + URL Rewrite con exclusión de `q` (W-06) de ADR-0019 en ventana de mantenimiento (**hoy `NO VERIFICADO`**). Defensas extra en código: techo global de reservas guest + límite de intentos por cuenta. *(Pregunta original: cómo llega la IP real a través de IIS/HttpPlatformHandler.)*
- **S-11 — `PRODUCT / REQUIREMENT CHANGE` — ✅ DECIDIDO (18/12/2026).** *Decisión:* 10 SKUs distintos / 30 unidades totales por carrito autenticado (mantiene 3 u/SKU), una sola reserva activa por cuenta, **no** exigir inicio de pago para reservar (solo topes), límite de cuentas por email/dominio diferido a monitoreo post-lanzamiento. *(Pregunta original: los topes "a definir por PM/BA" en ADR-0016.)*

No hay findings marcados como `ACCEPT RISK`: ninguno de los riesgos identificados se propone aceptar sin tratamiento. El resto son `CODE FIX` (S-01, S-02, S-04, S-06, S-07, S-09, S-12, S-13, S-14, S-16), `TEST FIX` (S-10) o `PROCESS / HARNESS CHANGE` (N-01).
