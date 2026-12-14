# VEREDICTO — KAN-19 [UX-T01] Fase 0: Fundación Design System, tokens WCAG AA, fuentes self-hosted y App Shells

**Unidad de trabajo:** `KAN-19` (`UX-T01`, Épica `KAN-18`)  
**Tipo:** Refactor (UI / Fundación)  
**Spec aplicada (ambos roles):** `contratos/CONTRATO-KAN-19.md` (`v1.0`, Aprobado el 2026-12-13, `DP-1`..`DP-6`)  
**Rama:** `feat/kan-19-fase0-design-system-shells` (base documental: `8abfe70`)  
**Veredicto final:** **🟢 APROBADO — Listo para PR** *(Refactor: IGUAL ✅ + MEJOR ✅)*  
**Fecha:** 2026-12-13  

---

## 1. Propiedad de rutas y disciplina de commits (`git log 8abfe70..HEAD`)

| Commit | Prefijo | Rol | Archivos tocados | Cumple propiedad (`AGENTS.md` + `DP-1`) |
|---|---|---|---|---|
| `ca6da57` | `[TESTER]` | TESTER | `frontend/tests/Kan19Caracterizacion.test.tsx`, `informes/TESTER-KAN-19.md` | ✅ Sí |
| `979d38f` | `[TESTER]` | TESTER | `frontend/tests/Kan19Fase0.test.tsx`, `informes/TESTER-KAN-19.md` | ✅ Sí |
| `7fca010` | `[DEV]` | DEV | `frontend/package.json`, `frontend/package-lock.json` (`DP-1`), `frontend/src/**` (52 archivos, cero tests), `informes/DEV-KAN-19.md` | ✅ Sí |
| `7d5b854` | `[TESTER]` | TESTER | `frontend/tests/Kan19Fase0.test.tsx`, `informes/TESTER-KAN-19.md` | ✅ Sí |

- **Hallazgos de rutas:** Ninguno. `SECURITY-REPORT.md` permaneció fuera del índice/commits; ningún rol tocó rutas ajenas.
- **Trampas vigiladas (`veredicto` §6):** Ninguna. El diff de Vuelta 1 (`979d38f..7d5b854`) modificó exactamente 1 línea (`queryByText` → `queryAllByText(...).length > 0`) en el único caso arbitrado.

---

## 2. Arbitraje

| Vuelta | Caso rojo | Evidencia | Clasificación | Destinatario | Desenlace |
|---|---|---|---|---|---|
| 1 de 2 | `Kan19Fase0.test.tsx:764` (`en /despacho oculta <InspeccionCampo /> cuando VITE_ENABLE_RECLAMOS=false y la muestra cuando es true`) | `screen.queryByText(/pendientes\|hoja de ruta\|despacho/i)` arrojó `Found multiple elements` (`<h1>Despacho de pedidos</h1>`, `<h2>Pendientes (FIFO)</h2>`, `<p>No hay pedidos pendientes en la zona.</p>`). El código de `Despacho.tsx:167` cumplía exactamente el contrato (`isReclamosEnabled() && <InspeccionCampo />`). | **Se apartó la prueba** | `TESTER` (`w2B:p7`) | Corregido en commit `7d5b854` (`queryAllByText`), suite `19/19` archivos (`119/119` tests) en verde. |

---

## 3. Matriz de trazabilidad — Refactor ("Igual y Mejor")

### 3.1 IGUAL — Comportamiento que no cambia (Antes vs Después)

| Caso que no cambia (`CONTRATO-KAN-19.md`) | Prueba | Antes del DEV (`ca6da57`) | Después del DEV (`7d5b854`) | Resultado |
|---|---|---|---|---|
| 22 rutas exactas registradas en `App.tsx` sin renombrar paths ni `:id`/`:numero` | `Kan19Caracterizacion.test.tsx` §1 (2 tests) | PASS | PASS | 🟢 |
| Suite existente completa (`17` archivos / `68` tests) y montaje aislado sin Shell | `frontend/tests/*.test.tsx` (17 archivos) | PASS (`68/68`) | PASS (`68/68`) | 🟢 |
| Firma pública de `useAuthStore` (`accessToken`, `usuario`, `setSession`, `clearSession`) | `Kan19Caracterizacion.test.tsx` §2 (3 tests) | PASS | PASS | 🟢 |
| Firma pública, rutas `/auth/*` y `ApiError` en `services/auth.ts` | `Kan19Caracterizacion.test.tsx` §3 (2 tests) | PASS | PASS | 🟢 |
| Aislamiento estricto de `/restablecer` (`HU-02` CA-3) | `Kan19Caracterizacion.test.tsx` §4 (2 tests) + `Restablecer.test.tsx` (3 tests) | PASS | PASS | 🟢 |
| Flujo `/despacho` para motorizado (`HU-08`) | `Despacho.test.tsx` (4 tests) | PASS | PASS | 🟢 |
| Acceso directo a `/salud` sin autenticación (sin `403`) | `Kan19Caracterizacion.test.tsx` §5 (1 test) + `HealthStatus.test.tsx` (4 tests) | PASS | PASS | 🟢 |
| `frontend/index.html` con Stripe como único script externo y cero CDN | `Kan19Caracterizacion.test.tsx` §6 (2 tests) | PASS | PASS | 🟢 |

