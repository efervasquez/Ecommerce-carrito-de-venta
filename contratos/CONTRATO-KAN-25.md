# CONTRATO — KAN-25 [UX-T07] Fase 3A (Must): Rediseño Despacho Logístico (`HU-08`) + dropdowns motorizados/zonas, responsable en historial y `Excepciones técnicas`

**Tipo:** Feature (Backend aditivo + Rediseño UI `HU-08` + `Hallazgo #2 Opción A` + `§3.2 #6` / `DT-07.2` + `§3.1 #9`)  
**Versión:** v1.0  
**Estado:** Aprobado (2026-12-13, pre-aprobación humana sobre criterios ratificados del Gate Humano 13/12/2026)  
**Origen:** Jira `KAN-25` (`UX-T07`, Épica `KAN-18`) · `docs/ux/wireframes/HU-08.md` · `docs/pm/EVALUACION-UX-ALCANCE.md` (`Hallazgo #2 Opción A`) · `docs/aq/EVALUACION-ARCH-REDISENO-UX.md` (`§2.1 #5`, `DT-07.2`) · `ADR-0013` · `ADR-0015` · `ADR-0021`

---

## Paquete de contexto

| Fuente | Por qué entra |
|---|---|
| Jira `KAN-25` (`UX-T07`, Fase 3A Must) | Rediseño `/backoffice/despacho` y `/despacho` (mobile-first `375px`), stepper visual de 4 estados, pestaña `"Excepciones técnicas (Incidencia de stock)"` retirando `incidencia_stock` de `#estado`, nuevo endpoint RBAC `GET /api/v1/despacho/motorizados` usando `email` (LPDP `ADR-0015`), dropdown de zonas vía `GET /api/v1/zonas`, y `usuario_email`/`usuario_rol` en historial. |
| `docs/ux/wireframes/HU-08.md` y `docs/aq/EVALUACION-ARCH-REDISENO-UX.md` (`§2.1 #5`, `§2.2 #2`) | Contratos API exactos de `GET /api/v1/despacho/motorizados` y `HistorialEstadoItem`, sin migración Alembic ni columna `nombre`. |
| `backend/src/modules/despacho/{router,schemas,service,auth}.py` y `backend/tests/test_hu08_despacho.py` | Implementación actual y pruebas backend de `HU-08`. |
| `frontend/src/services/despacho.ts`, `frontend/src/pages/{BackofficeDespacho,Despacho}.tsx`, `frontend/tests/{BackofficeDespacho,Despacho}.test.tsx` | Estado actual y 8 pruebas frontend (4 + 4) que ya mockean `GET /api/v1/despacho/motorizados` y `GET /api/v1/zonas` y deben seguir 100% en verde. |

---

## Interfaz observable

- **API REST Backend (`/api/v1/despacho/*`):**
  1. `GET /api/v1/despacho/motorizados` (nuevo, RBAC `require_admin`).
  2. `GET /api/v1/despacho/pedidos/{numero}/historial` (ampliación aditiva backwards-compatible con `usuario_email` y `usuario_rol`).
- **Frontend SPA:** `/backoffice/despacho` (`BackofficeDespacho.tsx`), `/despacho` (`Despacho.tsx`), `frontend/src/services/despacho.ts` (`getMotorizados`, `MotorizadoItem`, `HistorialEstado`).

---

## Comportamiento observable

### 1. Backend — `GET /api/v1/despacho/motorizados` (`DT-07.2`, `ADR-0015`)
- **Autorización RBAC:** `Depends(require_admin)`.
  - Sin token / token inválido → `HTTP 401`.
  - Rol `cliente`, `motorizado` o `supervisor` → `HTTP 403`.
  - Rol `admin` → `HTTP 200 OK`.
