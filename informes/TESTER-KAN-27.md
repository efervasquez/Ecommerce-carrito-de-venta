# Informe de Entrega — TESTER (KAN-27 / UX-T-IIS)

**Unidad:** `KAN-27` (`UX-T-IIS`) — Pre-despliegue IIS: `frontend/web.config` (SPA fallback + `.woff2` + caché/CSP) y habilitación de verbo `PATCH` (`backend/web.config` + CORS `S-15`)  
**Documento base:** `contratos/CONTRATO-KAN-27.md` (v1.0, Aprobado 2026-12-14)  
**Tipo de tarea:** Configuración IIS + Fix CORS / Request Filtering Backend (en paralelo en caja negra con DEV)  
**Rama:** `feat/kan-27-pre-despliegue-iis-patch`  
**Autor:** Agente TESTER (caja negra estricta; no se inspeccionó el código nuevo del DEV)  

---

## 1. Matriz de cobertura (`backend/tests/test_kan27_iis_patch.py` — 12 tests)

| Sección del contrato (`CONTRATO-KAN-27.md` v1.0) | Prueba | Resultado |
|---|---|---|
| **§3 Preflight CORS `OPTIONS` `PATCH` origen permitido (`http://localhost:5173`) → `200 OK`, `Access-Control-Allow-Origin`, `Access-Control-Allow-Credentials: true`, `Access-Control-Allow-Methods` con `PATCH` y verbos preservados (3 endpoints)** | `TestKan27CorsPatchPreflight::test_preflight_options_patch_desde_origen_permitido_retorna_200` (`/api/v1/carrito/items/1`, `/api/v1/despacho/pedidos/BL-1/estado`, `/api/v1/backoffice/productos/1/stock`) | **PASS** (3/3) |
| **§3 Preflight CORS `OPTIONS` `PATCH` origen NO permitido (`https://evil.example.com`) → `400` sin `Access-Control-Allow-Origin` (3 endpoints)** | `TestKan27CorsPatchPreflight::test_preflight_options_patch_desde_origen_no_permitido_retorna_400` (3 endpoints) | **PASS** (3/3) |
| **§2 `backend/web.config` XML — `<verbs allowUnlisted="false">` con `PATCH` + `GET`/`POST`/`PUT`/`DELETE`/`OPTIONS` (`allowed="true"`), `<requestLimits>`, `<handlers>` y `<httpPlatform>`** | `TestKan27BackendWebConfig::test_backend_web_config_habilita_patch_y_preserva_verbos_y_limites` | **PASS** |
| **§2 `backend/web.config` XML — Cabeceras `ADR-0019` (`remove X-Powered-By`, HSTS, `nosniff`, `DENY`, `Referrer-Policy`, CSP Stripe sin Google Fonts ni `blob:`)** | `TestKan27BackendWebConfig::test_backend_web_config_preserva_cabeceras_adr0019` | **PASS** |
| **§1 `frontend/web.config` XML — Regla SPA fallback `Rewrite` → `/index.html` (`stopProcessing="true"`, `MatchAll`, `IsFile`/`IsDirectory` `negate="true"`, exclusión `{REQUEST_URI}` de `/api/` verificada por regex contra rutas API y SPA)** | `TestKan27FrontendWebConfig::test_frontend_web_config_existe_y_define_spa_fallback_excluyendo_api` | **PASS** |
| **§1 `frontend/web.config` XML — `<staticContent>` con `<remove fileExtension=".woff2" />` precediendo a `<mimeMap fileExtension=".woff2" mimeType="font/woff2" />`** | `TestKan27FrontendWebConfig::test_frontend_web_config_declara_mime_woff2_con_remove_previo` | **PASS** |
| **§1 `frontend/web.config` XML — Caché diferenciada: `<location path="assets">` (`public`, `max-age=31536000`, `immutable`) y `<location path="index.html">` (`no-cache`)** | `TestKan27FrontendWebConfig::test_frontend_web_config_define_cache_diferenciada_assets_e_index_html` | **PASS** |
| **§1 `frontend/web.config` XML — Cabeceras `ADR-0019`/`ADR-0021` y CSP completa (`font-src 'self'`, Stripe) sin `fonts.googleapis.com`, `fonts.gstatic.com` ni `blob:`** | `TestKan27FrontendWebConfig::test_frontend_web_config_declara_cabeceras_adr0019_y_csp_sin_cdn_ni_blob` | **PASS** |

