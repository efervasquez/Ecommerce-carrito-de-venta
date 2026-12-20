# Veredicto — Ronda 3 Lote A (S-12 · S-14 · S-16 · N-01)

- **Rol:** LEAD · **Fecha:** 20/12/2026
- **Tipo de tarea:** feature (lote de higiene/config de seguridad) — spec `contratos/CONTRATO-R3A-S14-S12-S16-N01.md` **v1** (aprobada por el orquestador como autoridad, 20/12/2026), Decisiones 1 y 2 **aprobadas**.
- **Rama:** `security/fix-r3a` (desde `origin/main`).
- **Entregas:** ENTREGA DEV (`informes/DEV-R3A.md`, `367e7cb`/`3a61cee`/`1bf241e`/`0512f4d`) + ENTREGA TESTER (`informes/TESTER-R3A.md`, `725310e`/`804afd9`).

## Resultado

**APROBADO en verde.** Suite completa independiente (corrida por el LEAD): `545 passed, 17 skipped` · cobertura **99.34%** (umbral `--cov-fail-under=85` alcanzado). N-01 verificado por comando: `npm audit --audit-level=low` → **0 vulnerabilidades**.

## Matriz de trazabilidad (criterio de la spec → prueba)

| Criterio (spec) | Prueba | Resultado |
|---|---|---|
| S12a — `MYSQL_PASSWORD` ausente/vacío/`ecommerce_pass` en prod → excepción | `test_s12a_mysql_password_*` + `..._vacio_o_default[...]` | 🟢 |
| S12b — `RABBITMQ_URL` ausente/vacío/default/`guest:guest` en prod → excepción | `test_s12b_rabbitmq_url_*` + `..._vacio_default_o_guest_guest[...]` | 🟢 |
| S12c — `MEILISEARCH_API_KEY` ausente/vacía en prod → excepción | `test_s12c_meilisearch_api_key_*` | 🟢 |
| S12d — prod con credenciales reales → arranca | `test_s12d_produccion_con_credenciales_reales_arranca` | 🟢 |
| S12e — dev con defaults → arranca (no-regresión) | `test_s12e_desarrollo_con_defaults_arranca` | 🟢 |
| S14a — `.jpg` magic bytes inválidos → 422 (mensaje conservado) | `test_s14a_foto_jpg_con_magic_bytes_invalidos_retorna_422` | 🟢 |
| S14b — `.jpg`/`.png` magic bytes correctos → 201 | `test_s14b_foto_con_magic_bytes_correctos_retorna_201[jpeg\|png]` | 🟢 |
| S14c — archivo > 5 MB → 413 (mensaje exacto) | `test_s14c_archivo_mayor_a_5mb_retorna_413` | 🟢 |
| S14d — comprobante `.pdf` válido → 201 (no-regresión) | `test_s14d_comprobante_pdf_valido_retorna_201` | 🟢 |
| S16a — prod: `/docs`/`/redoc`/`/openapi.json` → 404 | `test_s16a_produccion_docs_redoc_openapi_devuelven_404` | 🟢 |
| S16b — prod: `/health` → 200 `{"status":"ok"}` sin detalle | `test_s16b_produccion_health_publico_solo_status_ok` | 🟢 |
| S16c — dev: docs + health detallado conservados | `test_s16c_desarrollo_conserva_docs_y_health_detallado` | 🟢 |
| N-01 — `node-semver` resuelto | `npm audit --audit-level=low` → 0 vulns (comando, corrida LEAD) | 🟢 |
| Gate cobertura ≥85% (mismo `ci.yml`) | suite `--cov-fail-under=85` → **99.34%** | 🟢 |

## Propiedad de rutas — sin hallazgos

`git log origin/main..HEAD --name-only` agrupado por prefijo:

- `[LEAD]` → `contratos/CONTRATO-R3A-*.md`, `.gitignore` (S-14) ✅
- `[DEV]` → `backend/src/config.py`, `backend/src/modules/reclamos/service.py`, `backend/src/main.py`, `backend/src/modules/health/router.py`, `backend/.env.example`, `informes/DEV-R3A.md` ✅
- `[TESTER]` → `backend/tests/test_s10_abuso_s{12,14,16}_*.py` + C1 en 6 archivos de `backend/tests/**`, `informes/TESTER-R3A.md` ✅

Ningún archivo fuera de ruta. El DEV **no** tocó `UPLOADS_DIR`, S-13, ni `backend/tests/**` (respetó el alcance).

## Arbitrajes

- **Ningún rojo.** Sin desacuerdos ni vueltas.

## Trampas / vacíos

- **Sin trampas.** Los 11+5+3 casos asertan comportamiento observable (excepción de arranque, status/mensajes exactos, `{"status":"ok"}`). N-01 verificado por comando real (`npm audit` → 0), no por suposición.

## C1 — Ajustes a pruebas exigidos por la behavior nueva

- La Decisión 2 (S-12 fail-closed solo en producción) rompió los tests que construyen app en `APP_ENV=production` con `RABBITMQ_URL`/`MEILISEARCH_API_KEY` en default. Ajuste (6 archivos): fijar esas dos variables no-default, conservando el `MYSQL_PASSWORD` real de pruebas. Justificado textualmente (S-12 remediation + contrato §S-12).

## NO VERIFICADO

- Ninguno. N-01 se verifica por comando (no por pytest) y quedó cubierto.

## Desenlace

Ronda 3 Lote A **APROBADA**. Listo para PR `security/fix-r3a → main` con esta matriz en la descripción. No se mergea ni se hace push a `main` (competencia humana).
