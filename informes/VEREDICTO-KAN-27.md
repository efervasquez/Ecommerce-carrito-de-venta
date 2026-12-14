# VEREDICTO — KAN-27 [UX-T-IIS] Pre-despliegue IIS: `frontend/web.config` (SPA fallback + `.woff2` + caché/CSP) y verbo `PATCH` (`S-15`)

**Unidad de trabajo:** `KAN-27` (`UX-T-IIS`, Épica `KAN-18`)  
**Tipo:** Configuración de despliegue IIS + Fix CORS / Request Filtering Backend (`DT-08` / `S-15`)  
**Spec aplicada (ambos roles):** `contratos/CONTRATO-KAN-27.md` (`v1.0`, Aprobado bajo pre-aprobación humana del 2026-12-13)  
**Rama:** `feat/kan-27-pre-despliegue-iis-patch` (encadenada sobre `feat/kan-26-fase3b-inventario-reportes` `55ae3ad`)  
**Veredicto final:** **🟢 APROBADO (con 2 `NO VERIFICADO` por infraestructura local)** *(0 vueltas de arbitraje)*  
**Fecha:** 2026-12-14  

---

## 1. Propiedad de rutas y disciplina de commits (`git log 4a667a2..HEAD`)

| Commit | Prefijo | Rol | Archivos tocados | Cumple propiedad |
|---|---|---|---|---|
| `6d3442e` | `[DEV]` | DEV | `backend/src/main.py`, `backend/web.config`, `frontend/web.config` *(autorizado por Jira `KAN-27`/`DT-08`)*, `infra/IIS-FRONTEND-DEPLOY.md`, `informes/DEV-KAN-27.md` | ✅ Sí |
| `cd0bef2` | `[TESTER]` | TESTER | `backend/tests/test_kan27_iis_patch.py`, `informes/TESTER-KAN-27.md` | ✅ Sí |

- **Hallazgos de rutas / trampas:** Ninguno. Cero cambios en `docs/**`, `adrs/**`, `frontend/src/**`, `frontend/package.json` ni `SECURITY-REPORT.md`.

---

## 2. Matriz de trazabilidad

| Requisito (`CONTRATO-KAN-27.md` v1.0) | Prueba / Evidencia | Resultado |
|---|---|---|
| §1 `frontend/web.config` XML: regla URL Rewrite `SPA Fallback` (`stopProcessing="true"`, `MatchAll`, excluye `IsFile`, `IsDirectory` y `{REQUEST_URI}` `^/api(/|$)` hacia `/index.html`) | `TestKan27FrontendWebConfig::test_frontend_web_config_existe_y_define_spa_fallback_excluyendo_api` (**PASS**) | 🟢 |
| §1 `frontend/web.config` XML: `<staticContent>` con `<remove fileExtension=".woff2" />` previo a `<mimeMap fileExtension=".woff2" mimeType="font/woff2" />` | `TestKan27FrontendWebConfig::test_frontend_web_config_declara_mime_woff2_con_remove_previo` (**PASS**) | 🟢 |
| §1 `frontend/web.config` XML: caché diferenciada `<location path="assets">` (`public, max-age=31536000, immutable`) y `<location path="index.html">` (`no-cache`) | `TestKan27FrontendWebConfig::test_frontend_web_config_define_cache_diferenciada_assets_e_index_html` (**PASS**) | 🟢 |
| §1 `frontend/web.config` XML: cabeceras `ADR-0019` / `ADR-0021` (`remove X-Powered-By`, HSTS, `nosniff`, `DENY`, `Referrer-Policy`, CSP Stripe + `font-src 'self'`, sin Google Fonts ni `blob:`) | `TestKan27FrontendWebConfig::test_frontend_web_config_declara_cabeceras_adr0019_y_csp_sin_cdn_ni_blob` (**PASS**) | 🟢 |
| §2 `backend/web.config` XML (`S-15`): `<add verb="PATCH" allowed="true" />` en `<verbs allowUnlisted="false">` preservando `GET/POST/PUT/DELETE/OPTIONS`, `requestLimits`, `httpPlatform` y cabeceras `ADR-0019` | `TestKan27BackendWebConfig` (2/2 **PASS**) | 🟢 |
| §3 `backend/src/main.py:80` CORS: preflight `OPTIONS` `PATCH` desde origen autorizado (`http://localhost:5173`) → `200 OK` + `Access-Control-Allow-Methods` con `PATCH` en los 3 endpoints; origen no autorizado (`https://evil.example.com`) → `400` sin `Access-Control-Allow-Origin` | `TestKan27CorsPatchPreflight` (6/6 **PASS**) + `test_config.py` (3/3 **PASS**) → **15/15 PASS** | 🟢 |
| §4 Guía operativa de despliegue IIS 10 | `infra/IIS-FRONTEND-DEPLOY.md` revisada por LEAD (build, publicación `dist/` + `web.config`, módulos IIS `URL Rewrite 2.1`/`HttpPlatformHandler`/`Dynamic IP Restrictions`/`ApplicationPoolIdentity` y smoke checks `curl.exe`) | 🟢 |
| SAST Bandit sobre todo `backend/src` | `bandit -r src -ll -q` → **EXIT 0** (0 hallazgos MEDIUM/HIGH) | 🟢 |
| Regresión completa Frontend + Build de producción | `cd frontend && npm test` (**26/26 archivos, 192/192 tests PASS**) + `npm run build` (**EXIT 0**, `5.27s`, chunks lazy + `.woff2`) | 🟢 |

---

## 3. `NO VERIFICADO`

1. **Despliegue en vivo sobre IIS 10 Windows real:** no se levantó una instancia real de IIS 10 con `URL Rewrite 2.1`, `HttpPlatformHandler` y `Dynamic IP Restrictions` en este entorno de desarrollo; la validez sintáctica XML y el cumplimiento de todas las reglas/cabeceras fueron verificados mediante parseo XML y preflight ASGI real, quedando la validación en servidor IIS documentada paso a paso en `infra/IIS-FRONTEND-DEPLOY.md` §3.
2. **Medición porcentual de cobertura `pytest-cov`:** `pytest-cov`/`coverage` no está instalado en `backend/.venv` (el cambio de aplicación es de 1 línea en `backend/src/main.py:80`, ejercitado al 100% por los 6 tests de `TestKan27CorsPatchPreflight`).
