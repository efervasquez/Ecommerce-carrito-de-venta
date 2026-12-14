# Guía Operativa de Despliegue Frontend SPA en IIS 10 — Botica la Luz

Guía técnica para publicar el build de producción React/Vite (`frontend/dist/`) junto con `frontend/web.config` en Windows 11 Pro / IIS 10 dentro de la red LAN corporativa protegida (`AGENTS.md` §3 y §8, `ADR-0019`, `ADR-0021`, `KAN-27` / `DT-08`).

---

## 1. Prerrequisitos de IIS 10

Verificar que el servidor cuente con los siguientes módulos nativos instalados y habilitados:

1. **IIS URL Rewrite 2.1:** requerido para la regla `SPA Fallback` de `frontend/web.config` (reenvío de las 22 rutas `BrowserRouter` hacia `/index.html` excluyendo archivos reales, directorios y `/api/*`).
2. **HttpPlatformHandler:** requerido por `backend/web.config` para enrutar `/api/*` hacia Uvicorn/FastAPI.
3. **Dynamic IP Restrictions (`ADR-0019`):** habilitado para limitar peticiones por IP (rate limiting perimetral) y registrar bloqueos HTTP `429`.
4. **Identidad de Application Pool (`AGENTS.md` §8):** el pool del sitio debe ejecutarse bajo **`ApplicationPoolIdentity`** (principio de mínimo privilegio; **nunca** `Administrator`), con permisos de solo lectura sobre la raíz del frontend.
5. **Certificado TLS/HTTPS:** enlace HTTPS activo en IIS 10 (requerido para `Strict-Transport-Security` y Stripe Elements).

---

## 2. Build de producción y publicación

1. Compilar el frontend en la máquina de build o servidor autorizado:
   ```powershell
   cd frontend
   npm ci
   npm run build
   ```
2. Verificar que `frontend/dist/` contenga `index.html` y `assets/` (incluyendo chunks JS, CSS y fuentes `.woff2` self-hosted).
3. Publicar el contenido completo de `frontend/dist/` en la carpeta raíz física del sitio IIS (por ejemplo, `C:\inetpub\boticalaluz-web\`).
4. Copiar `frontend/web.config` en la misma raíz física junto a `index.html`:
   ```powershell
   Copy-Item -Path frontend\dist\* -Destination C:\inetpub\boticalaluz-web\ -Recurse -Force
   Copy-Item -Path frontend\web.config -Destination C:\inetpub\boticalaluz-web\web.config -Force
   ```
5. En el sitio/aplicación backend de IIS, asegurar la publicación de `backend/web.config` (con verbo `PATCH` habilitado en `requestFiltering/verbs`) y el código actualizado de `backend/src/main.py` (`CORSMiddleware` con `"PATCH"` en `allow_methods`).

---

## 3. Verificación post-despliegue

Ejecutar las siguientes comprobaciones desde la red LAN autorizada (ajustar `https://<host-iis>` al dominio real):

### 3.1 Recarga directa de rutas SPA (`BrowserRouter`)
```powershell
curl.exe -I https://<host-iis>/catalogo
curl.exe -I https://<host-iis>/backoffice/despacho
curl.exe -I "https://<host-iis>/activar?token=demo"
```
- **Esperado:** `HTTP/1.1 200 OK` devolviendo `index.html` (nunca `404`), manteniendo excluidas las rutas `/api/*`.

### 3.2 MIME type de fuentes self-hosted `.woff2` y caché diferenciada
```powershell
curl.exe -I https://<host-iis>/index.html
curl.exe -I https://<host-iis>/assets/<archivo-inter-latin>.woff2
```
- **Esperado en `/index.html`:** `Cache-Control: no-cache`.
- **Esperado en `/assets/*.woff2`:** `Content-Type: font/woff2` y `Cache-Control: public, max-age=31536000, immutable`.

### 3.3 Cabeceras de seguridad perimetral (`ADR-0019` / `ADR-0021`)
Verificar en la respuesta de `/index.html`:
- Ausencia de `X-Powered-By`.
- Presencia de `Strict-Transport-Security: max-age=31536000; includeSubDomains`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`.
- `Content-Security-Policy` con `default-src 'self'`, dominios Stripe autorizados y `font-src 'self'` (sin CDNs de fuentes externos).

### 3.4 Preflight CORS y verbo HTTP `PATCH` (`S-15`)
```powershell
curl.exe -i -X OPTIONS https://<host-iis>/api/v1/carrito/items/1 -H "Origin: https://<host-iis>" -H "Access-Control-Request-Method: PATCH"
curl.exe -i -X OPTIONS https://<host-iis>/api/v1/despacho/pedidos/BL-1/estado -H "Origin: https://<host-iis>" -H "Access-Control-Request-Method: PATCH"
curl.exe -i -X OPTIONS https://<host-iis>/api/v1/backoffice/productos/1/stock -H "Origin: https://<host-iis>" -H "Access-Control-Request-Method: PATCH"
```
- **Esperado (origen autorizado en `CORS_ORIGINS`):** `200 OK`, `Access-Control-Allow-Origin` exacto y `PATCH` incluido en `Access-Control-Allow-Methods`.
- **Esperado (origen no autorizado):** rechazo `400` sin cabecera `Access-Control-Allow-Origin`.
