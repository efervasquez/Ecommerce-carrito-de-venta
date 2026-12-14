# CONTRATO — KAN-23 [UX-T05] Fase 2A: Rediseño Recuperación de Contraseña (`HU-02`: `/recuperar` y `/restablecer` en Auth Aislado)

**Tipo:** Feature (Rediseño UI + mejoras UI `§3.1 #1 y #3`; sin endpoint nuevo de pre-validación `§3.2 #2` diferido)  
**Versión:** v1.0  
**Estado:** Aprobado (2026-12-13, pre-aprobación humana sobre criterios ratificados del Gate Humano 13/12/2026)  
**Origen:** Jira `KAN-23` (`UX-T05`, Épica `KAN-18`) · `docs/ux/wireframes/HU-02.md` · `ADR-0017` · `ADR-0021` · `docs/pm/EVALUACION-UX-ALCANCE.md`

---

## Paquete de contexto

| Fuente | Por qué entra |
|---|---|
| Jira `KAN-23` (`UX-T05`, Fase 2A) | Rediseñar `/recuperar` y `/restablecer` en **Auth Aislado** (sin navegación de tienda en `/restablecer`, `HU-02` CA-3); agregar botón Mostrar/ocultar contraseña en `/restablecer` (`§3.1 #1`) y enlace `"Volver a iniciar sesión"` en `/recuperar` (`§3.1 #3`). Sin endpoint nuevo. |
| `docs/ux/wireframes/HU-02.md` y `docs/ux/DESIGN-SYSTEM.md` | Tarjeta Auth `max-width: 440px` desktop / `100%` móvil `375px`, aislamiento estricto de `/restablecer`, reemplazo total del formulario en `enlaceInvalido`. |
| `frontend/src/pages/{Recuperar,Restablecer}.tsx` y `frontend/tests/{Recuperar,Restablecer,HU02Login}.test.tsx` | Estado actual y 6 pruebas existentes (2 + 3 + 1) que deben seguir 100% en verde. |

---

## Interfaz observable

- **Rutas SPA:** `/recuperar` (`Recuperar.tsx`), `/restablecer?token=...` (`Restablecer.tsx` dentro de `AuthIsolatedLayout`).
- **Backend:** Cero cambios. Consume exclusivamente `POST /api/v1/auth/recuperar` y `POST /api/v1/auth/restablecer` (NO llama a ningún `GET` de pre-validación al montar `/restablecer`).

---

## Comportamiento observable

### 1. Solicitud de recuperación (`/recuperar`) — `Recuperar.tsx`
- Estilizado con CSS Modules (`Recuperar.module.css`) y primitivas UI (`Card`, `Input`, `Button`, `AlertBanner`), eliminando `const styles` inline, usando `<PageMain>` e íconos nominales `lucide-react` con `aria-hidden="true"`.
- Conserva `<h1>Recuperar contraseña</h1>`, `<label htmlFor="email">Correo electrónico</label>`, `<input id="email" name="email" type="email" autoComplete="email" />`, botón submit `"Enviar enlace"`.
- Validación cliente sin llamar a `fetch`: email vacío (`"El campo email es requerido."`) o formato inválido (`"Formato de correo electrónico inválido"`) con `aria-invalid="true"` y `role="alert"`.
- Éxito (`200 OK`): muestra `AlertBanner` (`role="status"`) con el mensaje genérico devuelto por el backend (`ADR-0017` anti-enumeración).
- **Mejora UI aprobada (`§3.1 #3`):** enlace SPA **`<Link to="/login">Volver a iniciar sesión</Link>`** al pie del formulario.

