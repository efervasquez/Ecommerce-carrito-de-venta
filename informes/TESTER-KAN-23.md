# Informe de Entrega — TESTER (KAN-23 / UX-T05)

**Unidad:** `KAN-23` (`UX-T05`) — Fase 2A: Rediseño Recuperación de Contraseña (`HU-02`: `/recuperar` y `/restablecer` en Auth Aislado)  
**Documento base:** `contratos/CONTRATO-KAN-23.md` (v1.0, Aprobado 2026-12-13)  
**Tipo de tarea:** Feature (en paralelo en caja negra con DEV)  
**Rama:** `feat/kan-23-fase2a-recuperacion-hu02`  
**Autor:** Agente TESTER (caja negra estricta; no se inspeccionó el código nuevo del DEV)  

---

## 1. Matriz de cobertura (`frontend/tests/Kan23Recuperacion.test.tsx` — 9 tests)

| Sección del contrato (`CONTRATO-KAN-23.md` v1.0) | Prueba | Resultado |
|---|---|---|
| **§1 Recuperar (`/recuperar`) — Enlace SPA `"Volver a iniciar sesión"` → `/login` (`§3.1 #3`)** | `1. Solicitud de recuperación (/recuperar) — Recuperar.tsx` › `muestra heading, campo email, botón "Enviar enlace" y enlace SPA "Volver a iniciar sesión" → /login` | **PASS** |
| **§1 Recuperar (`/recuperar`) — Validación cliente sin `fetch` (`aria-invalid`, `role="alert"`)** | `1. Solicitud de recuperación (/recuperar) — Recuperar.tsx` › `validación cliente (vacío e inválido) bloquea sin fetch marcando aria-invalid y role="alert"` | **PASS** |
| **§1 Recuperar (`/recuperar`) — Éxito `200 OK` anti-enumeración en `role="status"`** | `1. Solicitud de recuperación (/recuperar) — Recuperar.tsx` › `éxito 200 OK muestra el mensaje genérico anti-enumeración en role="status"` | **PASS** |
| **§2 Restablecer (`/restablecer`) — Sin `GET` de pre-validación + aislamiento estricto `HU-02` CA-3 vía `App`** | `2. Restablecimiento aislado (/restablecer) — Restablecer.tsx y App` › `montar /restablecer vía App NO llama a ningún GET de pre-validación y mantiene aislamiento estricto HU-02 CA-3` | **PASS** |
| **§2 Restablecer (`/restablecer`) — Toggle `"Mostrar contraseña"` / `"Ocultar contraseña"` (`aria-pressed`) alternando ambos campos** | `2. Restablecimiento aislado (/restablecer) — Restablecer.tsx y App` › `toggle "Mostrar contraseña" / "Ocultar contraseña" con aria-pressed alterna ambos campos password ↔ text` | **PASS** |
| **§2 Restablecer (`/restablecer`) — Contraseñas no coinciden sin `fetch` en `role="alert"`** | `2. Restablecimiento aislado (/restablecer) — Restablecer.tsx y App` › `si las contraseñas no coinciden muestra role="alert" sin invocar fetch` | **PASS** |
| **§2 Restablecer (`/restablecer`) — Éxito `200 OK` ocultando formulario + `"Ir a iniciar sesión"` → `/login`** | `2. Restablecimiento aislado (/restablecer) — Restablecer.tsx y App` › `éxito 200 OK oculta el formulario, muestra role="status" y enlace SPA "Ir a iniciar sesión" → /login` | **PASS** |
| **§2 Restablecer (`/restablecer`) — Error `400` ocultando formulario + `"Solicitar nuevo enlace"` → `/recuperar`** | `2. Restablecimiento aislado (/restablecer) — Restablecer.tsx y App` › `error 400 oculta el formulario, muestra mensaje exacto en role="alert" y enlace SPA "Solicitar nuevo enlace" → /recuperar` | **PASS** |
| **Arquitectura UI (`ADR-0021`) — CSS Modules, cero `const styles`, cero `import *` `lucide-react`, cero CDN** | `3. Arquitectura UI ADR-0021 en Recuperar.tsx y Restablecer.tsx` › `elimina const styles inline, usa CSS Modules (*.module.css), cero import * lucide-react y cero CDN` | **PASS** |

### No-regresión de pruebas `HU-02` existentes (sin modificar)

| Archivo existente | # Tests | Resultado |
|---|---:|---|
| `frontend/tests/Recuperar.test.tsx` | 2 | **PASS** |
| `frontend/tests/Restablecer.test.tsx` | 3 | **PASS** |
| `frontend/tests/HU02Login.test.tsx` | 1 | **PASS** |

---

## 2. Cómo se corren las pruebas

Pruebas focalizadas de `KAN-23` + suites base `HU-02`:

```powershell
cd frontend
npx vitest run tests/Kan23Recuperacion.test.tsx tests/Recuperar.test.tsx tests/Restablecer.test.tsx tests/HU02Login.test.tsx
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
npx vitest run tests/Kan23Recuperacion.test.tsx tests/Recuperar.test.tsx tests/Restablecer.test.tsx tests/HU02Login.test.tsx

 ✓ tests/HU02Login.test.tsx (1 test) 694ms
 ✓ tests/Recuperar.test.tsx (2 tests) 934ms
 ✓ tests/Restablecer.test.tsx (3 tests) 1025ms
 ✓ tests/Kan23Recuperacion.test.tsx (9 tests) 496ms

 Test Files  4 passed (4)
      Tests  15 passed (15)
   Duration  5.24s
```

---

## 4. `NO VERIFICADO`

- Geometría visual responsive (`max-width: 440px` desktop `1440px` vs `100%` móvil `375px`) no es evaluable por `jsdom`.
- Corrida completa de la suite total y `cd frontend && npm run build` corresponden al LEAD en `veredicto`.

---

## 5. Alcance respetado

- Rutas creadas exclusivamente dentro de la propiedad del rol `TESTER`:
  - `frontend/tests/Kan23Recuperacion.test.tsx`
  - `informes/TESTER-KAN-23.md`
- No se modificaron `Recuperar.test.tsx`, `Restablecer.test.tsx`, `HU02Login.test.tsx`, `frontend/src/**`, `backend/**` ni `SECURITY-REPORT.md`.
- No se realizó `push` ni `merge`.
