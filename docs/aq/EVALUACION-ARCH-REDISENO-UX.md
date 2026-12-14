# Evaluación Técnica y de Arquitectura UI sobre Entrega UX y Evaluación PM — Botica la Luz

| Campo | Detalle |
|---|---|
| **Proyecto** | Plataforma E-commerce — Botica la Luz (`Ecommerce_DMC` / Jira `KAN`) |
| **Fecha** | 13/12/2026 |
| **Rol autor** | Arquitecto de Software (`ARCH`) |
| **Estado** | **Aprobado en Gate Humano (13/12/2026)** — `DT-01`–`DT-08` ratificados y `ADR-0021` pasado a `Aceptado`. |
| **ADR asociado** | [`adrs/0021-arquitectura-ui-design-system.md`](../../adrs/0021-arquitectura-ui-design-system.md) (Estado: `Aceptado`) |
| **Insumos verificados** | `docs/ux/INDICE-UX.md`, `docs/ux/DESIGN-SYSTEM.md`, `docs/ux/ARQUITECTURA-NAVEGACION.md`, `docs/pm/EVALUACION-UX-ALCANCE.md`, `TECH-DESIGN.md`, `adrs/0002`, `0004`, `0010`, `0013`, `0016`, `0017`, `0019`, `0020`, `frontend/package.json`, `frontend/vite.config.ts`, `frontend/index.html`, `backend/web.config`, `SECURITY-REPORT.md`, `AGENTS.md`, código fuente y tests en `frontend/` y `backend/` |
| **Restricción cumplida** | Solo documentación. No se modificó código en `frontend/` ni `backend/`, ni los ADRs existentes (`0001`–`0020`). |

---

## 0. Resumen Ejecutivo de Arquitectura

1. **Viabilidad técnica global:** La entrega UX (`docs/ux/`, 14 archivos) y el plan por fases propuesto por PM (`docs/pm/EVALUACION-UX-ALCANCE.md` §4.2) son **técnicamente viables y compatibles** con el stack vigente (`ADR-0002`, `ADR-0010`, `ADR-0019`, `ADR-0020`) bajo el entorno on-premise Windows 11 Pro / IIS 10 en red LAN protegida (`AGENTS.md` §3 y §8), **siempre que** se ratifiquen las decisiones del borrador `ADR-0021` y se respeten las salvaguardas críticas detectadas en el código real.
2. **Stack UI recomendado (`INDICE-UX.md` §5 → `ADR-0021` Propuesto):**
   - **Estilos:** **CSS Modules (`*.module.css`) + hoja global de tokens (`tokens.css`)** (Opción A) — cero runtime, build mínimo en Vite `7.3.1`, compatibilidad nativa con Vitest/jsdom y CSP de `backend/web.config:43`.
   - **Iconografía:** **`lucide-react`** (Opción A) con íconos importados individualmente (tree-shaking) y `aria-hidden="true"`, o fallback SVG inline curado; prohibidas icon fonts vía CDN.
   - **Gráficos HU-11:** **SVG / CSS puro** sobre tokens del Design System (Opción A) — 0 KB extra, cumple `ADR-0020` (sin BI pesado) y `RNF-01` (`<= 2.5s` bajo 250 usuarios).
   - **Tipografía LAN/IIS:** **Self-hosted `.woff2` vía `@fontsource/inter` (subconjunto `latin`) + `@fontsource/jetbrains-mono` (solo pesos necesarios)** o archivos locales en `frontend/public/fonts/` — cero peticiones a Google Fonts CDN, 100% compatible con `default-src 'self'` (`backend/web.config:43`).
   - **Virtualización `Catalogo.tsx`:** Habilitar **`measureElement`** dinámico de `@tanstack/react-virtual` (`^3.14.34`, `frontend/package.json:14`) retirando la altura fija `height: virtualItem.size` (`frontend/src/pages/Catalogo.tsx:114`) y manteniendo compatibilidad con `mockVirtualizerMeasurements()` en `frontend/tests/Catalogo.test.tsx:135-169`.
