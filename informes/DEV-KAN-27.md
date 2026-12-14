# Informe DEV — KAN-27 (UX-T-IIS): Pre-despliegue IIS (`frontend/web.config`) y habilitación del verbo `PATCH` (`S-15`)

- **Rol:** DEV
- **Contrato:** `contratos/CONTRATO-KAN-27.md` (v1.0, Aprobado)
- **ADRs aplicados:** `ADR-0019` (seguridad perimetral IIS), `ADR-0021` (assets self-hosted `.woff2` y CSP)
- **Rama:** `feat/kan-27-pre-despliegue-iis-patch`

---

## 1. Resumen de lo implementado

1. **`frontend/web.config` (nuevo artefacto IIS 10 para `frontend/dist/`):**
   - Regla URL Rewrite `SPA Fallback` (`stopProcessing="true"`, `<match url=".*" />`) con `logicalGrouping="MatchAll"` excluyendo `IsFile`, `IsDirectory` y `{REQUEST_URI}` `^/api(/|$)` hacia `/index.html`.
   - `<staticContent>` con `<remove fileExtension=".woff2" />` y `<mimeMap fileExtension=".woff2" mimeType="font/woff2" />`.
   - Políticas de caché diferenciadas mediante `<location path="assets">` (`Cache-Control: public, max-age=31536000, immutable`) y `<location path="index.html">` (`Cache-Control: no-cache`).
   - Cabeceras de seguridad perimetral en `<httpProtocol><customHeaders>` raíz (`remove X-Powered-By`, `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin` y `Content-Security-Policy` de `ADR-0019` + `font-src 'self'`, sin CDNs externos de fuentes).
2. **`backend/web.config` (`S-15`):**
   - Agregado `<add verb="PATCH" allowed="true" />` dentro de `<security><requestFiltering><verbs allowUnlisted="false">`, preservando intactos los verbos previos (`GET`, `POST`, `PUT`, `DELETE`, `OPTIONS`), límites de payload, `<handlers>`, `<httpPlatform>` y `<customHeaders>`.
3. **`backend/src/main.py` (`CORSMiddleware`):**
   - Agregado `"PATCH"` a `allow_methods` (`["GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"]`) manteniendo intactos `allow_origins`, `allow_credentials`, `allow_headers` y `expose_headers`.
4. **`infra/IIS-FRONTEND-DEPLOY.md` (guía operativa IIS):**
   - Documentados prerrequisitos IIS 10 (`URL Rewrite 2.1`, `HttpPlatformHandler`, `Dynamic IP Restrictions`, `ApplicationPoolIdentity`), procedimiento de build/publicación de `frontend/dist/` + `frontend/web.config` y verificaciones post-despliegue (recarga SPA, `.woff2`, caché, cabeceras CSP/HSTS y preflight CORS `PATCH`).

---

## 2. Verificaciones ejecutadas por DEV

- Validación XML bien formado con Python `xml.etree.ElementTree.parse()` sobre `frontend/web.config` y `backend/web.config`: **EXIT 0**.
- `cd backend && .\.venv\Scripts\python.exe -m py_compile src/main.py`: **EXIT 0**.
- `cd backend && .\.venv\Scripts\python.exe -m bandit -r src/main.py -ll -q`: **EXIT 0** (0 hallazgos MEDIUM/HIGH).
- Verificación estática de `frontend/web.config`: cero ocurrencias de `fonts.googleapis.com`, `fonts.gstatic.com` o `blob:`.
- *Nota de caja negra:* No se leyó ni ejecutó `backend/tests/test_kan27_iis_patch.py`, ni se tocaron `docs/**`, `adrs/**`, `frontend/src/**`, `frontend/package.json`, `contratos/**` ni `SECURITY-REPORT.md`.

---

## 3. Variables de entorno, migraciones y prueba manual

- **Variables de entorno nuevas:** Ninguna (reutiliza `CORS_ORIGINS` existente en `backend/src/config.py`).
- **Migraciones Alembic:** Ninguna.
- **Prueba manual rápida:** ver pasos de `curl.exe` en `infra/IIS-FRONTEND-DEPLOY.md` §3.
