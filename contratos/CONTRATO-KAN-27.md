# CONTRATO — KAN-27 [UX-T-IIS] Pre-despliegue IIS: `frontend/web.config` (SPA fallback + `.woff2` + cache/CSP) y habilitación de verbo `PATCH` (`backend/web.config` + CORS `S-15`)

**Tipo:** Configuración de despliegue IIS + Fix CORS / Request Filtering Backend (`DT-08` / `S-15`)  
**Versión:** v1.0  
**Estado:** Aprobado (2026-12-13, pre-aprobación humana sobre criterios ratificados del Gate Humano 13/12/2026)  
**Origen:** Jira `KAN-27` (`UX-T-IIS`, Épica `KAN-18`) · `docs/aq/EVALUACION-ARCH-REDISENO-UX.md` (§3.3 y `DT-08`) · `adrs/0019-seguridad-perimetral-iis.md` · `adrs/0021-arquitectura-ui-design-system.md`

---

## Paquete de contexto

| Fuente | Por qué entra |
|---|---|
| Jira `KAN-27` (`UX-T-IIS`) | Crear `frontend/web.config` para `frontend/dist/` en IIS 10 (SPA fallback excluyendo `/api/`, MIME `font/woff2`, caché `immutable` en `/assets/*` y `no-cache` en `index.html`, cabeceras de seguridad / CSP de `ADR-0019`); habilitar `PATCH` en `backend/web.config` (`S-15`) y `backend/src/main.py:80` (`CORSMiddleware`); añadir pruebas de verificación y documentación de despliegue. |
| `docs/aq/EVALUACION-ARCH-REDISENO-UX.md` §3.3 (`L294-308`) y `DT-08` (`L326`) | Evidencia exacta de los 3 endpoints `PATCH` activos (`carrito/items/{producto_id}`, `despacho/pedidos/{numero}/estado`, `backoffice/productos/{id}/stock`) y requisitos del artefacto IIS estático para las 22 rutas `BrowserRouter` + fuentes `.woff2` self-hosted. |
| `adrs/0019-seguridad-perimetral-iis.md` (`L55-74`) y `backend/web.config` (`L1-47`) | Cabeceras perimetrales exactas (HSTS, `nosniff`, `DENY`, `Referrer-Policy`, CSP con Stripe y sin Google Fonts ni `blob:`) y `requestFiltering/verbs` actual sin `PATCH`. |
| `backend/src/main.py` (`L75-83`) | `CORSMiddleware` actual con `allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"]` omitiendo `"PATCH"`. |

---

## Interfaz observable

### 1. Nuevo artefacto `frontend/web.config` (IIS 10 para SPA Vite `frontend/dist/`)
- Archivo XML bien formado (`<?xml version="1.0" encoding="utf-8"?>`, raíz `<configuration>` con `<system.webServer>`).
- **Regla URL Rewrite SPA fallback (`<rewrite><rules>`):**
  - Al menos una regla `<rule ... stopProcessing="true">` con `<match url=".*" />` y `<conditions logicalGrouping="MatchAll">` que exige:
    1. `{REQUEST_FILENAME}` `matchType="IsFile"` `negate="true"`
    2. `{REQUEST_FILENAME}` `matchType="IsDirectory"` `negate="true"`
    3. Exclusión de `/api/` mediante `{REQUEST_URI}` con patrón que excluya `/api` / `/api/...` (ej. `pattern="^/api(/|$)"` con `negate="true"`).
  - Acción `<action type="Rewrite" url="/index.html" />`.
- **MIME type explícito `.woff2` (`<staticContent>`):**
  - `<remove fileExtension=".woff2" />`
  - `<mimeMap fileExtension=".woff2" mimeType="font/woff2" />`
- **Políticas de caché diferenciadas (`<location>`):**
  - `<location path="assets">`: cabecera `Cache-Control` conteniendo `public`, `max-age=31536000` e `immutable`.
  - `<location path="index.html">`: cabecera `Cache-Control` conteniendo `no-cache`.
- **Cabeceras de seguridad perimetral (`<httpProtocol><customHeaders>` en raíz `<system.webServer>`):**
  - `<remove name="X-Powered-By" />`
  - `Strict-Transport-Security` = `max-age=31536000; includeSubDomains`
  - `X-Content-Type-Options` = `nosniff`
  - `X-Frame-Options` = `DENY`
  - `Referrer-Policy` = `strict-origin-when-cross-origin`
  - `Content-Security-Policy` compatible con `ADR-0019` y `ADR-0021`: incluye `default-src 'self'`, `script-src 'self' https://js.stripe.com`, `frame-src 'self' https://js.stripe.com https://hooks.stripe.com`, `connect-src 'self' https://api.stripe.com`, `img-src 'self' data: https:`, `style-src 'self' 'unsafe-inline'`, `font-src 'self'`; **prohibidos** `fonts.googleapis.com`, `fonts.gstatic.com` y `blob:`.

### 2. Habilitación del verbo HTTP `PATCH` en `backend/web.config` (`S-15`)
- XML bien formado.
- En `<security><requestFiltering><verbs allowUnlisted="false">`, incluir `<add verb="PATCH" allowed="true" />` preservando intactos los verbos existentes (`GET`, `POST`, `PUT`, `DELETE`, `OPTIONS`), `<requestLimits maxAllowedContentLength="10485760" maxQueryString="4096" maxUrl="4096" />`, `<handlers>`, `<httpPlatform>` y todas las cabeceras de `<httpProtocol><customHeaders>`.

