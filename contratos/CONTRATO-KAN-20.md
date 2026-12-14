# CONTRATO — KAN-20 [UX-T02] Fase 1A: Rediseño Storefront Auth (`HU-01`) + redirección por rol y ayuda neutra anti-enumeración

**Tipo:** Feature (Rediseño UI + comportamiento post-login `§3.2 #1` + `Hallazgo #4 Opción A`)  
**Versión:** v1.0  
**Estado:** Aprobado (2026-12-13, pre-aprobación humana sobre criterios ratificados del Gate Humano 13/12/2026)  
**Origen:** Jira `KAN-20` (`UX-T02`, Épica `KAN-18`) · `docs/ux/wireframes/HU-01.md` · `docs/pm/EVALUACION-UX-ALCANCE.md` · `docs/aq/EVALUACION-ARCH-REDISENO-UX.md` · `ADR-0017` · `ADR-0021`

---

## Paquete de contexto

| Fuente | Por qué entra |
|---|---|
| Jira `KAN-20` (`UX-T02`, Fase 1A) | Alcance exacto: rediseño `/`, `/registro`, `/activar`, `/login` con CSS Modules y primitivas UI; toggle contraseña en `/login` y `/activar`; indicador de requisitos/coincidencia en `/activar`; redirección post-login por rol (`admin` → `/backoffice/despacho`, `supervisor` → `/backoffice/reportes`, `motorizado` → `/despacho`, `cliente` → `/catalogo`); ayuda neutra anti-enumeración en `/registro`. |
| `docs/ux/wireframes/HU-01.md` y `docs/ux/DESIGN-SYSTEM.md` | Wireframes `HU-01-S1`..`S4`, tarjetas Auth `max-width: 440px` en desktop / `100%` en `375px`, tokens WCAG 2.1 AA y contratos ARIA a preservar. |
| `contratos/CONTRATO-HU-01.md` (`v1`) y `adrs/0017-tokens-seguridad.md` | Mensajes exactos no negociables, regla de contraseña (min 8 chars, 1 mayúscula, 1 minúscula, 1 número), anti-enumeración `HTTP 200` en `/registro` y formulario de un solo campo `email`. |
| `adrs/0021-arquitectura-ui-design-system.md` (Aceptado) | CSS Modules (`*.module.css`), primitivas `frontend/src/components/ui/index.ts`, `lucide-react` nominal con `aria-hidden="true"`, cero CDN. |
| `docs/aq/EVALUACION-ARCH-REDISENO-UX.md` (§2.1 `#1`, §2.2 `#4`) | Validación segura de `?next=` anti Open Redirect y protección anti-enumeración `ADR-0017`. |
| `frontend/src/pages/{Home,Registro,Activar,Login}.tsx` y `frontend/tests/{Login,Registro,Activacion,HU02Login}.test.tsx` | Estado actual y pruebas existentes que deben mantenerse 100% en verde. |

---

## Interfaz observable

- **Rutas SPA (sin cambios de path):** `/`, `/registro`, `/activar?token=...`, `/login` (con parámetro opcional `?next=...`).
- **Helper exportado:** `getDefaultRouteForRole(rol: string): string` (exportado desde `frontend/src/pages/Login.tsx`).
- **Backend:** Cero cambios. Consume `POST /api/v1/auth/registro`, `POST /api/v1/auth/activar` y `POST /api/v1/auth/login` existentes.

---

## Comportamiento observable

### 1. Inicio (`/`) — `Home.tsx`
- Estilizado con CSS Modules (`*.module.css`) y primitivas UI (`Card`, `Button`), eliminando `const styles` inline y usando `<PageMain>`.
- Conserva `<h1>Botica la Luz</h1>`.
- **Guest:** muestra enlaces `<Link to="/login">Iniciar sesión</Link>` y `<Link to="/registro">Registrarme</Link>`.
- **Autenticado:** muestra `"Sesión iniciada como {usuario.email}"` y botón `"Cerrar sesión"` que ejecuta `clearSession()`.
- Enlaces SPA (`<Link>`, no `<a href>`): `"Explorar catálogo"` (`/catalogo`) y `"Ver carrito"` (`/carrito`).