3. **Hallazgos técnicos críticos descubiertos al verificar el código fuente (no visibles solo en docs):**
   - **[CRÍTICO — HU-05 / PA-06]:** `POST /api/v1/checkout` es un endpoint **dual** (`backend/src/modules/carrito/router.py:117-129`, `backend/src/modules/pagos/service.py:107-211`). Para **guest** solo reserva stock 24h (`requiere_autenticacion=True`); para **autenticado** crea inmediatamente un `PaymentIntent` de Stripe y cambia el carrito a `en_pago`. El CTA unificado de `/carrito` **NO** debe llamar `POST /api/v1/checkout` cuando el usuario ya está autenticado (solo navegar a `/checkout`), porque dispararía un `PaymentIntent` huérfano antes de elegir dirección/entrega y consumiría cuota del rate limit de 3/min (`backend/src/core/rate_limit.py:131-136`).
   - **[CRÍTICO — CSP / Previews HU-06 y HU-09]:** `backend/web.config:43` define `img-src 'self' data: https:` **sin `blob:`**. Si la vista previa de archivos en `HU-06`/`HU-09` se implementa con `URL.createObjectURL()` (`blob:...`), IIS la bloqueará en producción. Debe usarse `FileReader.readAsDataURL()` (`data:`) o ampliar CSP (requiere decisión). Además, `Catalogo.tsx:119` y `Carrito.tsx:48` aún usan `https://placehold.co`, dependencia externa que debe reemplazarse por un SVG/data-URI local.
   - **[ALTO — HU-08 / RBAC `/despacho` y modelo `Usuario`]:** (1) `Usuario` (`backend/src/modules/auth/models.py:15-28`) **no tiene columna `nombre`**, solo `email` — el dropdown de motorizados y el responsable en historial deben mostrar `email` (cero migración de esquema y alineado a minimización LPDP `ADR-0015`); (2) `backend/src/modules/despacho/router.py:68-109` protege `/despacho/pedidos/pendientes`, `/mios`, `/auto-asignar` y `PATCH /estado` con `require_motorizado` **exclusivo** (`despacho/auth.py:53`), contradiciendo `docs/ux/ARQUITECTURA-NAVEGACION.md:146` que lista a `admin` en `/despacho`; (3) buena noticia: `frontend/tests/BackofficeDespacho.test.tsx:65,133-135` **ya mockea** `GET /api/v1/despacho/motorizados` y `GET /api/v1/zonas` (`pagos/router.py:26-32`) **ya permite** cualquier rol autenticado vía `require_user_id` (`pagos/auth.py:15-24`).
   - **[ALTO — Despliegue IIS 10]:** Además de `S-15` (`PATCH` ausente en `backend/web.config:25-31`), **`CORSMiddleware` en `backend/src/main.py:80` tampoco incluye `PATCH` en `allow_methods`**, y no existe aún un `frontend/web.config` versionado para SPA fallback de las 22 rutas ni declaración explícita de MIME `.woff2` (`NO VERIFICADO` en servidor IIS real).
   - **[BLOQUEO ARQUITECTÓNICO — Hallazgo #4]:** Reemplazar la respuesta neutra `HTTP 200` de `/registro` por un rechazo explícito `HTTP 409` (Opción B) contradice directamente un ADR aceptado (`adrs/0017-tokens-seguridad.md:61-67`) y debilita una fortaleza auditada en `SECURITY-REPORT.md:43`. Según `PLAYBOOK-ARCH.md` §Principio 4 y §Coordinación 2, se señala como **bloqueo** salvo reapertura formal de `ADR-0017`.

---

## 1. Evaluación de las 5 Decisiones Técnicas de Arquitectura UI (`INDICE-UX.md` §5)

Estado base verificado en `frontend/package.json:12-31`: React `18.3.1`, Vite `7.3.1`, TypeScript `5.9.3`, `@tanstack/react-query ^5.108.7`, `@tanstack/react-virtual ^3.14.34`, `react-router-dom ^7.18.7`, `zustand ^4.5.7`, `vitest ^5.1.2`, `jsdom ^25.0.1`. Actualmente **no existe ninguna hoja CSS ni framework de estilos**: todas las pantallas usan objetos inline `const styles: Record<string, React.CSSProperties>` (ej. `frontend/src/pages/Login.tsx:86-152`, `Catalogo.tsx:161-186`, `Carrito.tsx:121-142`, `BackofficeReportes.tsx:302-361`) y `frontend/src/main.tsx:1-9` no importa ningún archivo `.css`.

### 1.1 Decisión 1 — Sistema de estilos CSS: CSS Modules + `tokens.css` vs Tailwind CSS v4

| Criterio | Opción A: **CSS Modules (`*.module.css`) + `tokens.css`** *(Recomendada ARCH)* | Opción B: **Tailwind CSS v4 (`@tailwindcss/vite`) + `@theme` mapeado a tokens** |
|---|---|---|
| **Dependencias nuevas** | **0 dependencias** (soporte nativo integrado en Vite `7.3.1` y Vitest `5.1.2`). | `tailwindcss` + `@tailwindcss/vite` (motor Oxide binario nativo por OS Windows/Linux en CI). |
| **Compatibilidad CSP (`backend/web.config:43`)** | Total: genera un único CSS estático servido desde `'self'`, sin inyección en runtime. | Total: genera CSS estático en build desde `'self'`. |
| **Compatibilidad Vitest / jsdom** | Inmediata (`vitest` ya soporta `*.module.css` sin plugin extra). | Requiere asegurar integración con `frontend/tests/vitest.config.ts:1-10` (que hoy no carga `vite.config.ts` ni plugins). |
| **Velocidad de iteración en 22 rutas / 2 Shells** | Media-Alta: exige crear un `.module.css` por componente/página, pero con diseño limpio y separación clara de responsabilidad. | Muy Alta en prototipado responsive (`sm:`, `md:`, `xl:`), pero produce JSX verboso en 22 pantallas y dificulta auditar diffs en PRs. |
| **Auditoría de tokens WCAG AA (`DESIGN-SYSTEM.md`)** | Excelente: cada regla consume explícitamente `var(--color-*)`, `var(--space-*)`, `:focus-visible` y `@media (prefers-reduced-motion: reduce)` con mapeo 1:1 al documento UX. | Buena si se restringe estrictamente con `@theme`, pero propensa a escapes arbitrarios (`bg-[#...]`, valores fuera de escala) si no se añaden reglas lint. |
| **Riesgo en Windows / CI / offline LAN** | Nulo (sin binarios nativos extra, sin riesgo de `npm audit` por árbol de dependencias). | Bajo-Medio: depende de binarios nativos `@tailwindcss/oxide-win32-x64-msvc` / Linux CI y exige validar `vite 7.3.1` + Tailwind v4. |

- **Trade-off real:** Elegir **Opción A (CSS Modules + `tokens.css`)** sacrifica algo de velocidad de maquetado inicial (escribir clases semánticas en archivos `.module.css` aparte) a cambio de **cero dependencias nuevas**, cero riesgo en CI/Windows/Vitest, mapeo literal 1:1 con los tokens de `docs/ux/DESIGN-SYSTEM.md:29-143`, y mantenimiento trivial a largo plazo.
- **Recomendación ARCH:** **Opción A — CSS Modules (`*.module.css`) + `src/styles/tokens.css` + `src/styles/global.css`**. Si el humano prefiere Opción B por velocidad de maquetado, deberá aprobar explícitamente agregar `tailwindcss` + `@tailwindcss/vite` y alinear `frontend/tests/vitest.config.ts` con `frontend/vite.config.ts`.

---

### 1.2 Decisión 2 — Librería de iconografía: `lucide-react` vs SVGs inline curados (`<Icon />`)

| Criterio | Opción A: **`lucide-react`** *(Recomendada ARCH)* | Opción B: **Componente `<Icon />` con SVGs inline curados** |
|---|---|---|
| **Peso en bundle (gzip)** | Muy bajo gracias a ES modules tree-shakeable (~`3–6 KB` gz para los ~20–25 íconos necesarios). | Mínimo absoluto (~`1.5–3 KB` gz) y 0 dependencias npm. |
| **Consistencia visual y accesibilidad** | Trazo uniforme (`strokeWidth={1.75}`), alineado al pedido de `INDICE-UX.md:100`, fácil aplicación de `aria-hidden="true"` y tamaño proporcional. | Requiere curar y mantener manualmente cada `<path>` SVG para garantizar mismo `viewBox` y grosor de trazo. |
| **Seguridad / LAN / CSP** | Renderiza `<svg>` inline en React; cero peticiones de red, cero icon fonts externas, 100% compatible con `default-src 'self'`. | Mismo nivel de seguridad y compatibilidad CSP/LAN. |
| **Nota específica de dominio clínico** | `lucide-react` cubre carrito, menú, candado, alertas, cámara, camión, reloj, ojo, etc.; para el símbolo farmacéutico **`Rx`** se puede usar un badge textual `Rx` estilizado o un único SVG local de 6 líneas. | Permite incluir `Rx` en el mismo catálogo único. |
| **Mantenimiento / cadena de suministro** | 1 dependencia npm adicional sujeta a `npm audit` y Dependabot (`.github/dependabot.yml`). | 0 dependencias nuevas en `package.json`. |

- **Trade-off real:** **`lucide-react`** aporta velocidad y uniformidad visual inmediata con una única dependencia tree-shakeable auditable en CI; **SVGs inline curados** evita sumar una dependencia npm a cambio de curar manualmente ~20–25 SVGs y mantener consistencia de trazo.
- **Recomendación ARCH:** **Opción A (`lucide-react`)** con regla obligatoria en el contrato de Fase 0: **importar únicamente íconos nominales** (prohibido `import * as Icons from 'lucide-react'` para preservar tree-shaking), usar `aria-hidden="true"` en todo ícono decorativo (`DESIGN-SYSTEM.md:224`), y usar el badge textual `Rx` para recetas. *(Opción B es igualmente válida si el humano prioriza política estricta de cero dependencias nuevas.)*

---

### 1.3 Decisión 3 — Gráficos en Reportería (`HU-11`): SVG/CSS puro vs `recharts`

- **Restricciones verificadas:**
  - `adrs/0020-reporteria-backoffice.md:20-22` y `AGENTS.md` §9 obligan a optimizar recursos y evitar capas BI pesadas; `docs/pm/EVALUACION-UX-ALCANCE.md:44` condiciona los gráficos de `HU-11` a respetar la exclusión de BI avanzado y `RNF-01` (`<= 2.5s` bajo 250 usuarios).
  - `frontend/src/pages/BackofficeReportes.tsx:197-300` muestra únicamente 2 conjuntos visuales candidatos a barras proporcionales: (1) Balance de pedidos (**4 barras**: `Registrado`, `Preparando producto`, `En camino`, `Entregado`) y (2) Ranking de mayor rotación (lista corta de productos ordenados por `unidades_vendidas`).
  - `frontend/tests/ReportesBackoffice.test.tsx:228-261` valida los textos de los 4 estados y las tablas (`stock_bajo`, `quiebres`, `mayor_rotacion`) en `jsdom`.

| Criterio | Opción A: **Barras proporcionales en SVG / CSS puro** *(Recomendada ARCH)* | Opción B: **`recharts`** |
|---|---|---|
| **Impacto en bundle** | **0 KB** de dependencias externas. | ~`130–180 KB` gzip adicionales (`recharts` + subpaquetes `d3-*` + `lodash`). |
| **Compatibilidad Vitest/jsdom** | 100% determinista sin mocks (`ResizeObserver` no requerido). | `ResponsiveContainer` de `recharts` requiere mocks de dimensiones en `jsdom` y suele generar warnings/flakes en tests. |
| **Accesibilidad WCAG AA** | Alta: barras visuales con `aria-hidden="true"` acompañadas de la cifra exacta y tabla semántica paralela (`<table>` intacta). | Requiere trabajo extra para accesibilidad por teclado/lectores de pantalla. |
| **Escalabilidad BI futura** | Limitada a barras horizontales/proporcionales simples. | Soporta series temporales, tooltips complejos, zoom y múltiples ejes. |

- **Trade-off real:** **SVG/CSS puro** no cubre gráficos analíticos complejos (líneas multipunto, zoom temporal), pero para 4 barras de balance y un ranking horizontal cumple el 100% del alcance de `HU-11` sin penalizar bundle ni introducir ~40 subdependencias de `d3`/`recharts`.
- **Recomendación ARCH:** **Opción A (SVG/CSS puro)** usando los tokens de `DESIGN-SYSTEM.md` §2.4. Si en una versión futura post-MVP se incorpora BI avanzado con series temporales, se evaluará `recharts` bajo `React.lazy()` en un ADR separado.

---

### 1.4 Decisión 4 — Tipografía self-hosted sin CDN compatible con CSP `default-src 'self'` en IIS/LAN

- **Evidencia verificada:**
  - `backend/web.config:43` declara `Content-Security-Policy: default-src 'self'; script-src 'self' https://js.stripe.com; frame-src 'self' https://js.stripe.com https://hooks.stripe.com; connect-src 'self' https://api.stripe.com; img-src 'self' data: https:; style-src 'self' 'unsafe-inline'`.
  - No existe directiva `font-src`, por lo que los navegadores aplican el fallback **`default-src 'self'`** — cualquier solicitud a `https://fonts.googleapis.com` o `https://fonts.gstatic.com` será **bloqueada por la CSP** y violaría la política de aislamiento de red LAN corporativa (`AGENTS.md` §8).
  - `docs/ux/DESIGN-SYSTEM.md:90-92` requiere `Inter` (pesos `400`, `500`, `600`, `700`), `JetBrains Mono` (códigos `#BL-XXXX`, timestamps; pesos `500`/`600`) y `font-variant-numeric: tabular-nums`.

| Criterio | Opción A: **`@fontsource-variable/inter` (o `@fontsource/inter` latin 400/500/600/700) + `@fontsource/jetbrains-mono` (latin 500/600)** *(Recomendada ARCH)* | Opción B: **Archivos `.woff2` estáticos en `frontend/public/fonts/` + `@font-face` manual** | Opción C: **Solo pila del sistema (`system-ui`, `ui-monospace`) sin fuentes descargadas** |
|---|---|---|---|
| **Cumplimiento CSP `'self'` y LAN offline** | 100% — Vite empaqueta `.woff2` dentro de `dist/assets/` servido desde el mismo origen IIS (`'self'`). | 100% — servidos desde `/fonts/*.woff2` en `'self'`. | 100% — 0 peticiones de fuentes. |
| **Peso en red (primera carga)** | ~`35–55 KB` (`Inter` variable latin `.woff2`) + ~`18–25 KB` (`JetBrains Mono` latin `.woff2`), cacheados `immutable` en IIS. | Equivalente si se hace subsetting `latin` manual; riesgo de empaquetar fuentes completas (~300 KB) si no se hace subset. | **0 KB**. |
| **Mantenimiento y licencias** | Licencias SIL OFL 1.1 gestionadas por `pnpm`, hashes de caché automáticos de Vite, `font-display: swap` incluido. | Sin dependencia npm, pero exige gestionar manualmente subsetting, hashes de cache-busting y licencias. | Cero mantenimiento, pero no garantiza tipografía clínica uniforme entre Windows (`Segoe UI`), macOS (`SF Pro`) y Android (`Roboto`), ni la distinción de `JetBrains Mono`. |

- **Trade-off real:** **Opción A (`@fontsource`)** agrega ~60–80 KB transferidos una sola vez (cacheables por 1 año en IIS) y 2 paquetes estáticos (cero JS runtime), garantizando fidelidad exacta al `DESIGN-SYSTEM.md` §3 con `font-display: swap` y fallback `system-ui` para no bloquear el First Contentful Paint (`RNF-01`). **Opción B** evita dependencias npm a cambio de curar manualmente los `.woff2`. **Opción C** da 0 KB pero renuncia a `Inter` y `JetBrains Mono`.
- **Recomendación ARCH:** **Opción A (`@fontsource-variable/inter` + `@fontsource/jetbrains-mono` importando solo subset `latin`)**, o **Opción B** si el humano prefiere cero paquetes npm de fuentes. En ambos casos: (1) **prohibido Google Fonts CDN**; (2) configurar `font-display: swap` y fallback `system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif`; (3) asegurar MIME `font/woff2` en IIS 10 (ver §3.3).

---

### 1.5 Decisión 5 — Virtualización dinámica con `measureElement` en `Catalogo.tsx`

- **Evidencia verificada en código actual:**
  - `frontend/src/pages/Catalogo.tsx:39-45`: `useVirtualizer` usa `estimateSize: () => 330` fijo y **no** declara `measureElement`.
  - `frontend/src/pages/Catalogo.tsx:109-117`: cada `<article>` fija explícitamente `height: virtualItem.size` (`330px`) con `position: 'absolute'` y `transform: translateY(${virtualItem.start}px)`. En móvil `375px`, cuando un producto combina imagen + nombre largo + principios activos + 3 badges (`Oferta`, `Precios bajos`, `Requiere receta`) + alerta `stock < 6` + precio + botón `44px`, la tarjeta supera `330px` y **recorta o solapa contenido**; a la inversa, productos sin badges dejan espacios vacíos.
  - `frontend/src/pages/Catalogo.tsx:47-58`: el `useEffect` que dispara `fetchNextPage()` depende de `[catalogQuery, products.length, virtualizer]`. En `@tanstack/react-virtual` v3, la referencia del objeto `virtualizer` es estable entre scrolls; conviene depender del índice del último ítem visible (`lastVisibleIndex`) para evitar que la carga incremental deje de dispararse si el render no cambia `products.length`.
  - `frontend/tests/Catalogo.test.tsx:135-169`: ya define `mockVirtualizerMeasurements()` con `MockResizeObserver` y `getBoundingClientRect` mockeados (`width: 800, height: 600`). Sin embargo, `frontend/tests/setup.ts:1-9` no provee un polyfill global de `ResizeObserver`; si otros tests futuros montan `Catalogo` sin `mockVirtualizerMeasurements()`, `measureElement` de `@tanstack/react-virtual` hace fallback seguro a `getBoundingClientRect()` si `ResizeObserver` no existe, pero conviene probar explícitamente ambos casos.

| Criterio | Opción A: **`measureElement` dinámico en `@tanstack/react-virtual`** *(Recomendada ARCH)* | Opción B: **Mantener `estimateSize` fijo (por breakpoint JS `375px` vs `1440px`)** |
|---|---|---|
| **Eliminación de solapamientos en `375px` / `1440px` / zoom 200%** | Completa: mide la altura real de cada `<article>` tras layout y ante cambios de viewport (`WCAG 1.4.10`). | Parcial: siempre sobrestima o recorta según combinación de badges y longitud de `componentes`. |
| **Costo de implementación** | Bajo: en `Catalogo.tsx`, pasar `data-index={virtualItem.index}` y `ref={virtualizer.measureElement}` al nodo wrapper del ítem y **eliminar `height: virtualItem.size`** (manteniendo `estimateSize: () => 220` como estimado inicial y `gap` vía padding del wrapper). | Muy bajo, pero frágil ante datos reales variables. |
| **Riesgo de regresión en tests** | Bajo si se conserva `getItemKey: (i) => products[i]?.id ?? i`, el contenedor `aria-label="Productos del catálogo"` y el mock de `Catalogo.test.tsx:135-169` (verificar que el mock no devuelva `height: 600` desproporcionado que rompa la detección del último ítem visible). | Nulo en tests, pero deja defectos visuales reales en móvil `375px`. |

- **Trade-off real:** `measureElement` añade mediciones de DOM controladas por `ResizeObserver` (negligibles con `overscan: 3` y ~10–15 ítems montados) y exige verificar la interacción con `Catalogo.test.tsx:228-249`, pero es la única forma robusta de preservar scroll infinito virtualizado (`ADR-0010`) con tarjetas clínicas de altura variable en `375px`, `1440px` y zoom `200%`.
- **Recomendación ARCH:** **Opción A (`measureElement` dinámico)**, con 3 requisitos contractuales para el LEAD:
  1. Eliminar `height: virtualItem.size` del `<article>` y aplicar `ref={virtualizer.measureElement}` + `data-index={virtualItem.index}` en el contenedor posicionado (`position: absolute; top: 0; left: 0; width: 100%; transform: translateY(...)`).
  2. Ajustar el `useEffect` de `fetchNextPage` para observar el último índice visible real (`virtualItems[virtualItems.length - 1]?.index`).
  3. Reemplazar el placeholder externo `https://placehold.co/640x480?text=Producto` (`Catalogo.tsx:119` y `Carrito.tsx:48`) por un placeholder SVG local o data-URI sin tráfico externo.

---

## 2. Análisis Técnico de Contratos API, RBAC, Invariantes de Seguridad y Tests

### 2.1 Los 5 Ítems de `INDICE-UX.md` §3.2 Recomendados por PM

#### 1) `HU-01` — Redirección post-login según rol (Fase 1)
- **Estado actual verificado:**
  - `frontend/src/pages/Login.tsx:21-23`: tras `login(email, password)`, ejecuta `setSession(response.access_token, response.usuario)` y siempre `navigate('/')`.
  - `backend/src/modules/auth/service.py:225-230`: `POST /api/v1/auth/login` ya devuelve `usuario: { id, email, rol }` — **cero cambios de backend requeridos**.
  - `frontend/tests/Login.test.tsx:63-97`: solo verifica la llamada a `/api/v1/auth/login` y que no aparezca `MSG_LOGIN_FALLO`; no afirma la ruta destino (`MemoryRouter` sin verificación de ruta actual), aunque conviene agregar casos explícitos por rol. `frontend/tests/HU02Login.test.tsx:32-40` solo verifica el enlace a `/recuperar`.
- **Diseño técnico recomendado:**
  - Función pura `getDefaultRouteForRole(rol: string): string`:
    - `admin` → `/backoffice/reportes` (o `/backoffice/despacho`; ver `ARQUITECTURA-NAVEGACION.md:149` que marca `/backoffice/reportes` como inicio de `admin` y `supervisor`)
    - `supervisor` → `/backoffice/reportes` (si Hallazgo #1 elige Opción A) o `/backoffice/despacho` / `/backoffice/reportes` (si Opción B)
    - `motorizado` → `/despacho`
    - `cliente` (y fallback seguro) → `/catalogo`
  - **Soporte seguro de retorno (`?next=`):** si el usuario vino redirigido desde `/carrito` (flujo guest → checkout, HU-05) o `/receta` (HU-06), aceptar `next` **únicamente si es una ruta interna relativa que comience con `/` y no con `//`** (prevención de Open Redirect).
  - **Deuda técnica relacionada a resolver en Fase 0 (`useAuthStore.ts`):** `frontend/src/store/useAuthStore.ts:11-22` inicializa `accessToken: null, usuario: null` en memoria, aunque guarda `access_token` en `localStorage`. Al recargar la página (F5), los App Shells (`StorefrontLayout` / `BackofficeLayout`) perderían `usuario.rol`. En Fase 0 el root debe hidratar `usuario` llamando a `GET /api/v1/auth/me` (`backend/src/modules/auth/service.py:232-241`) si existe `access_token` en `localStorage` (limpiando sesión si devuelve `401`). *(Nota: mantener compatibilidad con la remediación futura de `SECURITY-REPORT.md` `S-13` cuando el token migre fuera de `localStorage`.)*
- **Impacto en API / RBAC / Tests:** API: ninguno. RBAC: el frontend redirige por conveniencia UX, pero el enforcement real sigue 100% en el backend (`AGENTS.md` §8). Tests: añadir casos en `Login.test.tsx` para los 4 roles y validar bloqueo de Open Redirect en `?next=`.

---

#### 2) `HU-05` — CTA unificado en `/carrito` preservando `PA-06` / `ADR-0016` (Fase 1)
- **Estado actual verificado (HALLAZGO CRÍTICO):**
  - En `frontend/src/pages/Carrito.tsx:30-39,103-111` hoy coexisten dos controles: botón `"Reservar y continuar"` que llama `checkoutCart()` (`POST /api/v1/checkout` sin body, `frontend/src/services/cart.ts:76-78`) y `<Link to="/checkout">Continuar al pago</Link>`.
  - En backend (`backend/src/modules/carrito/router.py:117-129` y `backend/src/modules/pagos/service.py:107-211`), `POST /api/v1/checkout` **tiene dos comportamientos completamente distintos según autenticación**:
    1. **Actor `guest` (`pagos/service.py:125-128`):** llama `cart_service.checkout_guest()` (`carrito/service.py:190-231`), que **crea la reserva 24h en ese instante** (cumpliendo `PA-06` / `ADR-0016:30-31`), aplica el techo de 1 checkout guest activo por IP (`carrito/service.py:350-367`, HTTP `409`), retorna `CheckoutResponse(message, reserva_expira_en, requiere_autenticacion=True)` y **no** crea `PaymentIntent`. Si el guest pulsa de nuevo, devuelve `409 "Ya existe una reserva activa para esta sesión."` (`carrito/service.py:204-208`).
    2. **Actor `autenticado` (`pagos/service.py:130-211`):** el stock **ya fue reservado al agregar al carrito** (`carrito/service.py:279-299`). Llamar `POST /api/v1/checkout` desde `/carrito` **prorroga a 10 min, cambia `cart.estado = "en_pago"` y crea inmediatamente un `Pago` + `PaymentIntent` de Stripe** con `metodo_entrega="retiro"` por defecto (`pagos/service.py:134`) **antes** de que el usuario elija delivery/retiro en `/checkout`, y quema 1 de los 3 cupos/min del rate limit (`rate_limit.py:131-136`).
  - Además, en `backend/src/modules/pagos/router.py:26-41`, `GET /api/v1/zonas` y `GET /api/v1/direcciones` exigen JWT (`require_user_id`), y `frontend/src/services/pagos.ts:71-75` **omite `credentials: 'include'`** (a diferencia de `cart.ts:37`).
- **Diseño técnico obligatorio para unificar el CTA sin violar `PA-06` ni `ADR-0013`:**
  - Un único CTA visible en `/carrito`: **`"Continuar al pago"`** (deshabilitado si carrito vacío o mutación en curso):
    - **Si el usuario está autenticado (`accessToken` presente):** navega directamente a `/checkout` (`navigate('/checkout')`) **sin invocar `POST /api/v1/checkout` en `/carrito`**. La reserva 24h ya nació al agregar (`PA-06`); `POST /api/v1/checkout` se dispara únicamente al pulsar `"Pagar ahora"` en `/checkout` con el `metodo_entrega` y `direccion_id` reales.
    - **Si el usuario es `guest` (`!accessToken`):**
      - Si `cart.reserva_expira_en` es `null`: el CTA dispara `POST /api/v1/checkout` (sin body) → crea la reserva 24h en el punto exacto de `PA-06` (`ADR-0016`) y valida el bloqueo de receta (`W-03`, `pagos/service.py:115-123`) → en éxito, actualiza `['carrito']`, informa que la reserva está activa y dirige a **`/login?next=/checkout`** (dado que `CheckoutResponse.requiere_autenticacion === true` y los endpoints de `/checkout` exigen JWT).
      - Si `cart.reserva_expira_en` ya existe: no re-invoca `POST /api/v1/checkout` (evita el `409` de `carrito/service.py:204-208`) y redirige a `/login?next=/checkout`.
  - **Nota de deuda técnica descubierta (transferencia guest → autenticado):** Al verificar `backend/src/modules/auth/service.py:205-230` y `backend/src/modules/carrito/service.py`, **no existe lógica de fusión (*merge*) del carrito `guest:<uuid>` hacia `user:<id>` al iniciar sesión** (`NO VERIFICADO` en contrato HU-05/HU-07; en el código actual `login` no recibe ni lee `guest_session_id`). El LEAD debe dejar explícito en el contrato de Fase 1C si el alcance del rediseño solo unifica el CTA manteniendo el comportamiento actual de `requiere_autenticacion` o si el PO solicita abrir un ticket adicional para *cart merge* guest→cliente (respetando `SECURITY-REPORT.md` `S-02` firma de cookie primero).
- **Invariantes de seguridad y tests:**
  - Invariante `PA-06` / `ADR-0016`: un guest **nunca** reserva al agregar; solo reserva al accionar el inicio de checkout.
  - Invariante `W-03`: si hay ítem con `requiere_receta=true` sin `receta_id`, `POST /api/v1/checkout` responde `409` con `RECETA_BLOCK_MESSAGE` (`pagos/service.py:123`) y el mensaje debe mostrarse con `role="alert"`.
  - `frontend/tests/Carrito.test.tsx:81-145`: actualmente **no** clickea `"Reservar y continuar"` ni `"Continuar al pago"`, por lo que la suite actual no se rompe; el TESTER deberá añadir pruebas para ambos caminos del CTA unificado (`autenticado → /checkout sin POST` y `guest → POST /checkout + manejo 409/429`).

---

#### 3) `HU-06` — Selector buscable por nombre en modal `Validación asistida` OCR preservando `PA-03` (Fase 2)
- **Estado actual verificado:**
  - `frontend/src/components/LeerReceta.tsx:152-183`: cuando el job devuelve `requiere_validacion`, renderiza un `<div role="dialog" aria-label="Validación asistida">` con `<input aria-label="Producto {indice}" type="number" value={item.producto_id ?? 0} />` (exige al paciente conocer el ID numérico interno de MySQL).
  - `backend/src/modules/catalogo/router.py:15-22`: `GET /api/v1/catalogo/buscar?q=...&limit=10` **ya existe**, es público, usa Meilisearch con tolerancia a typos (`ADR-0006`) y devuelve `CatalogoResponse` con `items: [{ id, nombre, componentes, stock_disponible, requiere_receta, ... }]`. Tiene rate limit de `20 req/s` por IP (`backend/src/core/rate_limit.py:60,90-106`).
  - `backend/src/modules/ocr/service.py:317-346`: `POST /api/v1/ocr/jobs/{job_id}/confirmar` recibe `[{ producto_id, cantidad }]`, verifica que cada producto exista (`422` si no), ejecuta `_validar_stock()` sobre **todos** los ítems y si **cualquiera** no tiene stock suficiente lanza `SinStockError` (`HTTP 409`, `backend/src/modules/ocr/router.py:93-94`) **antes** de invocar `_completar()` / `_insertar_en_carrito()`. Es decir, **`PA-03` (cero inserción parcial) está garantizado atómicamente en servidor**.
- **Diseño técnico recomendado:**
  - **Cero cambios en backend:** el modal consume `buscarCatalogo(termino, null, 8)` (`frontend/src/services/catalog.ts`) mediante un componente combobox accesible (`role="combobox"`, `aria-expanded`, `aria-controls`, `role="listbox"`, `role="option"`).
  - **Debounce obligatorio (`250–300 ms`)** + mínimo 2 caracteres (o búsqueda inicial con `item.texto` al abrir el desplegable) + cancelación/caché con TanStack Query (`queryKey: ['ocr-product-search', debouncedTerm]`, `staleTime: 30_000`) para no acercarse jamás al límite de `20 req/s` (`ADR-0019`).
  - **Resolución inicial de `item.producto_id`:** si el backend sugirió un `producto_id` válido (`ItemSugerido`, `ocr/service.py:135-140`), mostrar `item.texto` (y opcionalmente resolver su nombre vía `GET /api/v1/catalogo/productos/{id}` si hace falta); nunca permitir confirmar si algún ítem queda con `producto_id <= 0` o `null`.
  - **Corrección de edge case en `LeerReceta.tsx:95-121`:** hoy `confirmar()` ejecuta `navigate('/carrito')` en línea 107 **antes** de revisar `if (estado.estado === 'sin_stock')` en línea 108. Aunque normalmente el `409` cae al `catch`, debe comprobarse `estado.estado === 'completado'` antes de navegar a `/carrito` para blindar `PA-03` también en cliente.
  - **Botón `Cancelar` en modal:** cierra el diálogo y mantiene al usuario en la pantalla actual sin llamar a `/confirmar` ni alterar el carrito.
- **Invariantes de seguridad y tests:**
  - No se envía ni se persiste la imagen de receta en cliente/logs (LPDP `ADR-0015`; en servidor `_DOCUMENTOS.pop()` en `ocr/service.py:171,340`).
  - `frontend/tests/Receta.test.tsx:97-132` no mockea `/api/v1/catalogo/buscar` hoy (retorna `{}` por fallback en línea 128), pero solo dispara `requiere_validacion` y comprueba el texto `item.texto` (líneas 193-202). Al añadir interacción con el selector buscable, el TESTER deberá mockear `/api/v1/catalogo/buscar` y probar selección por nombre + confirmación `409 sin_stock` sin redirección (`PA-03`).

---

#### 4) `HU-07` — Manejo diferenciado de HTTP `429` (y errores de dominio `409`) en `Checkout.tsx` (Fase 1)
- **Estado actual verificado:**
  - `frontend/src/services/pagos.ts:71-85`: lanza `new Error(detail)` descartando `response.status`.
  - `frontend/src/pages/Checkout.tsx:110-114`:
    ```ts
    } catch (err) {
      setError(err instanceof Error && err.message ? MSG_OTHER : MSG_OTHER);
    ```
    Sobreescribe **cualquier** error HTTP del backend (`429`, `409`, `401`, `502`) con `MSG_OTHER` (`"El pago no pudo procesarse. Por favor intente con otra tarjeta"`).
  - **Verificación de códigos reales del backend:**
    - `HTTP 429`: `CartRateLimitMiddleware` en `backend/src/core/rate_limit.py:131-136` (`3 inicios de checkout/min/IP`, `ADR-0016` / `ADR-0019`): `detail = "Demasiados inicios de checkout. Intente nuevamente."`
    - `HTTP 409`:
      - Techo `1 checkout guest activo por IP` (`backend/src/modules/carrito/service.py:363-367`): `detail = "Ya existe un checkout guest activo para esta IP."`
      - Bloqueo por receta médica faltante (`backend/src/modules/pagos/service.py:123`): `detail = RECETA_BLOCK_MESSAGE`.
      - Reserva expirada (`pagos/service.py:164`): `detail = "La reserva no está vigente"`.
      - Carrito vacío (`pagos/service.py:132`): `detail = "El carrito está vacío"`.
- **Diseño técnico recomendado:**
  - Introducir clase tipada `PagosApiError extends Error { status: number; detail: string }` en `frontend/src/services/pagos.ts` (alineado al patrón ya existente `ApiError` en `services/auth.ts` y `OcrApiError` en `services/ocr.ts`).
  - Añadir `credentials: 'include'` en `frontend/src/services/pagos.ts:72` para coherencia con `cart.ts:37` (cookie `guest_session_id`).
  - En `Checkout.tsx:110-114`:
    - Si `err instanceof PagosApiError && err.status === 429`: mostrar `err.detail` (o mensaje claro de límite temporal con aviso de esperar unos minutos, distinto de rechazo de tarjeta).
    - Si `err instanceof PagosApiError && err.status === 409`: mostrar `err.detail` (receta pendiente, reserva vencida, techo guest activo por IP) con CTA contextual (ej. enlace a `/receta` o `/carrito`) — nunca culpar a la tarjeta.
    - Mantener **intactos** `MSG_INSUFFICIENT` y `MSG_OTHER` para rechazos de Stripe (`result?.error`, `estadoPago.estado === 'rechazado'`, errores `5xx` / red).
- **Impacto en API / Tests:**
  - Backend: **cero cambios** (el backend ya emite `429` y `409` con `detail` en español).
  - Tests: `frontend/tests/Checkout.test.tsx:180-235` permanece 100% en verde; agregar test de `POST /api/v1/checkout → 429` verificando que se muestra el mensaje de rate limit y **no** `MSG_OTHER`, y un test de `409` (receta / límite guest).

---

#### 5) `HU-08` — Endpoint de motorizados, `GET /api/v1/zonas` y usuario responsable en historial (Fase 3)
- **Estado actual verificado:**
  1. **Dropdown de motorizados en `/backoffice/despacho`:**
     - `frontend/src/pages/BackofficeDespacho.tsx:145-155` renderiza `<input id="motorizado" type="number" />`.
     - En backend (`backend/src/modules/despacho/router.py:1-123`) **no existe aún** el endpoint de listado de motorizados.
     - **Hallazgo clave de modelo de datos:** `Usuario` (`backend/src/modules/auth/models.py:15-28`) solo tiene columnas `(id, email, password_hash, rol, estado, creado_en)` — **NO tiene campo `nombre`**.
     - **Hallazgo clave de tests:** `frontend/tests/BackofficeDespacho.test.tsx:65,133-135,217-219` **ya mockea exactamente `GET /api/v1/despacho/motorizados`** con forma `[{ id: 7, email: 'motorizado@ejemplo.com', rol: 'motorizado' }]` y opera `fireEvent.change(document.querySelector('#motorizado'), { target: { value: '7' } })`!
     - **Contrato API mínimo propuesto (sin migración DB, LPDP-compliant `ADR-0015`):**
       - `GET /api/v1/despacho/motorizados`
       - **RBAC:** `require_admin` (o `require_admin_o_supervisor` si Hallazgo #1 aprueba Opción B).
       - **Query:** `SELECT id, email, rol FROM usuarios WHERE rol = 'motorizado' AND estado = 'activo' ORDER BY email ASC, id ASC`.
       - **Response `200 OK` (`list[MotorizadoItem]`):** `[{ "id": int, "email": str, "rol": "motorizado" }]` — **nunca exponer `password_hash`, `estado` de terceros ni usuarios de otros roles**.
       - **Frontend (`BackofficeDespacho.tsx`):** reemplazar `<input id="motorizado" type="number" />` por `<select id="motorizado">` con `<option value={m.id}>{m.email} (#{m.id})</option>` → mantiene 100% compatibilidad con `BackofficeDespacho.test.tsx:217-219`.
  2. **Dropdown de zonas en `/despacho`:**
     - `frontend/src/pages/Despacho.tsx:66-76` renderiza `<input id="zona" type="number" />`.
     - **Verificación backend:** `GET /api/v1/zonas` (`backend/src/modules/pagos/router.py:26-32`) usa `Depends(require_user_id)` (`backend/src/modules/pagos/auth.py:15-24`), que solo exige un JWT válido **sin restringir a `cliente`**. Por tanto, un `motorizado` **ya está autorizado hoy** para consumir `GET /api/v1/zonas` — **cero cambios de backend necesarios**.
     - **Verificación tests:** `frontend/tests/Despacho.test.tsx:153-155` **ya mockea `GET /api/v1/zonas`** devolviendo `[{ id: 1, nombre: 'Botica Centro', distrito: 'Centro' }]`!
     - **Frontend (`Despacho.tsx`):** reutilizar `getZonas()` de `services/pagos.ts` y reemplazar `<input id="zona" type="number" />` por `<select id="zona">` poblado con `{zona.nombre} - {zona.distrito}`, inicializando en `zonas[0]?.id ?? 1`.
  3. **Usuario responsable en historial de transiciones:**
     - `backend/src/modules/despacho/schemas.py:48-52`: `HistorialEstadoItem` devuelve `{ estado_anterior, estado_nuevo, usuario_id, timestamp }`.
     - `backend/src/modules/despacho/service.py:295-313`: consulta solo `PedidoEstadoHistorial` sin join a `Usuario`.
     - **Cambio aditivo backwards-compatible:** hacer `outerjoin(Usuario, PedidoEstadoHistorial.usuario_id == Usuario.id)` y añadir campos opcionales a `HistorialEstadoItem`:
       - `usuario_email: Optional[str] = None`
       - `usuario_rol: Optional[str] = None`
       (Mantiene `usuario_id` intacto; cero ruptura con clientes/tests existentes; cero migración Alembic; cuando `usuario_id` es `None` en creación automática por webhook, UI muestra `"Sistema"`.)
  4. **Inconsistencia RBAC adicional detectada en `/despacho`:**
     - `docs/ux/ARQUITECTURA-NAVEGACION.md:146` asigna `/despacho` a `[motorizado, admin]`, pero `backend/src/modules/despacho/router.py:68-109` aplica `require_motorizado` (`despacho/auth.py:53` = solo `"motorizado"`, **403 para `admin`**) a `/pedidos/pendientes`, `/pedidos/mios`, `/auto-asignar` y `PATCH /estado`.
     - **Decisión necesaria:** alinear `BackofficeLayout` ocultando `"Hoja de ruta"` para `admin` (si `/despacho` es exclusivo de `motorizado` en operación, consistente con `despacho/router.py:68-109`), o ampliar explícitamente esos endpoints a `admin` (si un admin necesita operar hoja de ruta; note que `mis_pedidos` y `avanzar_estado` filtran por `pedido.motorizado_id == actor_id`). **Recomendación ARCH:** mantener `/despacho` exclusivo de `motorizado` en el menú de `BackofficeLayout` (sin debilitar separación de funciones en backend).

---

### 2.2 Los 4 Hallazgos de Consistencia Negocio ↔ Backend (`INDICE-UX.md` §4)

| # | Hallazgo | Evidencia real en código y ADRs | Impacto técnico según opción | Postura / Recomendación ARCH |
|---|---|---|---|---|
| **1** | **Rol `supervisor` en Backoffice** | `reportes/auth.py:17` autoriza `{"admin", "supervisor"}`; `despacho/auth.py:52-54` solo `"admin"` y `"motorizado"`; `reclamos/auth.py:61,70` solo `"cliente"`, `"motorizado"`, `"admin"`; `inventario/auth.py:38` solo `"admin"`. Además `despacho/seed.py:47-61` solo siembra `admin` y `motorizado` (no `supervisor`). `SECURITY-REPORT.md:408-424` (`S-17`) señala que el claim `scopes` de `ADR-0004:21-22` hoy no se valida. | **Opción A (`supervisor` solo Reportes):** 0 cambios backend; `BackofficeLayout` solo le muestra `Reportes` y `/salud`; login lo redirige a `/backoffice/reportes`.<br>**Opción B (`supervisor` también en Despacho y Reclamos):** exige editar `despacho/auth.py:52,54` (`require_admin` → incluir `"supervisor"`), `reclamos/auth.py:61,70` y `reclamos/router.py:108`, más tests RBAC `403`/`200` en `backend/tests/` (manteniendo cobertura `>= 85%`, `AGENTS.md` §7) y confirmar si `supervisor` puede hacer inspección en campo o solo consulta/seguimiento de reclamos. | **Opción A** minimiza superficie de cambio RBAC. Si el PO aprueba **Opción B**, debe especificarse si en `reclamos` el `supervisor` tiene solo lectura/gestión (`require_consulta`) o también inspección física (`require_inspector`). En ambos casos, **no crear roles nuevos (`farmaceutico`, `operador_stock`)** en este ciclo y agendar `S-17` (scopes vs rol en `ADR-0004`) y `S-05` (revocación JWT) en el backlog de seguridad. |
| **2** | **Estado técnico `incidencia_stock` en Despacho** | Aprobado explícitamente en `adrs/0013-consistencia-pago.md:61-66` (C-02) y `TECH-DESIGN.md:74,115`. Implementado en `despacho/service.py:33,251-253` (bloqueado fuera de `TRANSICIONES`, responde `409` si se intenta avanzar) y expuesto en `BackofficeDespacho.tsx:12-18`. `BackofficeDespacho.test.tsx:198-205` solo selecciona `'Registrado'` en `#estado`. | **Opción A (pestaña/sección separada `"Excepciones técnicas"`):** `#estado` queda estrictamente con los 4 estados de `RF-07.3`; una segunda consulta `getPedidos({ estado: 'incidencia_stock' })` (con badge contador) muestra excepciones aparte sin romper `BackofficeDespacho.test.tsx` ni `ADR-0013`.<br>**Opción B (mantener 5ª opción rotulada):** cero consultas extra y mínimo cambio en `BackofficeDespacho.tsx`. | **Ambas son compatibles con `ADR-0013` y los tests.** ARCH recomienda **Opción A** por claridad arquitectónica (separa el ciclo de vida logístico de 4 estados de la excepción técnica de contingencia de stock sin ocultar pedidos ya cobrados) — o **Opción B** si el PO prioriza mínimo delta. **Bloqueo descartado:** Opción C (ocultarlo por completo) violaría `ADR-0013` al dejar pedidos cobrados sin visibilidad operativa. |
| **3** | **Feature flag `VITE_ENABLE_RECLAMOS` (`HU-09`)** | `PRIORIZACION-HUs.md` §5 marca `HU-09` como *Won't have (este release)*, pero las rutas ya están montadas en `frontend/src/App.tsx:52,54-55` y `<InspeccionCampo />` en `frontend/src/pages/Despacho.tsx:165`. Existen `frontend/tests/Reclamos.test.tsx` y `Despacho.test.tsx`. | **Opción A (`VITE_ENABLE_RECLAMOS=false` por defecto):** en Vite (`import.meta.env.VITE_ENABLE_RECLAMOS === 'true'`), oculta entradas de navegación en `StorefrontLayout`, `BackofficeLayout` y `<InspeccionCampo />` en `/despacho`. **Advertencia técnica crítica:** un feature flag `VITE_*` **solo es de interfaz** (se compila en el bundle cliente); **NO bloquea** `/api/v1/reclamos` en el backend ni impide llamadas directas por HTTP. Si se desea bloqueo real en producción, se requiere un flag espejo en backend (ej. `ENABLE_RECLAMOS=false` devolviendo `404`/`503`) o aceptar que los endpoints permanecen activos pero protegidos por RBAC.<br>**Impacto en tests:** `Reclamos.test.tsx` monta los componentes directamente, por lo que seguirá verde; si `/despacho` condiciona `<InspeccionCampo />` al flag, verificar que `Despacho.test.tsx` no falle (revisado `Despacho.test.tsx:1-264`: no interactúa con `InspeccionCampo`). | **Opción A** si el PO confirma *Won't have*: definir helper central `isReclamosEnabled()` y decidir en el gate si además se agrega flag espejo `ENABLE_RECLAMOS` en backend (`backend/src/config.py`) para cerrar la superficie HTTP + `S-14` (`uploads/reclamos`) hasta Fase 4. |
| **4** | **Anti-enumeración en `/registro` (`ADR-0017` vs `HU-01` CA-5)** | `adrs/0017-tokens-seguridad.md:61-67` (Aceptado) obliga a que `POST /api/v1/auth/registro` devuelva siempre `HTTP 200` con el mismo cuerpo y tiempo constante (`MIN_REGISTRO_SECONDS = 0.2`, `backend/src/modules/auth/service.py:39,75-106`). Auditado como fortaleza en `SECURITY-REPORT.md:43`. `frontend/src/pages/Registro.tsx:62,68-73` ya muestra el mensaje neutro + enlace a `/login`; `Registro.test.tsx:67-90` verifica `MSG_REGISTRO`. | **Opción A (mantener `ADR-0017` + texto de ayuda neutro permanente en UI con enlaces a `/login` y `/recuperar`):** 0 cambios en backend, preserva protección LPDP (impide enumerar pacientes de una botica), 100% compatible con `Registro.test.tsx` y `ADR-0017`.<br>**Opción B (`HTTP 409` explícito por correo duplicado):** **CONTRADICE `ADR-0017`**, introduce vulnerabilidad de enumeración de usuarios en plataforma de salud (LPDP `ADR-0015`) y rompe `backend/tests/` de HU-01. | **BLOQUEO ARQUITECTÓNICO contra Opción B** (`PLAYBOOK-ARCH.md` §Principio 4 y §Coordinación 2). ARCH recomienda firmemente **Opción A**. Solo si el humano decide reabrir y enmendar formalmente `ADR-0017` asumiendo el riesgo LPDP podría ejecutarse Opción B. |

---

## 3. Verificación de Impacto en CSP, Bundle/Rendimiento (`RNF-01`) y Despliegue Windows / IIS 10

### 3.1 Impacto en la CSP de `backend/web.config:43`

Directiva vigente verificada en `backend/web.config:43` (y `adrs/0019-seguridad-perimetral-iis.md:62`):
```text
default-src 'self';
script-src 'self' https://js.stripe.com;
frame-src 'self' https://js.stripe.com https://hooks.stripe.com;
connect-src 'self' https://api.stripe.com;
img-src 'self' data: https:;
style-src 'self' 'unsafe-inline'
```

| Recurso introducido por el rediseño UX | Directiva CSP que aplica | Estado actual | Acción / salvaguarda técnica |
|---|---|---|---|
| **CSS Modules + `tokens.css` (build Vite)** | `style-src 'self'` | ✅ Compatible | Servido desde `/assets/*.css` en el mismo origen. |
| **Estilos inline de `@tanstack/react-virtual` (`transform`, `height`) y Stripe Elements** | `style-src 'self' 'unsafe-inline'` | ✅ Compatible | Mantener `'unsafe-inline'` solo en `style-src` (nunca en `script-src`). |
| **`lucide-react` / SVGs inline y gráficos HU-11** | DOM SVG React (`default-src 'self'`) | ✅ Compatible | Cero recursos externos, cero `eval` ni scripts inline. |
| **Fuentes self-hosted `.woff2` (`Inter`, `JetBrains Mono`)** | `font-src` → hereda `default-src 'self'` | ✅ Compatible | **Prohibido Google Fonts CDN** (sería bloqueado por CSP y viola `AGENTS.md` §8). Opcionalmente declarar `font-src 'self'` explícito por claridad. |
| **Placeholder de imagen sin foto (`Catalogo.tsx:119`, `Carrito.tsx:48`)** | `img-src 'self' data: https:` | ⚠️ **Riesgo LAN** | Hoy usa `https://placehold.co` (falla en LAN aislada sin salida a internet). Reemplazar por SVG local importado o `data:image/svg+xml`. |
| **Previsualización local de archivos en `HU-06` (receta) y `HU-09` (evidencias)** | `img-src 'self' data: https:` | 🔴 **CONFLICTO si usa `blob:`** | **`blob:` NO está autorizado en `backend/web.config:43`**. Si se usa `URL.createObjectURL(file)`, la CSP bloqueará el preview en IIS. **Solución sin relajar CSP:** leer imágenes con `FileReader.readAsDataURL()` (produce `data:`, ya autorizado) y para PDF mostrar icono + nombre/tamaño en vez de `<iframe>`/`blob:`. *(Alternativa: agregar `blob:` a `img-src` actualizando `ADR-0019` y `web.config`.)* |
| **Previsualización en vivo de `imagen_url` en `ProductoForm` (`HU-10`)** | `img-src 'self' data: https:` | ✅ Compatible con restricción | Solo funcionarán URLs relativas (`'self'`), `data:` o `https:` (bloqueará `http://` inseguro, comportamiento deseable). Usar `referrerPolicy="no-referrer"` en el `<img>` de preview para evitar fuga de URLs internas del Backoffice. |

### 3.2 Impacto en Bundle y Rendimiento (`RNF-01: <= 2.5s` bajo 250 usuarios concurrentes)

- **Estimación de presupuesto con las opciones recomendadas en `ADR-0021`:**
  - Dependencias actuales (`react`, `react-dom`, `react-router-dom`, `@tanstack/react-query`, `@tanstack/react-virtual`, `zustand`): base existente (`NO VERIFICADO` peso exacto de `dist/` porque no se ejecutó build en esta revisión documental).
  - Delta neto recomendado:
    - CSS Modules + `tokens.css`: **+0 KB JS runtime**, ~`6–12 KB` gzip CSS total (minificado por Vite).
    - `lucide-react` (20–25 íconos tree-shaken): **+3–6 KB** gzip JS.
    - Gráficos `HU-11` en SVG/CSS puro: **+0 KB** dependencias.
    - Fuentes self-hosted (`@fontsource-variable/inter` latin + `@fontsource/jetbrains-mono` latin 500/600): ~`55–80 KB` `.woff2` estáticos descargados en paralelo con `font-display: swap` y cacheados `immutable` (0 ms de bloqueo de renderizado inicial; 0 KB en visitas subsecuentes).
    - **Contraste con alternativas descartadas:** añadir `recharts` sumaría ~`130–180 KB` gzip de JS parseado/ejecutado por el navegador solo para una pantalla de Backoffice.
- **Optimización recomendada para Fase 0 (`App.tsx`):**
  - Aplicar **`React.lazy` + `<Suspense>`** para separar el chunk de **Backoffice** (`/backoffice/*`, `/despacho`, `/salud`) del chunk de **Storefront** (`/`, `/catalogo`, `/carrito`, `/checkout`). Así los 250 clientes concurrentes de tienda **nunca descargan** el código de Despacho, Inventario, Reclamos Backoffice ni Reportes, protegiendo directamente `RNF-01`. *(Verificar que los tests en `frontend/tests/` importan cada página directamente, no `App.tsx`, por lo que `React.lazy` en `App.tsx` no introduce latencia ni flakes en Vitest.)*

### 3.3 Impacto en Despliegue Windows 11 Pro / IIS 10 (y Hallazgos Pre-Despliegue)

1. **Artefacto faltante para servir el Frontend SPA en IIS 10 (`NO VERIFICADO` en servidor real):**
   - Actualmente el repositorio solo tiene `backend/web.config:1-47` (proxy `HttpPlatformHandler` hacia Uvicorn para el backend), pero **no existe `frontend/web.config`** (o configuración equivalente de sitio estático IIS en `infra/`).
   - Al desplegar el build de Vite (`frontend/dist/`) en IIS 10 con los 2 App Shells y las 22 rutas de `BrowserRouter` (`frontend/src/App.tsx:38-66`), se requerirá en IIS:
     - **Regla URL Rewrite SPA fallback:** redirigir rutas no-archivo que no empiecen por `/api/` hacia `/index.html` (de lo contrario recargar `/catalogo`, `/activar?token=...` o `/backoffice/despacho` devolverá `404` en IIS).
     - **MIME type explícito `.woff2`:** `<remove fileExtension=".woff2" /><mimeMap fileExtension=".woff2" mimeType="font/woff2" />` para garantizar compatibilidad de fuentes self-hosted en cualquier versión/configuración de IIS 10.
     - **Cache headers en `/assets/*`:** `Cache-Control: public, max-age=31536000, immutable` para JS/CSS/WOFF2 con hash de Vite, y `no-cache` en `index.html`.
     - **Cabeceras de seguridad (`ADR-0019`):** garantizar que la respuesta de `index.html` y assets estáticos también emita la CSP y cabeceras de `backend/web.config:36-45` (y no solo las respuestas del backend FastAPI).
2. **Bloqueantes funcionales y de seguridad pre-despliegue detectados (complementando `SECURITY-REPORT.md`):**
   - **Verbo `PATCH` bloqueado en dos capas (extiende hallazgo `S-15`):**
     - `backend/web.config:25-31` solo autoriza `GET, POST, PUT, DELETE, OPTIONS` (falta `PATCH`).
     - **`backend/src/main.py:80`** (`CORSMiddleware`) **también omite `PATCH`** (`allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"]`)! Esto afecta 3 módulos activos: `PATCH /api/v1/carrito/items/{producto_id}` (`carrito/router.py:96`), `PATCH /api/v1/despacho/pedidos/{numero}/estado` (`despacho/router.py:99`) y `PATCH /api/v1/backoffice/productos/{id}/stock` (`inventario/router.py:70`). Debe corregirse antes de cualquier despliegue real en IIS.
   - **Pre-requisitos de seguridad de `SECURITY-REPORT.md` antes de producción:** los hallazgos `S-01` (JWT secret sin default), `S-02` (firma de cookie `guest_session_id` exigida por `ADR-0004:24-25`), `S-03`/`S-06` (`X-Forwarded-For` confiable + módulos IIS de `ADR-0019`), `S-04` (guard de secretos Stripe) y `S-10` (gate cobertura `>= 85%` en CI) no bloquean el rediseño UI en desarrollo, pero **sí son bloqueantes obligatorios antes de abrir el sistema a producción**.

---

## 4. Checklist Exacto de Decisiones Técnicas Abiertas para Aprobación Humana (Gate Humano)

De acuerdo con `PLAYBOOK-ARCH.md` §Principios 2 y 7, **ARCH no aprueba ninguna decisión solo**. Para ratificar [`adrs/0021-arquitectura-ui-design-system.md`](../../adrs/0021-arquitectura-ui-design-system.md) (pasarlo de `Propuesto` a `Aceptado`) y habilitar al **LEAD** a redactar el contrato de Fase 0, el humano debe confirmar estos **8 puntos concretos**:

- [ ] **`DT-01` — Sistema de estilos CSS (`ADR-0021`):** ¿Aprueba **Opción A: CSS Modules (`*.module.css`) + `tokens.css`** *(recomendada ARCH — 0 dependencias, 100% compatible Vite/Vitest/CSP)*, o prefiere **Opción B: Tailwind CSS v4**?
- [ ] **`DT-02` — Iconografía (`ADR-0021`):** ¿Aprueba **Opción A: `lucide-react`** con importación nominal tree-shakeable *(recomendada ARCH)*, o prefiere **Opción B: SVGs inline curados en `<Icon />`** (0 dependencias npm)?
- [ ] **`DT-03` — Gráficos en Reportería `HU-11` (`ADR-0021`):** ¿Confirma **Opción A: barras proporcionales en SVG/CSS puro** *(recomendada ARCH — 0 KB extra, alineado a `ADR-0020` y `RNF-01`)*, descartando `recharts` para este release?
- [ ] **`DT-04` — Tipografía self-hosted LAN/IIS (`ADR-0021`):** ¿Aprueba **Opción A: `@fontsource-variable/inter` + `@fontsource/jetbrains-mono` (subset `latin`, self-hosted en bundle IIS)** *(recomendada ARCH)*, **Opción B: `.woff2` manuales en `frontend/public/fonts/`**, u **Opción C: solo fuentes del sistema (`system-ui`)**? *(Google Fonts CDN queda descartado por CSP `backend/web.config:43` y `AGENTS.md` §8.)*
- [ ] **`DT-05` — Virtualización dinámica y placeholders locales (`ADR-0021`):** ¿Aprueba habilitar **`measureElement`** dinámico en `Catalogo.tsx`, reemplazar `https://placehold.co` por SVG/data-URI local y aplicar **code-splitting `React.lazy`** entre Storefront y Backoffice?
- [ ] **`DT-06` — Política CSP para previews de archivos (`HU-06` / `HU-09`):** ¿Confirma usar **`FileReader.readAsDataURL()` (`data:`)** para vistas previas de imágenes sin relajar la CSP actual (`backend/web.config:43`) *(recomendada ARCH)*, o autoriza añadir `blob:` a `img-src` (actualizando `ADR-0019` y `web.config`)?
- [ ] **`DT-07` — Contratos técnicos de §3.2 (`HU-05` y `HU-08`):**
  1. En `HU-05`, ¿confirma que el CTA unificado de `/carrito` solo invoque `POST /api/v1/checkout` para `guest` (preservando `PA-06` y enviando a `/login?next=/checkout`) y navegue directo a `/checkout` para usuarios autenticados (sin crear `PaymentIntent` prematuro), dejando un eventual *cart merge* guest→cliente como ítem separado si el PO lo requiere?
  2. En `HU-08`, ¿confirma usar **`email`** (sin migración de columna `nombre` en `usuarios`, LPDP `ADR-0015`) tanto en `GET /api/v1/despacho/motorizados` como en `usuario_email`/`usuario_rol` del historial, y mantener `/despacho` exclusivo de `motorizado` en el menú de `BackofficeLayout` (coherente con `despacho/router.py:68-109`)?
- [ ] **`DT-08` — Alineación con los 4 Hallazgos de negocio (`EVALUACION-UX-ALCANCE.md` §3) y despliegue IIS:**
  1. Confirmar respuesta PO a los 4 hallazgos (`supervisor` A vs B; `incidencia_stock` A vs B; `VITE_ENABLE_RECLAMOS` A vs B y si requiere flag espejo en backend; y confirmar **Opción A anti-enumeración** respetando `ADR-0017` — bloqueo ARCH ante Opción B).
  2. ¿Autoriza incluir en el backlog técnico de despliegue (ticket aparte o pre-go-live) la creación de `frontend/web.config` (SPA fallback + MIME `.woff2` + cache headers) y el fix del verbo `PATCH` en `backend/web.config:25-31` y `backend/src/main.py:80` (`S-15`)?

---

## 5. Checklist de Calidad (`PLAYBOOK-ARCH.md`)

- [x] Cada afirmación sobre el sistema existente está respaldada con evidencia verificable (`archivo:línea`) o marcada `NO VERIFICADO`.
- [x] Ninguna decisión de arquitectura fue tomada en silencio por el agente: se presentan alternativas reales con trade-offs y preguntas exactas para aprobación humana.
- [x] Ningún ADR heredado (`0001`–`0020`) fue modificado ni contradicho en silencio; el conflicto potencial con `ADR-0017` (Hallazgo #4 Opción B) quedó señalado explícitamente como bloqueo arquitectónico.
- [x] El borrador `adrs/0021-arquitectura-ui-design-system.md` se redacta en formato MADR con estado `Propuesto` (pendiente de ratificación en gate humano), consistente con esta evaluación.
- [x] No se modificó código en `frontend/` ni `backend/`.