- **Respuesta `200 OK` (`list[MotorizadoItem]`):**
  - Consulta usuarios con `rol == 'motorizado'` y `estado == 'activo'`, ordenados por `email ASC, id ASC`.
  - Cada elemento expone estrictamente: `{"id": int, "email": str, "rol": "motorizado"}`.
  - **Nunca** incluye `password_hash`, usuarios inactivos/suspendidos ni usuarios de otros roles (`admin`, `cliente`, `supervisor`).

### 2. Backend — Responsable en `GET /api/v1/despacho/pedidos/{numero}/historial`
- `HistorialEstadoItem` conserva `estado_anterior`, `estado_nuevo`, `usuario_id`, `timestamp` y agrega los campos opcionales:
  - `usuario_email: Optional[str] = None`
  - `usuario_rol: Optional[str] = None`
- `DespachoService.historial()` hace `outerjoin(Usuario, PedidoEstadoHistorial.usuario_id == Usuario.id)`:
  - Cuando `usuario_id` existe, devuelve su `email` y `rol`.
  - Cuando `usuario_id` es `None` (ej. creación automática por webhook Stripe), devuelve `usuario_email: null`, `usuario_rol: null`.
- Cero migraciones de base de datos.

### 3. Frontend — Buzón de despacho (`/backoffice/despacho`) — `BackofficeDespacho.tsx`
- CSS Modules (`BackofficeDespacho.module.css`) + primitivas UI (`Card`, `Badge`, `Button`, `AlertBanner`, `DataTable`), cero `const styles` inline, `<PageMain>`, `lucide-react` nominal con `aria-hidden="true"`.
- **Hallazgo #2 Opción A (`incidencia_stock` aislado):**
  - El selector `<select id="estado">` incluye **exclusivamente** `"Todos"` (`""`) y los **4 estados obligatorios** (`Registrado`, `Preparando producto`, `En camino`, `Entregado`). **NO incluye `'incidencia_stock'` en `#estado`.**
  - Pestaña/sección dedicada **`"Excepciones técnicas (Incidencia de stock)"`** (botón/tab accesible con contador de pedidos en `incidencia_stock` consultados con `getPedidos({ estado: 'incidencia_stock' })`) que muestra dichos pedidos con badge de advertencia y `"Ver historial"`, sin botones de transición logística.
  - En la pestaña principal del buzón, los pedidos en `incidencia_stock` no se mezclan con el ciclo logístico de 4 estados.
- **Dropdown de motorizados (`§3.2 #6`):**
  - Reemplaza `<input id="motorizado" type="number">` por **`<select id="motorizado">`** poblado con `getMotorizados()` (`<option value={m.id}>{m.email} (#{m.id})</option>`), preservando `<label htmlFor="motorizado">` y compatibilidad con `BackofficeDespacho.test.tsx:217-219`.
- **Stepper visual de 4 estados + responsable en historial (`§3.1 #9`, `§3.2 #6`):**
  - Al abrir `"Ver historial"` (`aria-label="Historial de {numero}"`), renderiza un stepper visual con los 4 pasos (`Registrado`, `Preparando producto`, `En camino`, `Entregado`) indicando el progreso (para `incidencia_stock`, muestra badge de excepción técnica en lugar de forzar los 4 pasos) y la lista `<ol>` mostrando el responsable (`fila.usuario_email` si existe, o `"Sistema"` si `null`).
- Conserva: `"Buzón de despacho"`, `"Resumen por zona"` con tabla (`Zona`, `Distrito`, `Registrados`, `Preparando producto`, `En camino`, `Entregados`), `"Asignar lote"`, secciones `aria-label="Zona {zonaId}"`, checkboxes `aria-label="Seleccionar {numero}"`, `"Ver historial"`.

