# Informe DEV — KAN-23 (UX-T05): Fase 2A Rediseño Recuperación de Contraseña (`HU-02`: `/recuperar` y `/restablecer` en Auth Aislado)

- **Rol:** DEV
- **Contrato:** `contratos/CONTRATO-KAN-23.md` (v1.0, Aprobado)
- **Wireframes / Design System:** `docs/ux/wireframes/HU-02.md`, `docs/ux/DESIGN-SYSTEM.md`
- **ADRs aplicados:** `ADR-0017` (anti-enumeración), `ADR-0021` (CSS Modules, primitivas UI, `lucide-react` nominal)
- **Rama:** `feat/kan-23-fase2a-recuperacion-hu02`

---

## 1. Resumen de lo implementado

1. **Solicitud de recuperación (`/recuperar`) — `Recuperar.tsx` + `Recuperar.module.css`:**
   - Eliminado `const styles` inline; estilizado con CSS Modules (`max-width: 440px` desktop / `100%` móvil `375px`), `<PageMain>`, primitivas UI (`Card`, `Input`, `Button`, `AlertBanner`) e íconos nominales de `lucide-react` (`aria-hidden={true}`).
   - Conserva `<h1>Recuperar contraseña</h1>`, `#email` (`autoComplete="email"`), botón `"Enviar enlace"`, validación cliente sin llamada `fetch` (con `aria-invalid="true"` y un único `role="alert"` para vacío/formato inválido) y mensaje genérico `200 OK` en `AlertBanner` (`role="status"`, `ADR-0017`).
   - Agregado enlace SPA `<Link to="/login">Volver a iniciar sesión</Link>` al pie del formulario (`§3.1 #3`).
2. **Restablecimiento aislado (`/restablecer?token=...`) — `Restablecer.tsx` + `Restablecer.module.css`:**
   - Eliminado `const styles` inline; migrado a CSS Modules, `<PageMain>` y primitivas UI.
   - **Aislamiento estricto (`HU-02` CA-3):** cero `<nav>` y cero enlaces hacia `/`, `/catalogo`, `/carrito`, `/receta` o `/registro`.
   - **Sin pre-validación al montar (`§3.2 #2` diferido):** no ejecuta ningún `fetch` al montar; solo invoca `POST /api/v1/auth/restablecer` al enviar el formulario.
   - Agregado botón accesible Mostrar/ocultar contraseña (`type="button"`, `aria-pressed`, `aria-label` `"Mostrar contraseña"` / `"Ocultar contraseña"`) alternando ambos campos `#password` y `#confirm_password` entre `type="password"` y `type="text"`.
   - Conserva error de contraseñas no coincidentes sin `fetch` (`role="alert"` `"Las contraseñas no coinciden."`), estado éxito `200 OK` ocultando el formulario (`role="status"` + `<Link to="/login">Ir a iniciar sesión</Link>`) y estado error `400` ocultando completamente el formulario (`role="alert"` `"El enlace de recuperación es inválido o ha expirado"` + `<Link to="/recuperar">Solicitar nuevo enlace</Link>`).

---

## 2. Verificaciones ejecutadas por DEV

- `cd frontend && npm run build` (`tsc && vite build`): **EXIT 0** (sin errores de TypeScript ni nuevas dependencias npm).
- Verificación estática sobre `Recuperar.tsx` y `Restablecer.tsx`:
  - `const styles`: 0 ocurrencias.
  - `<nav>` o enlaces hacia la tienda en `Restablecer.tsx`: 0 ocurrencias.
  - `import *` desde `lucide-react`: 0 ocurrencias.
  - `<main>` crudos: 0 ocurrencias.
- *Nota de caja negra:* No se leyeron ni ejecutaron archivos en `frontend/tests/**`, ni se modificaron `backend/**`, `contratos/**`, `frontend/package.json` ni `SECURITY-REPORT.md`.

---

## 3. Variables de entorno, migraciones y prueba manual

- **Variables de entorno nuevas:** Ninguna.
- **Migraciones / Backend:** Ninguna.
- **Prueba manual rápida:**
  1. `cd frontend && npm run dev`
  2. Abrir `/recuperar`: validar correo inválido (`aria-invalid` + `role="alert"`), envío `200 OK` (`role="status"`) y enlace SPA `"Volver a iniciar sesión"`.
  3. Abrir `/restablecer?token=demo`: verificar ausencia total de navegación a tienda, cero llamadas de red al montar, toggle Mostrar/ocultar contraseña (`aria-pressed`), error de coincidencia, éxito (`Ir a iniciar sesión`) y error `400` ocultando el formulario (`Solicitar nuevo enlace`).
