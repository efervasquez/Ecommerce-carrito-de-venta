# VEREDICTO — KAN-33 Modo Sandbox Demo local para pagos con tarjeta en desarrollo (PCI-safe)

**Unidad de trabajo:** `KAN-33`  
**Tipo:** Feature Backend + Frontend (Seguridad / Pagos en desarrollo local)  
**Spec aplicada (ambos roles):** `contratos/CONTRATO-KAN-33.md` (`v1.0`, Aprobado bajo decisión humana Opción 2 del 2026-12-14)  
**Rama:** `feat/kan-33-sandbox-pago-local` (desde `main` `79da3f0`)  
**Veredicto final:** **🟢 APROBADO (con 1 `NO VERIFICADO` de herramienta de cobertura local)** *(0 vueltas de arbitraje)*  
**Fecha:** 2026-12-14  

---

## 1. Propiedad de rutas y disciplina de commits (`git log 121e1a1..HEAD`)

| Commit | Prefijo | Rol | Archivos tocados | Cumple propiedad |
|---|---|---|---|---|
| `7a48316` | `[DEV]` | DEV | `backend/src/modules/pagos/{router,schemas,service}.py`, `frontend/src/stripe-stubs/{SandboxCardElement.module.css,react-stripe-js.tsx,stripe-js.ts}`, `informes/DEV-KAN-33.md` | ✅ Sí |
| `f4f2b82` | `[TESTER]` | TESTER | `backend/tests/test_kan33_pagos_sandbox.py`, `frontend/tests/Kan33SandboxPago.test.tsx`, `informes/TESTER-KAN-33.md` | ✅ Sí |

- **Hallazgos de rutas / trampas:** Ninguno. Cero cambios en `Checkout.tsx`, tests existentes, migraciones Alembic, `ControlCambios/`, `accesos_user.txt` ni `SECURITY-REPORT.md`.

---

## 2. Matriz de trazabilidad

| Requisito (`CONTRATO-KAN-33.md` v1.0) | Prueba / Evidencia | Resultado |
|---|---|---|
| §1 Backend Auth (`require_user_id`): sin token o token inválido → `401` | `TestKan33SandboxSeguridadYValidacion::test_sin_token_y_token_invalido_retornan_401` (**PASS**) | 🟢 |
| §1 Doble guard obligatorio: `app_env="production"` → `403` y `_using_real_stripe(stripe_secret_key) == True` (incluso en `development`) → `403` sin mutar pagos | `test_guard_1_app_env_production_retorna_403_sin_mutar_pago` + `test_guard_2_clave_stripe_real_en_development_retorna_403_sin_mutar_pago` (2/2 **PASS**) | 🟢 |
| §1 Prefijo `pi_test_` obligatorio → `400` para `pi_live_*`, `pi_*`, `custom_*` | `test_prefijo_invalido_distinto_de_pi_test_retorna_400` (3/3 **PASS**) | 🟢 |
| §1 Schema PCI-DSS (`extra="forbid"`): `resultado` inválido o campos extra (`card_number`, `pan`, `cvc`, `exp_month`/`exp_year`) → `422` | `test_resultado_invalido_o_campos_extra_pci_retornan_422` (7/7 **PASS**) | 🟢 |
| §1 Propiedad y existencia de `Pago` (`pago.usuario_id == usuario_id`) → `404` | `test_pago_inexistente_o_de_otro_usuario_retorna_404` (**PASS**) | 🟢 |
| §1 Flujo `succeeded` (via `procesar_webhook` → `Pedido BL-*`, vacía carrito, `estado="confirmado"`, idempotencia `procesado=False`) y flujos `insufficient_funds`/`card_declined` (libera reserva, restaura carrito, `estado="rechazado"`) | `TestKan33SandboxFlujosWebhook` (3/3 **PASS**) + `test_config.py` (3/3 **PASS**) → **20/20 PASS** | 🟢 |
| SAST Bandit sobre todo `backend/src` | `bandit -r src -ll -q` → **EXIT 0** (0 hallazgos MEDIUM/HIGH) | 🟢 |
| §2 Frontend `loadStripe`: prioridad absoluta `__hu07Stripe`, detección sandbox (`""`, `pk_test_placeholder`, `*REEMPLAZAR*`) sin llamar `window.Stripe`, delegación a `window.Stripe` para clave real | `Kan33SandboxPago.test.tsx` tests 1–2 (2/2 **PASS**) | 🟢 |
| §2 `CardElement`: CSS Modules sin `style` inline, `aria-label="Número de tarjeta"`, inputs `#sandbox-card-{number,expiry,cvc}` y 3 botones rápidos exactos | `Kan33SandboxPago.test.tsx` test 3 (**PASS**) | 🟢 |
| §2 `confirmCardPayment` PCI-safe: validación cliente sin `fetch` (`incomplete_card`), envío de `Authorization: Bearer` y SOLO `{resultado}` (cero PAN/vencimiento/CVC en body y `console.*`), mapeos `4242...4242` → `succeeded`, `4000...9995` → `insufficient_funds`, otras → `generic_decline` | `Kan33SandboxPago.test.tsx` tests 4–5 (2/2 **PASS**) + `Checkout.test.tsx` (4/4 **PASS**) + `Kan22CarritoCheckout.test.tsx` (11/11 **PASS**) | 🟢 |
| Suite completa Frontend + Build de producción | `cd frontend && npm test` (**30/30 archivos, 229/229 tests PASS**) + `npm run build` (**EXIT 0**, `7.26s`) | 🟢 |

---

## 3. `NO VERIFICADO`

1. **Medición porcentual de cobertura `pytest-cov` (`>= 85%` en pagos):** `pytest-cov`/`coverage` no está instalado en `backend/.venv`; todas las ramas lógicas y de seguridad añadidas en `schemas.py`, `service.py` y `router.py` están ejercitadas en los 17 tests de `backend/tests/test_kan33_pagos_sandbox.py` (el reporte porcentual oficial corre en GitHub Actions CI).
2. **Flujo manual interactivo en navegador vivo (`Carrito → Checkout → Confirmación → Despacho → Reportes`):** pendiente de prueba exploratoria final tras el arranque local del usuario.
