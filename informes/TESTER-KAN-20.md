# Informe de Entrega — TESTER (KAN-20 / UX-T02)

**Unidad:** `KAN-20` (`UX-T02`) — Fase 1A: Rediseño Storefront Auth (`HU-01`) + redirección por rol y ayuda neutra anti-enumeración  
**Documento base:** `contratos/CONTRATO-KAN-20.md` (v1.0, Aprobado 2026-12-13)  
**Tipo de tarea:** Feature (en paralelo en caja negra con DEV)  
**Rama:** `feat/kan-20-fase1a-auth-hu01`  
**Autor:** Agente TESTER (caja negra estricta; no se inspeccionó el código nuevo del DEV)  

---

## 1. Matriz de cobertura (`frontend/tests/Kan20Auth.test.tsx` — 17 tests)

| Sección del contrato (`CONTRATO-KAN-20.md` v1.0) | Prueba | Resultado |
|---|---|---|
| **§1 Inicio (`/`) — Guest** | `1. Inicio (/) — Home.tsx` › `en estado guest muestra h1 "Botica la Luz" y enlaces SPA a /login, /registro, /catalogo y /carrito` (incluye navegación SPA real y `aria-hidden="true"` en `<svg>`) | **PASS** |
| **§1 Inicio (`/`) — Autenticado** | `1. Inicio (/) — Home.tsx` › `en estado autenticado muestra "Sesión iniciada como {email}" y botón "Cerrar sesión" que invoca clearSession()` | **PASS** |
| **§2 Registro (`/registro`) — Único campo email (`HU-01` CA-1 / LPDP)** | `2. Registro rápido (/registro) — Registro.tsx` › `renderiza único campo email (LPDP CA-1), heading "Crear cuenta" y botón "Registrarme"` | **PASS** |
| **§2 Registro (`/registro`) — Validación vacío e inválido sin `fetch`** | `2. Registro rápido (/registro) — Registro.tsx` › `bloquea envío sin llamar a fetch con correo inválido o vacío, marcando aria-invalid y role="alert"` | **PASS** |
| **§2 Registro (`/registro`) — HTTP 200 anti-enumeración (`ADR-0017`)** | `2. Registro rápido (/registro) — Registro.tsx` › `HTTP 200 muestra mensaje exacto anti-enumeración (ADR-0017) en role="status"` | **PASS** |
| **§2 Registro (`/registro`) — Ayuda permanente neutra (`Hallazgo #4 Opción A`)** | `2. Registro rápido (/registro) — Registro.tsx` › `muestra ayuda permanente neutra con enlaces SPA a /login ("Inicia sesión") y /recuperar sin enumerar cuentas` | **PASS** |
| **§3 Activar (`/activar`) — Toggle contraseña (`§3.1 #1`)** | `3. Activación de cuenta (/activar) — Activar.tsx` › `soporta toggle mostrar/ocultar contraseña con aria-pressed y alterna type password ↔ text` | **PASS** |
| **§3 Activar (`/activar`) — Indicador en tiempo real 4 requisitos + coincidencia (`§3.1 #2`)** | `3. Activación de cuenta (/activar) — Activar.tsx` › `muestra indicador visual en tiempo real de los 4 requisitos + coincidencia sin bloquear el submit` | **PASS** |
| **§3 Activar (`/activar`) — Contraseñas no coinciden** | `3. Activación de cuenta (/activar) — Activar.tsx` › `si las contraseñas no coinciden muestra role="alert" sin llamar a fetch` | **PASS** |
| **§3 Activar (`/activar`) — Camino feliz `200 OK` + link `/login`** | `3. Activación de cuenta (/activar) — Activar.tsx` › `camino feliz (200 OK) muestra role="status" con mensaje exacto y enlace SPA "Ir a iniciar sesión" (/login)` | **PASS** |
| **§3 Activar (`/activar`) — Error `400` + link `/registro`** | `3. Activación de cuenta (/activar) — Activar.tsx` › `error 400 muestra role="alert" con mensaje exacto y enlace hacia /registro` | **PASS** |
| **§4 Login (`/login`) — Toggle contraseña + enlaces + error `401`** | `4. Inicio de sesión (/login) — Login.tsx` › `soporta toggle mostrar/ocultar contraseña con aria-pressed, enlaces a /recuperar y /registro, y error 401` | **PASS** |
| **§4 Login (`/login`) — Helper `getDefaultRouteForRole`** | `4. Inicio de sesión (/login) — Login.tsx` › `exporta getDefaultRouteForRole con mapeo exacto para los 4 roles y fallback` (`admin`→`/backoffice/despacho`, `supervisor`→`/backoffice/reportes`, `motorizado`→`/despacho`, `cliente`/fallback→`/catalogo`) | **PASS** |
| **§4 Login (`/login`) — Redirección post-login por rol (`§3.2 #1`)** | `4. Inicio de sesión (/login) — Login.tsx` › `redirige tras login exitoso según el rol del usuario (admin, supervisor, motorizado, cliente y fallback)` | **PASS** |
| **§4 Login (`/login`) — `?next=/checkout` y anti Open Redirect** | `4. Inicio de sesión (/login) — Login.tsx` › `soporta retorno seguro ?next=/checkout y bloquea Open Redirect (?next=https://evil.com, //evil.com, javascript:)` | **PASS** |
| **Arquitectura UI (`ADR-0021`) — Cero `const styles` + CSS Modules** | `5. Arquitectura UI ADR-0021 en Home, Registro, Activar y Login` › `elimina const styles inline y usa CSS Modules (*.module.css) en las 4 páginas` | **PASS** |
| **Arquitectura UI (`ADR-0021`) — Cero `import *` `lucide-react` y cero CDN** | `5. Arquitectura UI ADR-0021 en Home, Registro, Activar y Login` › `no usa import * desde lucide-react ni referencias a CDNs externos en las 4 páginas` | **PASS** |

