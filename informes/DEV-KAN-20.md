# Informe DEV — KAN-20 (UX-T02): Fase 1A Rediseño Storefront Auth (`HU-01`) + Redirección por Rol y Ayuda Neutra Anti-Enumeración

- **Rol:** DEV
- **Contrato:** `contratos/CONTRATO-KAN-20.md` (v1.0, Aprobado)
- **Wireframes / Design System:** `docs/ux/wireframes/HU-01.md`, `docs/ux/DESIGN-SYSTEM.md`
- **ADRs aplicados:** `ADR-0017` (tokens/anti-enumeración), `ADR-0021` (CSS Modules, primitivas UI, `lucide-react` nominal)
- **Rama:** `feat/kan-20-fase1a-auth-hu01`

---

## 1. Resumen de lo implementado

1. **Rediseño con CSS Modules y primitivas UI (cero `const styles` inline):**
   - `frontend/src/pages/Home.tsx` + `frontend/src/pages/Home.module.css`
   - `frontend/src/pages/Registro.tsx` + `frontend/src/pages/Registro.module.css`
   - `frontend/src/pages/Activar.tsx` + `frontend/src/pages/Activar.module.css`
   - `frontend/src/pages/Login.tsx` + `frontend/src/pages/Login.module.css`
   - Las 4 vistas utilizan `<PageMain>` (cero `<main>` anidados dentro de `StorefrontLayout`, preservando `<main>` en montaje aislado), primitivas de `frontend/src/components/ui/index.ts` (`Card`, `Input`, `Button`, `AlertBanner`), tokens WCAG 2.1 AA de `tokens.css` e íconos nominales de `lucide-react` con `aria-hidden={true}`.
2. **Inicio (`/`) — `Home.tsx`:**
   - Conserva `<h1>Botica la Luz</h1>`, enlaces `<Link to="/login">Iniciar sesión</Link>` y `<Link to="/registro">Registrarme</Link>` en estado invitado, y `"Sesión iniciada como {usuario.email}"` + botón `"Cerrar sesión"` (`clearSession()`) cuando está autenticado.
   - Reemplazados `<a href="/catalogo">` y `<a href="/carrito">` por enlaces SPA `<Link to="/catalogo">Explorar catálogo</Link>` y `<Link to="/carrito">Ver carrito</Link>`.
3. **Registro rápido (`/registro`) — `Registro.tsx`:**
   - Mantiene el único campo `Correo electrónico` (`id="email"`, `name="email"`, `type="email"`, `autoComplete="email"`, LPDP) y botón `"Registrarme"`.
   - Validación cliente sin llamada a `fetch`: marca `aria-invalid="true"` y muestra un único `role="alert"` (`"El campo email es requerido."` o `"Formato de correo electrónico inválido"`).
   - En envío exitoso (`HTTP 200`), muestra `AlertBanner` (`role="status"`) con el mensaje anti-enumeración exacto `"Si el correo ingresado es válido, recibirás un enlace de activación en tu buzón."` (`ADR-0017`).
   - Agregado bloque de ayuda permanente neutro (`Hallazgo #4 Opción A`) con enlaces SPA `<Link to="/login">Inicia sesión</Link>` y `<Link to="/recuperar">Recuperar contraseña</Link>`.
4. **Activación (`/activar?token=...`) — `Activar.tsx`:**
   - Conserva `#password` y `#confirm_password` (`autoComplete="new-password"`, inicialmente `type="password"`).
   - Agregado botón accesible Mostrar/ocultar contraseña (`type="button"`, `aria-pressed`, `aria-label` `"Mostrar contraseña"` / `"Ocultar contraseña"`) que alterna ambos campos entre `password` y `text`.
   - Agregado checklist visual en tiempo real de los 4 requisitos (`>= 8` caracteres, mayúscula, minúscula, número) + coincidencia entre campos (feedback exclusivamente visual; no bloquea el envío cuando las contraseñas coinciden).
   - Conserva mensajes exactos en éxito (`"Cuenta activada exitosamente"` con `role="status"` + `<Link to="/login">Ir a iniciar sesión</Link>`), desajuste (`"Las contraseñas no coinciden."` con `role="alert"` sin `fetch`) y error `400` (`"El enlace de activación es inválido o ha expirado"` con `role="alert"` + `<Link to="/registro">Solicitar registro nuevamente</Link>`).
5. **Inicio de sesión (`/login`) — `Login.tsx`:**
   - Conserva `#email` (`autoComplete="email"`), `#password` (`autoComplete="current-password"`), botón `"Iniciar sesión"`, alerta `role="alert"` para error `401` y enlaces `<Link to="/recuperar">¿Olvidaste tu contraseña?</Link>` y `<Link to="/registro">Regístrate</Link>`.
   - Agregado botón accesible Mostrar/ocultar contraseña (`type="button"`, `aria-pressed`, `aria-label` `"Mostrar contraseña"` / `"Ocultar contraseña"`).
   - Exportado `getDefaultRouteForRole(rol: string): string`:
     - `'admin'` → `'/backoffice/despacho'`
     - `'supervisor'` → `'/backoffice/reportes'`
     - `'motorizado'` → `'/despacho'`
     - `'cliente'` / fallback → `'/catalogo'`
   - Redirección post-login respetando `?next=` únicamente cuando es una ruta interna relativa segura (inicia con un solo `/`, descarta `//`, `/\`, esquemas externos y saltos de línea — protección anti Open Redirect).

---

## 2. Verificaciones ejecutadas por DEV

- `cd frontend && npm run build` (`tsc && vite build`): **EXIT 0** (sin errores de compilación ni nuevas dependencias npm).
- Verificación estática sobre `Home.tsx`, `Registro.tsx`, `Activar.tsx`, `Login.tsx`:
  - `const styles`: 0 ocurrencias.
  - `<a href`: 0 ocurrencias (100% navegación SPA `<Link>`).
  - `import *` desde `lucide-react`: 0 ocurrencias.
  - `<main>` crudos: 0 ocurrencias (todos usan `<PageMain>`).
- *Nota de caja negra:* No se leyeron ni ejecutaron archivos en `frontend/tests/**`, ni se modificaron `backend/**`, `frontend/package.json` ni `contratos/**`.

---

## 3. Variables de entorno, migraciones y prueba manual

- **Variables de entorno nuevas:** Ninguna.
- **Migraciones / Backend:** Ninguna (cero cambios de backend).
- **Prueba manual rápida:**
  1. `cd frontend && npm run dev`
  2. Abrir `/` en desktop (`1440px`) y móvil (`375px`): comprobar tarjeta centrada y navegación SPA a `/catalogo` y `/carrito`.
  3. Abrir `/registro`: probar correo inválido (`aria-invalid="true"` + `role="alert"`), envío exitoso (`role="status"` anti-enumeración) y enlaces neutros a `/login` y `/recuperar`.
  4. Abrir `/activar?token=test`: probar botón Mostrar/ocultar contraseña (`aria-pressed`), checklist en vivo al escribir y mensaje de contraseñas no coincidentes.
  5. Abrir `/login`, `/login?next=/checkout` y `/login?next=https://evil.com`: verificar toggle de contraseña y redirección segura por rol / `?next=` interno.