### 3. Habilitación del verbo HTTP `PATCH` en `backend/src/main.py` (`CORSMiddleware`)
- En `backend/src/main.py:80`, `allow_methods` debe incluir `"PATCH"` junto con `["GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"]`, preservando `allow_origins=settings.cors_origins`, `allow_credentials=True`, `allow_headers=["*"]` y `expose_headers=["X-Correlation-ID"]`.
- **Comportamiento observable en preflight CORS (`OPTIONS`):**
  - Desde un origen autorizado en `settings.cors_origins` (ej. `http://localhost:5173`), una solicitud `OPTIONS` con cabeceras `Origin: http://localhost:5173` y `Access-Control-Request-Method: PATCH` hacia:
    - `/api/v1/carrito/items/1`
    - `/api/v1/despacho/pedidos/BL-1/estado`
    - `/api/v1/backoffice/productos/1/stock`
    devuelve **`200 OK`**, `Access-Control-Allow-Origin: http://localhost:5173` y `Access-Control-Allow-Methods` conteniendo `PATCH` (además de `GET`, `POST`, `PUT`, `DELETE`, `OPTIONS`).
  - Desde un origen **no autorizado** (ej. `https://evil.example.com`), una solicitud `OPTIONS` con `Access-Control-Request-Method: PATCH` devuelve **`400`** y **no** emite `Access-Control-Allow-Origin`.

### 4. Documentación operativa de despliegue IIS (`infra/IIS-FRONTEND-DEPLOY.md`)
- Crear guía operativa en `infra/IIS-FRONTEND-DEPLOY.md` (ruta propiedad de `DEV` según `AGENTS.md`, sin tocar `docs/**`) describiendo:
  - Build de producción (`cd frontend && npm run build`) y publicación de `frontend/dist/` + `frontend/web.config` en IIS 10.
  - Prerrequisitos IIS 10 (`URL Rewrite 2.1`, `HttpPlatformHandler`, `Dynamic IP Restrictions` de `ADR-0019`).
  - Verificación post-despliegue de recarga SPA (ej. `/catalogo`, `/backoffice/despacho`), MIME `font/woff2`, caché `immutable` en `/assets/*` / `no-cache` en `index.html`, y preflight CORS + verbo `PATCH` hacia el backend.

---

## Nombres que no se negocian

| Tipo | Valor exacto | Origen |
|---|---|---|
| Archivo nuevo IIS frontend | `frontend/web.config` | Jira `KAN-27`, `DT-08` |
| Verbo habilitado | `PATCH` en `backend/web.config` (`requestFiltering/verbs`) y `backend/src/main.py` (`CORSMiddleware` `allow_methods`) | Jira `KAN-27`, `S-15`, `EVALUACION-ARCH-REDISENO-UX.md:304-306` |
| MIME `.woff2` | `fileExtension=".woff2"`, `mimeType="font/woff2"` | `EVALUACION-ARCH-REDISENO-UX.md:300` |
| Endpoints `PATCH` verificados | `/api/v1/carrito/items/1`, `/api/v1/despacho/pedidos/BL-1/estado`, `/api/v1/backoffice/productos/1/stock` | Jira `KAN-27` |
| Guía operativa IIS | `infra/IIS-FRONTEND-DEPLOY.md` | `AGENTS.md` (Propiedad de rutas `infra/**`) |

---

## Pruebas existentes que siguen en verde

```powershell
cd backend
.\.venv\Scripts\python.exe -m pytest tests/test_kan27_iis_patch.py tests/test_config.py -v --color=no
.\.venv\Scripts\python.exe -m bandit -r src -ll -q
cd ..\frontend
npm test
npm run build
```

*(Base a preservar: `backend/tests/test_config.py` + `frontend` 26 archivos / 192 tests PASS + `npm run build` EXIT 0.)*

---

## Rutas de cada rol

| Rol | Rutas | Origen |
|---|---|---|
| **TESTER** | `backend/tests/test_kan27_iis_patch.py`, `informes/TESTER-KAN-27.md` | `AGENTS.md` |
| **DEV** | `frontend/web.config` *(autorizado por Jira `KAN-27` / `DT-08`)*, `backend/web.config`, `backend/src/main.py`, `infra/IIS-FRONTEND-DEPLOY.md`, `informes/DEV-KAN-27.md` | `AGENTS.md` + Jira `KAN-27` |
| **Solo LEAD / humano** | `contratos/CONTRATO-KAN-27.md`, `informes/VEREDICTO-KAN-27.md` | `AGENTS.md` |

*(No modificar `docs/**`, `adrs/**`, `frontend/src/**`, `frontend/package.json` ni `SECURITY-REPORT.md`.)*

---

## Changelog

| Versión | Fecha | Cambio | Motivo | Aprobado por |
|---|---|---|---|---|
| v1.0 | 2026-12-14 | Contrato inicial `KAN-27` (`UX-T-IIS` Pre-despliegue IIS + verbo `PATCH`) | Pre-aprobación humana (13/12/2026) sobre `DT-08`, `S-15`, `ADR-0019` y `ADR-0021` | Usuario humano (pre-aprobado 13/12/2026) |