### 3.2 MEJOR — Mejora medible y fundación Fase 0

| Qué se midió (`CONTRATO-KAN-19.md`) | Valor "Hoy" (antes) | Valor "Después" (verificado por LEAD) | Comando / Prueba | Resultado |
|---|---|---|---|---|
| Tokens WCAG 2.1 AA + `global.css` + import en `main.tsx` | `0` `.css` en `frontend/src/` | `tokens.css`, `global.css`, `11` `*.module.css`, importados una única vez en `main.tsx` | `Kan19Fase0.test.tsx` §1 (4/4 PASS) + `dist/assets/index-BYIetueF.css` (`20.46 kB`) | 🟢 |
| Dependencias self-hosted, cero CDN, cero `import *` de `lucide-react` | `0` fuentes/íconos | `lucide-react`, `@fontsource-variable/inter`, `@fontsource/jetbrains-mono` en `package.json`; `0` CDNs; `0` `import *`; `.woff2` emitidos en `dist/assets/` | `Kan19Fase0.test.tsx` §2 (5/5 PASS) + `Select-String` vacío + `npm run build` | 🟢 |
| Ocurrencias de `placehold.co` (`DP-6`) | `3` (`Catalogo.tsx:119`, `Carrito.tsx:48`, `DetalleProducto.tsx:60`) | **`0` ocurrencias** en `frontend/src/**` | `Select-String` vacío + `Kan19Fase0.test.tsx` §2 | 🟢 |
| 8 primitivas UI + `PRODUCT_PLACEHOLDER_URL` (`DP-5`) | `0` primitivas | 8 primitivas (`Button`, `Badge`, `AlertBanner`, `Input`, `Card`, `ModalDialog`, `DataTable`, `MetricCard`) + `PRODUCT_PLACEHOLDER_URL` en `components/ui/index.ts` | `Kan19Fase0.test.tsx` §3 (10/10 PASS) | 🟢 |
| Feature flag `VITE_ENABLE_RECLAMOS=false` (`isReclamosEnabled`) | `<InspeccionCampo />` siempre visible | `false` por defecto; oculta `"Mis reclamos"`, `"Reclamos"` e `<InspeccionCampo />`, habilitables con `'true'` | `Kan19Fase0.test.tsx` §4 (2/2 PASS) | 🟢 |
| `StorefrontLayout` (estándar, `/checkout` enfocado) y Auth Aislado (`/restablecer`) | `0` shells | Skip link, contador global `Carrito: N` (`aria-live="polite"`, fallback `0`), drawer móvil, `"Panel operativo"`, `/checkout` enfocado, `/restablecer` aislado | `Kan19Fase0.test.tsx` §5 (6/6 PASS) | 🟢 |
| `BackofficeLayout` RBAC estricto y `/salud` (`DP-4a`, `DT-07.2`) | `0` shells RBAC | `admin` sin `/despacho`, `supervisor` solo `/backoffice/reportes` y `/salud`, `motorizado` solo `/despacho`, `403 Acceso restringido` en URL no permitida, `/salud` standalone sin `403` para `guest`/`cliente`/`motorizado` | `Kan19Fase0.test.tsx` §6 (6/6 PASS) | 🟢 |
| Hidratación `GET /api/v1/auth/me` | `useAuthStore` sin hidratar tras F5 | Sin token no llama; `200 OK` hidrata sin `403` prematuro; `401` limpia sesión; error de red no rompe app | `Kan19Fase0.test.tsx` §7 (4/4 PASS) | 🟢 |
| `React.lazy` + `<Suspense>` y cero `<main>` anidados | `1` chunk JS; `20` `<main>` directos | 7 vistas Backoffice/Operación con `React.lazy` + `<Suspense>` (9 chunks JS en `dist/assets/`); `querySelectorAll('main').length === 1` y `main main === null` en los 12 escenarios | `Kan19Fase0.test.tsx` §8 (2/2 PASS) + `npm run build` | 🟢 |
| Suite completa + Build + Auditoría npm | `18/18` archivos (`80/80` tests con caracterización) | **`19/19` archivos (`119/119` tests PASS)**, `npm run build` `EXIT 0`, `npm audit --audit-level=high` `0 vulnerabilities` | `cd frontend && npm test && npm run build && npm audit --audit-level=high` | 🟢 |

---

## 4. `NO VERIFICADO`

- Renderizado visual computado en navegador real (`375px` / `1440px` / zoom `200%`) del área táctil `44×44px` y scroll horizontal de `DataTable` (`jsdom` no calcula cajas de layout CSS; las reglas CSS Modules están presentes y verificadas en build).
- Despliegue en servidor físico IIS 10 (`frontend/web.config` y MIME `.woff2` corresponden al ticket dedicado `KAN-27`).

---

## 5. Desenlace

- **Igual:** ✅ (`12/12` caracterización + `68/68` tests existentes PASS antes y después)
- **Mejor:** ✅ (`39/39` pruebas Fase 0 PASS + build con code-splitting + `.woff2` + `0` vulnerabilidades npm + `0` `placehold.co`/CDN)
- **Estado:** **APROBADO** — Listo para PR y para encadenar la rama de `KAN-20` (`UX-T02` Fase 1A).