### 4. Frontend — Hoja de ruta motorizado (`/despacho`) — `Despacho.tsx`
- CSS Modules (`Despacho.module.css`) + primitivas UI (`Card`, `Badge`, `Button`, `AlertBanner`), cero `const styles` inline, `<PageMain>`, diseño mobile-first (`375px`) con controles táctiles `>= 44px`.
- **Dropdown de zonas (`§3.2 #6`):**
  - Reutiliza `getZonas()` de `frontend/src/services/pagos.ts` (`GET /api/v1/zonas`).
  - Reemplaza `<input id="zona" type="number">` por **`<select id="zona">`** con `<option value={z.id}>{z.nombre} - {z.distrito}</option>` (inicializado en `zonas[0]?.id ?? 1`).
- **Stepper visual de 4 estados + responsable en historial:** igual que en `BackofficeDespacho.tsx` (`usuario_email` o `"Sistema"`).
- Conserva `{isReclamosEnabled() && <InspeccionCampo />}`, `"Despacho de pedidos"`, `"Pendientes (FIFO)"`, `"Auto-asignar"`, `"Mis pedidos"`, botones secuenciales `"En camino"` y `"Entregado"`, `"Ver historial"`.

---

## Nombres que no se negocian

| Tipo | Valor exacto | Origen |
|---|---|---|
| Endpoint nuevo | `GET /api/v1/despacho/motorizados` | `EVALUACION-ARCH-REDISENO-UX.md:223`, `BackofficeDespacho.test.tsx:133` |
| Campos DTO motorizado | `id`, `email`, `rol` | `EVALUACION-ARCH-REDISENO-UX.md:226` |
| Campos nuevos historial | `usuario_email`, `usuario_rol` | `EVALUACION-ARCH-REDISENO-UX.md:237-238`, `KAN-25` |
| Servicio frontend | `getMotorizados` en `frontend/src/services/despacho.ts` | `CONTRATO-KAN-25.md` |
| Pestaña excepciones | `"Excepciones técnicas (Incidencia de stock)"` | `EVALUACION-UX-ALCANCE.md:115`, `KAN-25` |
| Selectores preservados | `#estado` (solo 4 estados + `"Todos"`), `#motorizado` (`<select>`), `#zona` (`<select>`), `aria-label="Historial de {numero}"`, `"Sistema"` | `BackofficeDespacho.test.tsx`, `Despacho.test.tsx`, `KAN-25` |

---

## Pruebas existentes que siguen en verde

```text
cd frontend
npm test
npm run build

cd backend
.\.venv\Scripts\python.exe -m pytest tests/test_hu08_despacho.py tests/test_kan25_despacho.py -q --color=no
```

*(Además se verifica cobertura >= 85% en el módulo `src/modules/despacho` y ausencia de hallazgos Bandit MEDIUM/HIGH en `backend/src/modules/despacho`.)*

---

## Rutas de cada rol

| Rol | Rutas | Origen |
|---|---|---|
| **TESTER** | `backend/tests/test_kan25_despacho.py`, `frontend/tests/Kan25Despacho.test.tsx`, `informes/TESTER-KAN-25.md` | `AGENTS.md` |
| **DEV** | `backend/src/modules/despacho/{schemas,service,router}.py`, `frontend/src/services/despacho.ts`, `frontend/src/pages/{BackofficeDespacho,Despacho}.{tsx,module.css}`, helpers en `frontend/src/**` (sin tests), `informes/DEV-KAN-25.md` | `AGENTS.md` |
| **Solo LEAD / humano** | `contratos/CONTRATO-KAN-25.md`, `informes/VEREDICTO-KAN-25.md` | `AGENTS.md` |

---

## Changelog

| Versión | Fecha | Cambio | Motivo | Aprobado por |
|---|---|---|---|---|
| v1.0 | 2026-12-13 | Contrato inicial Fase 3A (`KAN-25` / `UX-T07`) Backend + Frontend | Pre-aprobación humana (13/12/2026) sobre `Hallazgo #2 Opción A`, `DT-07.2`, `ADR-0013`, `ADR-0015` y `ADR-0021` | Usuario humano (pre-aprobado 13/12/2026) |