### No-regresión de pruebas Auth existentes (sin modificar)

| Archivo existente | # Tests | Resultado |
|---|---:|---|
| `frontend/tests/Login.test.tsx` | 3 | **PASS** |
| `frontend/tests/Registro.test.tsx` | 3 | **PASS** |
| `frontend/tests/Activacion.test.tsx` | 3 | **PASS** |
| `frontend/tests/HU02Login.test.tsx` | 1 | **PASS** |

---

## 2. Cómo se corren las pruebas

Pruebas focalizadas de `KAN-20` + suite Auth existente:

```powershell
cd frontend
npx vitest run tests/Kan20Auth.test.tsx tests/Login.test.tsx tests/Registro.test.tsx tests/Activacion.test.tsx tests/HU02Login.test.tsx
```

Suite completa del proyecto (para `veredicto` del LEAD):

```powershell
cd frontend
npm test
```

---

## 3. Evidencia de ejecución

```text
cd frontend
npx vitest run tests/Kan20Auth.test.tsx tests/Login.test.tsx tests/Registro.test.tsx tests/Activacion.test.tsx tests/HU02Login.test.tsx

 ✓ tests/HU02Login.test.tsx (1 test) 634ms
 ✓ tests/Registro.test.tsx (3 tests) 774ms
 ✓ tests/Login.test.tsx (3 tests) 764ms
 ✓ tests/Activacion.test.tsx (3 tests) 816ms
 ✓ tests/Kan20Auth.test.tsx (17 tests) 1286ms

 Test Files  5 passed (5)
      Tests  27 passed (27)
   Duration  5.26s
```

---

## 4. `NO VERIFICADO`

- Geometría visual responsive (`max-width: 440px` en desktop `1440px` y `100%` en móvil `375px`, área táctil `44px`) no es evaluable por `jsdom`; requiere inspección visual/navegador o revisión en `veredicto`.
- Compilación de producción (`cd frontend && npm run build`) y corrida completa de los 20 archivos (`136` tests) corresponden al LEAD en `veredicto`.

---

## 5. Alcance respetado

- Rutas creadas exclusivamente dentro de la propiedad del rol `TESTER`:
  - `frontend/tests/Kan20Auth.test.tsx`
  - `informes/TESTER-KAN-20.md`
- No se modificaron `Login.test.tsx`, `Registro.test.tsx`, `Activacion.test.tsx`, `HU02Login.test.tsx`, `frontend/src/**`, `backend/**` ni `SECURITY-REPORT.md`.
- No se realizó `push` ni `merge`.
