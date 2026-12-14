# Informe DEV — KAN-25 (UX-T07): Fase 3A Rediseño Despacho Logístico (`HU-08`) Backend + Frontend

- **Rol:** DEV
- **Contrato:** `contratos/CONTRATO-KAN-25.md` (v1.0, Aprobado)
- **Wireframes / Evaluación ARCH:** `docs/ux/wireframes/HU-08.md`, `docs/aq/EVALUACION-ARCH-REDISENO-UX.md` §2.1 `#5` y §2.2 `#2`
- **ADRs aplicados:** `ADR-0013` (`incidencia_stock`), `ADR-0015` (LPDP `email`, sin columna `nombre` ni migración DB), `ADR-0021` (CSS Modules, primitivas UI, `lucide-react` nominal)
- **Rama:** `feat/kan-25-fase3a-despacho-hu08`

---

## 1. Resumen de lo implementado

### Backend (`backend/src/modules/despacho/`, cero migraciones Alembic)
1. **`schemas.py`:**
   - Agregado `MotorizadoItem` (`id: int`, `email: str`, `rol: Literal["motorizado"] = "motorizado"`).
   - Ampliado `HistorialEstadoItem` de forma aditiva backwards-compatible con `usuario_email: Optional[str] = None` y `usuario_rol: Optional[str] = None`.
2. **`service.py`:**
   - Agregado `DespachoService.listar_motorizados()`: consulta estrictamente `(Usuario.id, Usuario.email, Usuario.rol)` donde `rol == "motorizado"` y `estado == "activo"`, ordenado por `email ASC, id ASC` (nunca consulta ni expone `password_hash`, inactivos ni otros roles).
   - Actualizado `DespachoService.historial()` con `.outerjoin(Usuario, PedidoEstadoHistorial.usuario_id == Usuario.id)` para devolver `usuario_email` y `usuario_rol` cuando existe actor, o `None` cuando `usuario_id` es `None` (sistema/webhook).
3. **`router.py`:**
   - Agregado `GET /api/v1/despacho/motorizados` (`response_model=list[MotorizadoItem]`) protegido estrictamente con `Depends(require_admin)`.

### Frontend (`frontend/src/`)
1. **`services/despacho.ts`:**
   - Exportados `MotorizadoItem`, `getMotorizados()` (`GET /api/v1/despacho/motorizados`) y campos opcionales `usuario_email` / `usuario_rol` en `HistorialEstado`.
2. **`components/DespachoHistorial.{tsx,module.css}`:**
   - Componente compartido de historial accesible (`aria-label="Historial de {numero}"`) con stepper visual de los 4 estados (`Registrado`, `Preparando producto`, `En camino`, `Entregado`), badge de excepción técnica cuando el pedido está en `incidencia_stock` y lista `<ol>` mostrando responsable (`usuario_email` o `"Sistema"` si `null`).
3. **`pages/BackofficeDespacho.{tsx,module.css}`:**
   - Eliminado `const styles` inline; migrado a CSS Modules, `<PageMain>`, primitivas UI (`Card`, `Badge`, `Button`, `AlertBanner`, `DataTable`) e íconos nominales `lucide-react` (`aria-hidden={true}`).
   - **Hallazgo #2 Opción A:** retirado `'incidencia_stock'` de `<select id="estado">` (solo `"Todos"` + 4 estados obligatorios), excluidos los pedidos `incidencia_stock` del buzón principal y aislados en la pestaña accesible **`"Excepciones técnicas (Incidencia de stock)"`** con contador alimentada por `getPedidos({ estado: 'incidencia_stock' })`, mostrando badge de advertencia y `"Ver historial"` sin botones de transición logística.
   - Reemplazado `#motorizado` por **`<select id="motorizado">`** poblado vía `getMotorizados()` con `<option value={m.id}>{m.email} (#{m.id})</option>`.
   - Conserva `"Buzón de despacho"`, `"Resumen por zona"` (`DataTable`), `"Asignar lote"`, secciones `aria-label="Zona {zonaId}"`, checkboxes `aria-label="Seleccionar {numero}"` y `"Ver historial"`.
4. **`pages/Despacho.{tsx,module.css}`:**
   - Diseño mobile-first (`375px`, controles táctiles `>= 44px`), sin `const styles` inline, con `<PageMain>` y primitivas UI.
   - Reemplazado `#zona` por **`<select id="zona">`** poblado vía `getZonas()` de `services/pagos.ts` (`{zona.nombre} - {zona.distrito}`, con fallback `<option value={1}>Zona 1</option>`).
   - Integrado `<DespachoHistorial />` (stepper de 4 estados + responsable) y preservado `{isReclamosEnabled() && <InspeccionCampo />}`.

---

## 2. Verificaciones ejecutadas por DEV

- `cd backend && .\.venv\Scripts\python.exe -m py_compile src/modules/despacho/schemas.py src/modules/despacho/service.py src/modules/despacho/router.py`: **EXIT 0**.
- Verificación de rutas FastAPI cargadas en `src.modules.despacho.router`: incluye `/despacho/motorizados` y `/despacho/pedidos/{numero}/historial`.
- `cd backend && .\.venv\Scripts\python.exe -m bandit -r src/modules/despacho -q`: **EXIT 0** (0 hallazgos).
- `cd frontend && npm run build` (`tsc && vite build`): **EXIT 0** (chunks lazy separados `BackofficeDespacho`, `Despacho`, `despacho`).
- Verificación estática sobre `BackofficeDespacho.tsx`, `Despacho.tsx`, `DespachoHistorial.tsx`: 0 `const styles`, 0 `import *` de `lucide-react`, 0 `<main>` crudos.
- *Nota de caja negra:* No se leyeron ni ejecutaron archivos en `backend/tests/**` ni `frontend/tests/**`, ni se modificaron `contratos/**` ni `SECURITY-REPORT.md`.

---

## 3. Variables de entorno, migraciones y prueba manual

- **Variables de entorno nuevas:** Ninguna.
- **Migraciones Alembic:** Ninguna (`Usuario` ya contiene `id`, `email`, `rol`, `estado` y `PedidoEstadoHistorial` ya tiene `usuario_id`).
- **Prueba manual rápida:**
  1. `GET /api/v1/despacho/motorizados` con token `admin` → `200 OK` lista ordenada por `email ASC`; con `cliente`/`motorizado`/`supervisor` → `403`; sin token → `401`.
  2. Abrir `/backoffice/despacho`: validar que `#estado` solo tenga `"Todos"` + 4 estados, verificar pestaña `"Excepciones técnicas (Incidencia de stock)"`, seleccionar motorizado en `#motorizado`, asignar lote y abrir `"Ver historial"` para ver el stepper de 4 pasos + responsable.
  3. Abrir `/despacho` en móvil (`375px`): seleccionar zona en `#zona`, probar `Auto-asignar`, `En camino`, `Entregado` y `"Ver historial"`.