### No-regresión de prueba base ejecutada (sin modificar)

| Archivo existente | # Tests | Resultado |
|---|---:|---|
| `backend/tests/test_config.py` | 3 | **PASS** |

---

## 2. Cómo se corren las pruebas

```powershell
cd backend
.\.venv\Scripts\python.exe -m pytest tests/test_kan27_iis_patch.py tests/test_config.py -v --color=no
```

*(Sin dependencia de RabbitMQ ni MySQL activos; el preflight CORS se ejecuta vía `httpx.AsyncClient(ASGITransport(app=create_app()))`.)*

---

## 3. Evidencia de ejecución

```text
cd backend
.\.venv\Scripts\python.exe -m pytest tests/test_kan27_iis_patch.py tests/test_config.py -v --color=no

tests\test_kan27_iis_patch.py::TestKan27CorsPatchPreflight::test_preflight_options_patch_desde_origen_permitido_retorna_200[/api/v1/carrito/items/1] PASSED
tests\test_kan27_iis_patch.py::TestKan27CorsPatchPreflight::test_preflight_options_patch_desde_origen_permitido_retorna_200[/api/v1/despacho/pedidos/BL-1/estado] PASSED
tests\test_kan27_iis_patch.py::TestKan27CorsPatchPreflight::test_preflight_options_patch_desde_origen_permitido_retorna_200[/api/v1/backoffice/productos/1/stock] PASSED
tests\test_kan27_iis_patch.py::TestKan27CorsPatchPreflight::test_preflight_options_patch_desde_origen_no_permitido_retorna_400[/api/v1/carrito/items/1] PASSED
tests\test_kan27_iis_patch.py::TestKan27CorsPatchPreflight::test_preflight_options_patch_desde_origen_no_permitido_retorna_400[/api/v1/despacho/pedidos/BL-1/estado] PASSED
tests\test_kan27_iis_patch.py::TestKan27CorsPatchPreflight::test_preflight_options_patch_desde_origen_no_permitido_retorna_400[/api/v1/backoffice/productos/1/stock] PASSED
tests\test_kan27_iis_patch.py::TestKan27BackendWebConfig::test_backend_web_config_habilita_patch_y_preserva_verbos_y_limites PASSED
tests\test_kan27_iis_patch.py::TestKan27BackendWebConfig::test_backend_web_config_preserva_cabeceras_adr0019 PASSED
tests\test_kan27_iis_patch.py::TestKan27FrontendWebConfig::test_frontend_web_config_existe_y_define_spa_fallback_excluyendo_api PASSED
tests\test_kan27_iis_patch.py::TestKan27FrontendWebConfig::test_frontend_web_config_declara_mime_woff2_con_remove_previo PASSED
tests\test_kan27_iis_patch.py::TestKan27FrontendWebConfig::test_frontend_web_config_define_cache_diferenciada_assets_e_index_html PASSED
tests\test_kan27_iis_patch.py::TestKan27FrontendWebConfig::test_frontend_web_config_declara_cabeceras_adr0019_y_csp_sin_cdn_ni_blob PASSED
tests\test_config.py::test_settings_loads_from_environment_variables PASSED
tests\test_config.py::test_settings_no_hardcoded_credentials_in_source PASSED
tests\test_config.py::test_settings_override_via_monkeypatch PASSED

============================= 15 passed in 2.30s ==============================
```

---

## 4. `NO VERIFICADO`

- Ejecución en vivo bajo un sitio real de IIS 10 Windows (`URL Rewrite 2.1`, `HttpPlatformHandler`, `Dynamic IP Restrictions`) y revisión de contenido de `infra/IIS-FRONTEND-DEPLOY.md`, Bandit (`-m bandit -r src -ll -q`), `frontend npm test` y `npm run build` corresponden al LEAD en `veredicto`.

---

## 5. Alcance respetado

- Rutas creadas exclusivamente dentro de la propiedad del rol `TESTER`:
  - `backend/tests/test_kan27_iis_patch.py`
  - `informes/TESTER-KAN-27.md`
- No se modificaron `backend/tests/test_config.py`, `backend/src/**`, `backend/web.config`, `frontend/web.config`, `infra/**` ni `SECURITY-REPORT.md`.
- No se realizó `push` ni `merge`.