### 2. Registro rápido (`/registro`) — `Registro.tsx`
- Estilizado con CSS Modules + primitivas (`Card`, `Input`, `Button`, `AlertBanner`), sin `const styles` inline, usando `<PageMain>`.
- **Único campo de entrada (`HU-01` CA-1 / LPDP):** `Correo electrónico` (`id="email"`, `name="email"`, `type="email"`, `autoComplete="email"`). Ningún campo adicional (sin nombre, DNI ni teléfono).
- Botón submit con texto exacto `"Registrarme"`.
- **Correo inválido o vacío:** bloquea envío (`fetch` no se llama), marca `aria-invalid="true"` y muestra alerta `role="alert"` (`"Formato de correo electrónico inválido"` para formato inválido; `"El campo email es requerido."` si vacío).
- **Envío exitoso (`HTTP 200`):** muestra `role="status"` con el mensaje exacto `"Si el correo ingresado es válido, recibirás un enlace de activación en tu buzón."` (anti-enumeración `ADR-0017`, idéntico para correos nuevos o duplicados).
- **Ayuda permanente neutra (`Hallazgo #4 Opción A`):** muestra texto neutro orientativo para usuarios que ya tuvieran cuenta (sin revelar jamás si el correo existe), con enlaces SPA a `"Inicia sesión"` (`/login`) y a recuperación de contraseña (`/recuperar`, ej. `"Recuperar contraseña"` / `"¿Olvidaste tu contraseña?"`).

### 3. Activación de cuenta (`/activar?token=...`) — `Activar.tsx`
- Estilizado con CSS Modules + primitivas (`Card`, `Input`, `Button`, `AlertBanner`), sin `const styles` inline, usando `<PageMain>`.
- Campos `id="password"` (`name="password"`, `autoComplete="new-password"`) y `id="confirm_password"` (`name="confirm_password"`, `autoComplete="new-password"`), inicialmente `type="password"`.
- **Botón Mostrar / ocultar contraseña (`§3.1 #1`):** botón accesible (`type="button"`, `aria-pressed`, `aria-label` con `"Mostrar"`/`"Ocultar"`) que alterna `type="password"` ↔ `type="text"` sin loguear ni almacenar texto plano.
- **Indicador visual en tiempo real de requisitos y coincidencia (`§3.1 #2`, `CONTRATO-HU-01` DP-2):** muestra en tiempo real el cumplimiento de:
  1. Al menos 8 caracteres
  2. Al menos una letra mayúscula
  3. Al menos una letra minúscula
  4. Al menos un número
  5. Coincidencia entre contraseña y confirmación
  *(Solo feedback visual; no bloquea el envío hacia `POST /api/v1/auth/activar` cuando ambas contraseñas coinciden, preservando `Activacion.test.tsx`.)*
- **Camino feliz (`200 OK`):** muestra `"Cuenta activada exitosamente"` (`role="status"`) y enlace `<Link to="/login">Ir a iniciar sesión</Link>`.
- **Token inválido (`400`):** muestra `role="alert"` `"El enlace de activación es inválido o ha expirado"` y enlace hacia `/registro`.
- **Contraseñas no coinciden:** muestra `role="alert"` `"Las contraseñas no coinciden."` sin llamar a `fetch`.

### 4. Inicio de sesión (`/login`) — `Login.tsx`
- Estilizado con CSS Modules + primitivas (`Card`, `Input`, `Button`, `AlertBanner`), sin `const styles` inline, usando `<PageMain>`.
- Campos `id="email"` (`name="email"`, `type="email"`, `autoComplete="email"`) e `id="password"` (`name="password"`, `type="password"`, `autoComplete="current-password"`).
- **Botón Mostrar / ocultar contraseña (`§3.1 #1`):** botón accesible (`type="button"`, `aria-pressed`, `aria-label` `"Mostrar contraseña"` / `"Ocultar contraseña"`) que alterna `type="password"` ↔ `type="text"`.
- Botón submit con texto exacto `"Iniciar sesión"`; enlaces `<Link to="/recuperar">¿Olvidaste tu contraseña?</Link>` y `<Link to="/registro">Regístrate</Link>`.
- **Error `401`:** muestra `role="alert"` con `"Credenciales inválidas o cuenta no activada."`.
- **Redirección post-login según rol (`§3.2 #1` / `KAN-20`):**
  - `getDefaultRouteForRole('admin')` → `'/backoffice/despacho'`
  - `getDefaultRouteForRole('supervisor')` → `'/backoffice/reportes'`
  - `getDefaultRouteForRole('motorizado')` → `'/despacho'`
  - `getDefaultRouteForRole('cliente')` (y cualquier otro rol / fallback) → `'/catalogo'`
