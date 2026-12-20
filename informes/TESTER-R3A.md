# Informe TESTER — R3A (S-12 · S-14 · S-16)

- **Rol:** TESTER · **Ronda:** 3, lote A
- **Spec:** `contratos/CONTRATO-R3A-S14-S12-S16-N01.md` v1 (aprobada por el orquestador como autoridad, 20/12/2026)
- **Rama:** `security/fix-r3a` · **Fix del DEV:** `367e7cb` (S-12), `3a61cee` (S-14), `1bf241e` (S-16), informe `0512f4d`. N-01 ya resuelto (sin test backend).

## Resultado final

- **Suite completa backend:** `545 passed, 17 skipped`.
- **Gate de cobertura (idéntico a `ci.yml:80`):** `99.34%` agregado (umbral `--cov-fail-under=85` **alcanzado**).

| Módulo | Cobertura |
|---|---|
| `src/core/rbac.py` | 100% |
| `src/core/rate_limit.py` | 96% |
| `src/modules/auth/*` | 94-100% |
| `src/modules/pagos/*` | 95-100% |
| `src/modules/usuarios/*` | 100% |
| **TOTAL** | **99.34%** |

## Tabla caso → prueba

### S-12 (`test_s10_abuso_s12_credenciales.py`, 11 casos)

| Caso | Prueba | Resultado |
|---|---|---|
| S12a MYSQL_PASSWORD ausente/vacío/`ecommerce_pass` en prod → excepción | `test_s12a_mysql_password_ausente...` + `..._vacio_o_default[...]` | ✅ |
| S12b RABBITMQ_URL ausente/vacío/default/`guest:guest` en prod → excepción | `test_s12b_rabbitmq_url_ausente...` + `..._vacio_default_o_guest_guest[...]` | ✅ |
| S12c MEILISEARCH_API_KEY ausente/vacía en prod → excepción | `test_s12c_meilisearch_api_key_ausente...` + `..._vacia...` | ✅ |
| S12d prod con credenciales reales → arranca | `test_s12d_produccion_con_credenciales_reales_arranca` | ✅ |
| S12e dev con defaults → arranca (no-regresión) | `test_s12e_desarrollo_con_defaults_arranca` | ✅ |

### S-14 (`test_s10_abuso_s14_archivos.py`, 5 casos)

| Caso | Prueba | Resultado |
|---|---|---|
| S14a `.jpg` magic bytes ≠ JPEG → 422 (mensaje conservado) | `test_s14a_foto_jpg_con_magic_bytes_invalidos_retorna_422` | ✅ |
| S14b `.jpg`/`.png` magic bytes correctos → 201 | `test_s14b_foto_con_magic_bytes_correctos_retorna_201[jpeg|png]` | ✅ |
| S14c archivo > 5 MB → 413 (mensaje exacto) | `test_s14c_archivo_mayor_a_5mb_retorna_413` | ✅ |
| S14d comprobante `.pdf` válido → 201 (no-regresión) | `test_s14d_comprobante_pdf_valido_retorna_201` | ✅ |

### S-16 (`test_s10_abuso_s16_superficie.py`, 3 casos)

| Caso | Prueba | Resultado |
|---|---|---|
| S16a prod: `/docs`, `/redoc`, `/api/v1/openapi.json` → 404 | `test_s16a_produccion_docs_redoc_openapi_devuelven_404` | ✅ |
| S16b prod: `/api/v1/health` → 200 `{"status":"ok"}` sin detalle | `test_s16b_produccion_health_publico_solo_status_ok` | ✅ |
| S16c dev: docs + health detallado conservados | `test_s16c_desarrollo_conserva_docs_y_health_detallado` | ✅ |

## Nombres no negociables verificados textualmente

- `422` mensaje conservado «Formato de archivo no soportado. Debe ser JPG, PNG o PDF.»
- `413` «El archivo excede el tamaño máximo permitido (5 MB).» (con tildes, como en el contrato §Nombres no negociables — el "tamano maximo" del aviso era un typo de encoding).
- Health en producción `{"status":"ok"}` (igualdad exacta de dict).
- Docs en producción `404`.
- Magic bytes JPEG `FF D8 FF`, PNG `89 50 4E 47`, PDF `25 50 44 46`.

## C1 — Ajustes exigidos por la behavior nueva (documentados)

La Decisión 2 del contrato (S-12 fail-closed **solo en producción**) rompió todos los tests que construyen una app en `APP_ENV=production`, porque el entorno de pruebas deja `RABBITMQ_URL` en su default (`guest:guest`) y `MEILISEARCH_API_KEY` vacía. Ajuste: fijar valores no-default solo para esas dos variables (se **conserva** `MYSQL_PASSWORD` real de pruebas, que ya es no-default y permite conectar a la DB).

| Archivo | Cambio |
|---|---|
| `test_s10_abuso_jwt_secret.py` | `_build_app`: en prod, `RABBITMQ_URL`/`MEILISEARCH_API_KEY` no-default |
| `test_s10_abuso_guest_cart_secret.py` | idem |
| `test_s10_abuso_s02_cookie_guest.py` | idem |
| `test_s10_abuso_sandbox_pagos.py` | idem |
| `test_kan33_pagos_sandbox.py` | idem |
| `test_hu12_usuarios_rbac.py` | seed subproceso H-09: env con `RABBITMQ_URL`/`MEILISEARCH_API_KEY` no-default |

Justificación textual: `SECURITY-REPORT.md` S-12 remediation «sin defaults en producción» + contrato §S-12 (Decisión 2).

## Cómo se corren

```
cd backend
.\.venv\Scripts\python.exe -m pytest -q --color=no ^
  --cov=src.core.rbac --cov=src.core.rate_limit ^
  --cov=src.modules.usuarios --cov=src.modules.auth --cov=src.modules.pagos ^
  --cov-report=term-missing --cov-fail-under=85
```

Regla de 1 solo pytest respetada (verifiqué procesos antes de cada corrida).

## No verificables

- N-01 (`node-semver`): sin test de backend, por spec (verificado por comando `npm audit` — lo ejecuta el LEAD en el veredicto).
