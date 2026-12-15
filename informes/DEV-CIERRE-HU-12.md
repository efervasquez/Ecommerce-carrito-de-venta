# DEV — Cierre HU-12 (entregable parcial: tooling de cobertura + diagnóstico Dependabot)

| Campo | Valor |
|---|---|
| **Contrato** | `contratos/CONTRATO-CIERRE-HU-12.md` v1.0 |
| **Rama** | `feat/hu-12-gate-cobertura` |
| **Commit** | `a573892` — `[DEV] build(deps-dev): add pytest-cov>=7.1.0 for coverage gate` |
| **Estado** | Entregado: `requirements-dev.txt` + gate en `ci.yml` aplicado tras GO explícito del LEAD (`e937615`); rama sincronizada con `main` (#16/#17/#19, merge `bf3a676`) |

## 1. Hecho

### 1.1 `backend/requirements-dev.txt`

```diff
 pytest-asyncio>=1.5.0
+pytest-cov>=7.1.0
 bandit>=1.9.4
```

- Versión medida en `backend/.venv`: `pytest-cov 7.1.0` / `coverage 7.18.0`.
- `.github/workflows/ci.yml` ya instala `requirements.txt` + `requirements-dev.txt` y ya cachea por `backend/requirements-dev.txt`, así que el paso de instalación no requiere cambios.

### 1.2 Gate en `.github/workflows/ci.yml` (APLICADO tras GO del LEAD, commit `e937615`)

En el paso `Ejecutar suite Pytest`:

```diff
-        run: pytest -q --color=no
+        run: pytest -q --color=no --cov=src.core.rbac --cov=src.core.rate_limit --cov=src.modules.usuarios --cov=src.modules.auth --cov=src.modules.pagos --cov-report=term-missing --cov-fail-under=85
```

- **Corrección post-arbitraje (LEAD)**: la primera versión usaba forma de archivo (`--cov=src/core/rbac.py`), que pytest-cov reporta como `module-not-imported`; se corrigió a forma de módulo (`src.core.rbac`), como en esta línea. Evidencia: CI run `49671142462` (71.83% agregado sin rbac/rate_limit; 333 passed, 15 skipped).
- `--cov-fail-under=85` opera sobre el total agregado de los 5 objetivos (decisión `L-2`); `term-missing` reporta por módulo.
- Rama sincronizada con `main` antes de editar (merge `bf3a676`, incluye #16/#17/#19 con actions en `v7`); no se tocó nada más del archivo.
- No se ejecutó `pytest` local: hay una suite del TESTER corriendo en la MySQL compartida (`L-3`). La validación del gate es el CI al abrir el PR.

### 1.3 Nota de ejecución local

- Lancé un `pytest --cov` local antes de recibir la sincronización del LEAD; coincidió con actividad en la MySQL compartida `test_botica` y produjo fallos en cadena. Lo detuve para respetar `L-3` (un solo pytest a la vez) y **no** uso ese resultado como medición. La medición autoritativa de cobertura corresponde al TESTER (`L-1`).

## 2. Diagnóstico Dependabot #15–#22 (sin mergear nada, `L-5`)

### #15 — React 19 + `@types/react` 19 (FRONTEND CI ROJO)

- **Causa raíz confirmada** (log del job `152954576632`): `npm ci` falla con `ERESOLVE`.
  - El PR sube `react` `18.3.1 → 19.3.1` y `@types/react` `18.3.32 → 19.3.3`.
  - Deja sin tocar `react-dom` `^18.3.1` y `@types/react-dom` `^18.3.7`.
  - `@types/react-dom@18.3.7` declara peer `@types/react@^18.0.0`, en conflicto con `@types/react@19.3.3`.
  - Además `react-dom@18.3.1` no es compatible en runtime con `react@19`.
- **Recomendación**: cerrar #15 y abrir tarea/rama aparte para **upgrade coordinado React 19**:
  - `react` y `react-dom` a `^19.3.1`; `@types/react` a `^19.3.3` y `@types/react-dom` a `^19.3.0` (última en npm: `19.3.0`).
  - Peers verificados: `@testing-library/react@16.3.3` (`^18 || ^19`), `react-router-dom@7.18.7` (`>=18`), `lucide-react@1.91.0` (`^18 || ^19`), `@tanstack/react-query@5.108.7` (`^18 || ^19`), `@vitejs/plugin-react@5.2.0` (compatible). `zustand@4.5.7` también declara React 19; `zustand@5` exige `>=18`.
  - Escaneo de `frontend/src`: ya usa `createRoot`; no hay `ReactDOM.render`, `findDOMNode`, `defaultProps`, `propTypes`, `JSX.Element` global ni `useRef()` sin argumento. `React.forwardRef` aparece en `Button.tsx:10` e `Input.tsx:12` (sigue soportado en 19, deprecado). Esperar ajustes menores de tipos con `@types/react@19` y validar con `tsc`, Vitest, build y Playwright E2E.

### #18 — `jsdom` 25.0.1 → 31.2.0 (CI verde)

- Solo entorno de pruebas (no entra al bundle ni al build de producción).
- **Riesgo real**: `engines` exige `node ^22.22.2 || ^24.15.0 || >=26.0.0`; `AGENTS.md §3` dice "Node.js 20+". Un dev con Node 20 o 22 < 22.22.2 fallaría al instalar/ejecutar tests (CI usa Node 22 último y local `v24.21.0`, ambos OK).
- Cambios mayores de DOM/CSS/eventos de jsdom no están cubiertos 100% por la suite, pero Vitest corre completo en CI. **Riesgo global: BAJO**. Si se mergea, actualizar el requisito de Node en docs.

### #20 — `@types/node` 22.20.8 → 26.6.12 (CI verde)

- Solo tipos; no cambia runtime ni bundle.
- **Riesgo real**: los tipos describen APIs de Node 26 mientras CI ejecuta Node 22 (y local Node 24). Código que use APIs nuevas de Node compilaría pero fallaría en el runtime de tooling. Uso actual acotado a `node:url` (`vite.config.ts`) y `process.env` (`playwright.config.ts`).
- `vitest@5.1.2` acepta `@types/node ^22 || >=24`. **Riesgo global: BAJO**, pero introduce desalineación tipos/runtime; ideal alinear Node del CI antes o quedarse en 22.x.

### #21 — `zustand` 4.5.7 → 5.1.0 (CI verde)

- Dependencia de runtime del bundle. Cambios mayores de v5: sin export default (el proyecto ya usa `{ create }`), requiere React 18+ (`useSyncExternalStore` nativo; el proyecto usa React 18.3.1), igualdad por `Object.is` en selectores.
- Las 24 lecturas de store revisadas seleccionan primitivos o acciones estables; no hay selectores que devuelvan objetos nuevos ni middleware `persist`; los 3 stores son `create()` simples.
- **Riesgo real: BAJO-MEDIO**; los tests cubren los stores, pero conviene smoke E2E de auth/hidratación, checkout y toasts tras el merge.

### #22 — `vite` 7.3.8 → 8.4.2 (CI verde)

- Mayor del toolchain de build: Vite 8 usa Rolldown por defecto; el CI valida `vitest` y que `vite build` termine, **no** que el bundle de producción funcione en navegador.
- **Riesgo real: MEDIO**: posible diferencia de chunking/assets con hash, CSS y comportamiento del dev server/proxy; el despliegue IIS depende de `dist/assets` con hash y `index.html` sin cache (`frontend/web.config`), y de la CSP. Además `engines` exige `node ^20.19.0 || >=22.12.0` (rompe Node 20.0–20.18).
- Peers OK: `@vitejs/plugin-react@5.2.0` declara `vite ^4.2..^8`; `vitest@5.1.2` declara `vite ^6.4 || ^7 || ^8`.
- **Recomendación**: tras mergear, ejecutar Playwright E2E contra `vite preview` (bundle real) y revisar `dist/` antes de desplegar a IIS.

## 3. Cómo se prueba a mano

- `git show a573892 -- backend/requirements-dev.txt` para el cambio de tooling.
- `backend/.venv/Scripts/python.exe -m pip install -r backend/requirements-dev.txt` (pytest-cov ya instalado en local).
- Cuando el LEAD dé GO y se aplique CI: correr la suite completa con los flags de cobertura (coordinado con TESTER, un solo pytest a la vez).

## 4. Variables de entorno / migraciones

- Ninguna variable nueva ni migración.

## 5. Impacto en pruebas existentes

- Ninguno: `pytest-cov` es dependencia de desarrollo y no altera los tests.