- **Soporte seguro de retorno `?next=` (`EVALUACION-ARCH-REDISENO-UX.md:142`):**
  - Si `/login?next=/checkout` (ruta interna relativa que comienza con `/` y **NO** con `//`, sin protocolo externo), tras login exitoso navega a `next` (`/checkout`).
  - Si `?next=https://evil.com`, `?next=//evil.com` o `?next=javascript:alert(1)`, **ignora `next`** (anti Open Redirect) y navega a `getDefaultRouteForRole(response.usuario.rol)`.

---

## Nombres que no se negocian

| Tipo | Valor exacto | Origen |
|---|---|---|
| Rutas | `/`, `/registro`, `/activar`, `/login`, `/recuperar` | `CONTRATO-HU-01.md` §4, `App.tsx` |
| Exportación helper | `getDefaultRouteForRole` (export nominal en `frontend/src/pages/Login.tsx`) | `EVALUACION-ARCH-REDISENO-UX.md:137`, `KAN-20` |
| Destinos por rol | `admin` → `/backoffice/despacho`; `supervisor` → `/backoffice/reportes`; `motorizado` → `/despacho`; `cliente` → `/catalogo` | Jira `KAN-20` |
| Textos preservados | `"Botica la Luz"`, `"Crear cuenta"`, `"Registrarme"`, `"Si el correo ingresado es válido, recibirás un enlace de activación en tu buzón."`, `"Formato de correo electrónico inválido"`, `"Inicia sesión"`, `"Activar cuenta"`, `"Cuenta activada exitosamente"`, `"El enlace de activación es inválido o ha expirado"`, `"Ir a iniciar sesión"`, `"Iniciar sesión"`, `"Credenciales inválidas o cuenta no activada."`, `"¿Olvidaste tu contraseña?"`, `"Regístrate"`, `"Explorar catálogo"`, `"Ver carrito"` | `CONTRATO-HU-01.md` §4, `wireframes/HU-01.md:135-140` |

---

## Pruebas existentes que siguen en verde

```text
cd frontend
npm test
npm run build
```

*(Base a preservar: los 19 archivos / 119 tests de `KAN-19` en verde + nuevas pruebas de `KAN-20` en `frontend/tests/Kan20Auth.test.tsx` y/o ampliación de `Login.test.tsx` sin romper los 3 casos base.)*

---

## Rutas de cada rol

| Rol | Rutas | Origen |
|---|---|---|
| **TESTER** | `frontend/tests/Kan20Auth.test.tsx` (y opcionalmente ampliación de `Login.test.tsx` manteniendo los 3 casos existentes), `informes/TESTER-KAN-20.md` | `AGENTS.md` |
| **DEV** | `frontend/src/pages/{Home,Registro,Activar,Login}.tsx` + sus `*.module.css`, helpers internos en `frontend/src/**` (excluyendo tests), `informes/DEV-KAN-20.md` | `AGENTS.md` |
| **Solo LEAD / humano** | `contratos/CONTRATO-KAN-20.md`, `informes/VEREDICTO-KAN-20.md` | `AGENTS.md` |

---

## Fuera del contrato (decide el DEV)

- Nombres de clases CSS Modules, disposición interna del layout responsive de las tarjetas Auth (`375px` vs `1440px`) y diseño visual exacto del checklist de requisitos (respetando tokens WCAG AA de `DESIGN-SYSTEM.md` y `lucide-react` nominal con `aria-hidden="true"`).
- No se agregan dependencias npm nuevas ni se toca `backend/**`.

---

## Changelog

| Versión | Fecha | Cambio | Motivo | Aprobado por |
|---|---|---|---|---|
| v1.0 | 2026-12-13 | Contrato inicial Fase 1A (`KAN-20` / `UX-T02`) | Pre-aprobación humana (13/12/2026) sobre `ADR-0021`, `ADR-0017` y evaluaciones PM/ARCH | Usuario humano (pre-aprobado 13/12/2026) |
