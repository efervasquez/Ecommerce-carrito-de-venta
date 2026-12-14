# VEREDICTO — KAN-22 [UX-T04] Fase 1C: Rediseño Carrito (`HU-05` CTA unificado `PA-06`) y Checkout Stripe / Confirmación (`HU-07` manejo `429`/`409`)

**Unidad de trabajo:** `KAN-22` (`UX-T04`, Épica `KAN-18`)  
**Tipo:** Feature (Rediseño UI + `§3.2 #3` CTA `PA-06`/`DT-07.1` + `§3.2 #5` manejo `429`/`409` + mejoras `§3.1 #6 y #8`)  
**Spec aplicada (ambos roles):** `contratos/CONTRATO-KAN-22.md` (`v1.0`, Aprobado bajo pre-aprobación humana del 2026-12-13)  
**Rama:** `feat/kan-22-fase1c-carrito-checkout` (encadenada sobre `feat/kan-21-fase1b-catalogo-detalle` `5c7b92a`)  
**Veredicto final:** **🟢 APROBADO — Listo para PR** *(0 vueltas de arbitraje)*  
**Fecha:** 2026-12-13  

---

## 1. Propiedad de rutas y disciplina de commits (`git log 9307830..HEAD`)

| Commit | Prefijo | Rol | Archivos tocados | Cumple propiedad |
|---|---|---|---|---|
| `ad17f33` | `[TESTER]` | TESTER | `frontend/tests/Kan22CarritoCheckout.test.tsx`, `informes/TESTER-KAN-22.md` | ✅ Sí |
| `9f0d29c` | `[DEV]` | DEV | `frontend/src/services/pagos.ts`, `frontend/src/pages/{Carrito,Checkout,Confirmacion}.{tsx,module.css}`, `informes/DEV-KAN-22.md` | ✅ Sí |

- **Hallazgos de rutas / trampas:** Ninguno. Cero cambios en `backend/**`, `frontend/package.json`, tests previos ni `SECURITY-REPORT.md`.

---

## 2. Matriz de trazabilidad

| Requisito (`CONTRATO-KAN-22.md` v1.0) | Prueba | Resultado |
|---|---|---|
| Carrito: Ofertas antes que Regulares, moneda unificada `S/`, `% DSCTO`, stepper `-`/`+` (`PATCH`), CTA único `"Continuar al pago"` sin `"Reservar y continuar"` | `Kan22CarritoCheckout.test.tsx` §1 (2 tests) + `Carrito.test.tsx` (5 tests) | 🟢 |
| Salvaguarda `PA-06` / `DT-07.1`: autenticado → `/checkout` SIN `POST /api/v1/checkout`; `guest` sin reserva → `POST /api/v1/checkout` + `/login?next=/checkout`; `guest` con reserva activa → `/login?next=/checkout` SIN re-invocar `POST`; errores `409`/`429` → `role="alert"` sin redirigir | `Kan22CarritoCheckout.test.tsx` §1 (4 tests) | 🟢 |
| `services/pagos.ts`: `PagosApiError` (`status`, `detail`) + `credentials: 'include'` | `Kan22CarritoCheckout.test.tsx` §2 (2 tests) | 🟢 |
| Checkout: lista completa de múltiples ítems sin duplicar texto exacto, badge `"Modo Pruebas"` condicionado a `VITE_STRIPE_MODE`, manejo diferenciado `429` y `409` mostrando `detail` (nunca `MSG_OTHER`), preservación `MSG_INSUFFICIENT`/`MSG_OTHER` | `Kan22CarritoCheckout.test.tsx` §2 (2 tests) + `Checkout.test.tsx` (4 tests) | 🟢 |
| Confirmación (`/pedidos/:numero`): botón `"Copiar #pedido"` con portapapeles + `role="status"` y cero botones de reembolso (`RF-04.2`) | `Kan22CarritoCheckout.test.tsx` §3 (1 test) | 🟢 |
| Arquitectura UI `ADR-0021`: cero `const styles`, CSS Modules, cero `placehold.co`, cero `import *` `lucide-react` | `Kan22CarritoCheckout.test.tsx` §4 (1 test) + `Select-String` vacío | 🟢 |
| Suite completa + Build de producción | `cd frontend && npm test` (**22/22 archivos, 157/157 tests PASS**) + `npm run build` (**EXIT 0**) | 🟢 |

---

## 3. `NO VERIFICADO`

- Layout visual responsive 2 columnas (`66%/34%` Carrito, `62%/38%` Checkout a `1440px`) vs 1 columna (`375px`) y renderizado `--font-mono`/`.tabular-nums` en navegador real.