### 2. Restablecimiento aislado (`/restablecer?token=...`) — `Restablecer.tsx`
- Estilizado con CSS Modules (`Restablecer.module.css`) y primitivas UI (`Card`, `Input`, `Button`, `AlertBanner`), eliminando `const styles` inline y usando `<PageMain>`.
- **Aislamiento estricto (`HU-02` CA-3):** **NUNCA** renderizar `<nav>` ni enlaces hacia la tienda (`/`, `/catalogo`, `/carrito`, `/receta`, `/registro`).
- **Sin pre-validación al montar (`§3.2 #2` diferido):** montar `/restablecer?token=ABC` no realiza ninguna llamada `fetch` hasta pulsar `"Actualizar contraseña"`.
- Conserva `<h1>Restablecer contraseña</h1>`, `#password` (`name="password"`, `autoComplete="new-password"`), `#confirm_password` (`name="confirm_password"`, `autoComplete="new-password"`), inicialmente `type="password"`, botón submit `"Actualizar contraseña"`.
- **Botón Mostrar / ocultar contraseña (`§3.1 #1`):** botón accesible `type="button"` con `aria-pressed` y `aria-label` `"Mostrar contraseña"` / `"Ocultar contraseña"` alternando ambos inputs entre `password` y `text`.
- **Contraseñas no coinciden:** muestra `role="alert"` `"Las contraseñas no coinciden."` sin invocar `fetch`.
- **Éxito (`200 OK`):** oculta el formulario, muestra mensaje en `role="status"` y enlace SPA **`<Link to="/login">Ir a iniciar sesión</Link>`**.
- **Token inválido / expirado (`400`):** oculta completamente los inputs `password`/`confirm_password`, muestra `role="alert"` **`"El enlace de recuperación es inválido o ha expirado"`** y enlace SPA **`<Link to="/recuperar">Solicitar nuevo enlace</Link>`**.

---

## Nombres que no se negocian

| Tipo | Valor exacto | Origen |
|---|---|---|
| Rutas | `/recuperar`, `/restablecer`, `/login` | `App.tsx`, `CONTRATO-HU-02.md` |
| Enlace nuevo en `/recuperar` | `"Volver a iniciar sesión"` → `/login` | `KAN-23`, `EVALUACION-UX-ALCANCE.md:35` |
| Textos preservados | `"Recuperar contraseña"`, `"Correo electrónico"`, `"Enviar enlace"`, `"Restablecer contraseña"`, `"Nueva contraseña"`, `"Confirmar contraseña"`, `"Actualizar contraseña"`, `"Las contraseñas no coinciden."`, `"El enlace de recuperación es inválido o ha expirado"`, `"Solicitar nuevo enlace"`, `"Ir a iniciar sesión"` | `Recuperar.test.tsx`, `Restablecer.test.tsx`, `wireframes/HU-02.md` |

---

## Pruebas existentes que siguen en verde

```text
cd frontend
npm test
npm run build
```

*(Base a preservar: 22 archivos / 157 tests + nuevas pruebas `frontend/tests/Kan23Recuperacion.test.tsx`.)*

---

## Rutas de cada rol

| Rol | Rutas | Origen |
|---|---|---|
| **TESTER** | `frontend/tests/Kan23Recuperacion.test.tsx`, `informes/TESTER-KAN-23.md` | `AGENTS.md` |
| **DEV** | `frontend/src/pages/Recuperar.{tsx,module.css}`, `frontend/src/pages/Restablecer.{tsx,module.css}`, `informes/DEV-KAN-23.md` | `AGENTS.md` |
| **Solo LEAD / humano** | `contratos/CONTRATO-KAN-23.md`, `informes/VEREDICTO-KAN-23.md` | `AGENTS.md` |

---

## Changelog

| Versión | Fecha | Cambio | Motivo | Aprobado por |
|---|---|---|---|---|
| v1.0 | 2026-12-13 | Contrato inicial Fase 2A (`KAN-23` / `UX-T05`) | Pre-aprobación humana (13/12/2026) sobre `ADR-0017`, `ADR-0021` y `EVALUACION-UX-ALCANCE.md` | Usuario humano (pre-aprobado 13/12/2026) |
