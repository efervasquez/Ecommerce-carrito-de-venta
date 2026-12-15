# ADR 0021: Arquitectura UI, Design System y Assets Self-Hosted (Frontend React/Vite en IIS/LAN)

## Estado

**Aceptado** *(ratificado en Gate Humano el 13/12/2026 junto con `DT-01`–`DT-08` y `docs/pm/EVALUACION-UX-ALCANCE.md`; ver [`docs/aq/EVALUACION-ARCH-REDISENO-UX.md`](../docs/aq/EVALUACION-ARCH-REDISENO-UX.md) §4).*

## Ámbito

Transversal — arquitectura de interfaz de usuario, estilos, iconografía, tipografía, virtualización y empaquetado del frontend (`frontend/`) para las 22 rutas base + **4 rutas nuevas de `HU-12`** (**26 rutas totales** en `frontend/src/App.tsx`: `/backoffice/usuarios`, `/backoffice/usuarios/nuevo`, `/backoffice/usuarios/:id/editar` y `/cambiar-contrasena`, enmendado en Gate Humano 14/12/2026). Complementa [ADR-0002](0002-stack-base.md), [ADR-0010](0010-estado-frontend.md), [ADR-0019](0019-seguridad-perimetral-iis.md) y [ADR-0020](0020-reporteria-backoffice.md).

## Contexto

Hasta hoy el frontend (`frontend/package.json:1-32`: React `18.3.1`, Vite `7.3.1`, TypeScript `5.9.3`, `@tanstack/react-query ^5.108.7`, `@tanstack/react-virtual ^3.14.34`, `zustand ^4.5.7`, `vitest ^5.1.2`) no cuenta con una hoja de estilos ni un sistema de componentes compartidos: cada página define objetos inline `const styles: Record<string, React.CSSProperties>` (p. ej. `frontend/src/pages/Login.tsx:86-152`, `Catalogo.tsx:161-186`, `Carrito.tsx:121-142`, `BackofficeReportes.tsx:302-361`) y `Catalogo.tsx:39-45,114` usa una altura virtual fija de `330px` (`estimateSize: () => 330` + `height: virtualItem.size`), además de placeholders externos a `https://placehold.co` (`Catalogo.tsx:119`, `Carrito.tsx:48`).

El equipo UX entregó el Design System WCAG 2.1 AA ([`docs/ux/DESIGN-SYSTEM.md`](../docs/ux/DESIGN-SYSTEM.md)), la arquitectura de 2 App Shells persistentes ([`docs/ux/ARQUITECTURA-NAVEGACION.md`](../docs/ux/ARQUITECTURA-NAVEGACION.md)) y los wireframes de `HU-01` a `HU-11`, planteando 5 decisiones técnicas en `docs/ux/INDICE-UX.md:93-103`. Dichas decisiones deben respetar restricciones estrictas ya heredadas del proyecto:

1. **Entorno on-premise IIS 10 en red LAN corporativa protegida (`AGENTS.md` §3 y §8, `ADR-0002`):** prohibidas dependencias de CDNs externos para fuentes, íconos o placeholders.
2. **CSP estricta en `backend/web.config:43` (`ADR-0019:62`):** `default-src 'self'; script-src 'self' https://js.stripe.com; frame-src 'self' https://js.stripe.com https://hooks.stripe.com; connect-src 'self' https://api.stripe.com; img-src 'self' data: https:; style-src 'self' 'unsafe-inline'`. Notablemente, `font-src` hereda `default-src 'self'` y `blob:` no está permitido en `img-src`.
3. **Rendimiento `RNF-01` (`<= 2.5s` bajo 250 usuarios concurrentes) y recursos limitados (`AGENTS.md` §9, `ADR-0020`):** bundle liviano, cero BI pesado en `HU-11`, y compatibilidad completa con `vitest run` (`jsdom`, `frontend/tests/vitest.config.ts:1-10`).
4. **Continuidad de rutas, landmarks ARIA y suite de pruebas existente (`frontend/tests/`):** preservar las 22 rutas de `frontend/src/App.tsx` y la compatibilidad cuando los tests montan páginas individuales sin el App Shell padre.

## Decisión *(Ratificada en Gate Humano — 13/12/2026)*

Se propone adoptar las siguientes 6 reglas de arquitectura UI para el rediseño por fases (Fase 0 → Fase 4):

### 1. Sistema de estilos: CSS Modules (`*.module.css`) + hoja global de tokens (`tokens.css`)
- Definir los tokens semánticos WCAG 2.1 AA de `docs/ux/DESIGN-SYSTEM.md` §2–§4 en `frontend/src/styles/tokens.css` (CSS Custom Properties bajo `:root`) y estilos base/accesibilidad (`:focus-visible`, `.sr-only`, `prefers-reduced-motion: reduce`, `tabular-nums`) en `frontend/src/styles/global.css`, importados una única vez desde `frontend/src/main.tsx`.
- Estilizar primitivas (`Button`, `Badge`, `AlertBanner`, `Input`, `Card`, `ModalDialog`, `DataTable`, `MetricCard`), App Shells y páginas mediante **CSS Modules (`*.module.css`)** nativos de Vite/Vitest (cero dependencias de runtime, cero CSS-in-JS).

### 2. Iconografía: `lucide-react` con importación nominal (tree-shaking obligatorio)
- Incorporar `lucide-react` para el catálogo de íconos clínicos y operativos (`strokeWidth={1.75}`), importando **únicamente** íconos nominales (`import { ShoppingCart, AlertTriangle } from 'lucide-react'`; prohibido `import *`).
- Todo ícono decorativo llevará `aria-hidden="true"`; el indicador de receta médica (`Rx`) se renderizará como badge textual semántico o SVG local mínimo. Prohibidas icon fonts vía CDN.

### 3. Visualización de datos en Reportería (`HU-11`): SVG / CSS puro
- Las barras proporcionales del Balance de pedidos (4 estados) y del Ranking de mayor rotación en `BackofficeReportes.tsx` se implementarán en **SVG/CSS puro** consumiendo los tokens de `DESIGN-SYSTEM.md` §2.4, siempre acompañadas por las cifras y tablas semánticas existentes (`ReportesBackoffice.test.tsx`).
- No se incorpora ninguna librería de charting/BI (`recharts`, `chart.js`, etc.) en este release (`ADR-0020`, `RNF-01`).

### 4. Tipografía self-hosted sin CDN compatible con CSP `default-src 'self'`
- Empaquetar `Inter` y `JetBrains Mono` de forma **100% self-hosted** en el build de Vite mediante `@fontsource-variable/inter` (subset `latin`) y `@fontsource/jetbrains-mono` (subset `latin`, pesos `500`/`600`), con `font-display: swap` y fallback a la pila del sistema (`system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif` y `ui-monospace, SFMono-Regular, Menlo, monospace`).
- **Prohibido** enlazar Google Fonts u otros CDNs externos en `frontend/index.html` o en hojas CSS.

### 5. Virtualización dinámica en `Catalogo.tsx`, placeholders locales y code-splitting de Shells
- Habilitar **`measureElement`** dinámico en `@tanstack/react-virtual` (`Catalogo.tsx:39-45`), aplicando `ref={virtualizer.measureElement}` y `data-index={virtualItem.index}` al contenedor de cada tarjeta y retirando el `height: virtualItem.size` fijo (`Catalogo.tsx:114`), manteniendo el scroll infinito continuo (`ADR-0010`) y compatibilidad con `Catalogo.test.tsx:135-169`.
- Reemplazar las URLs externas `https://placehold.co/...` (`Catalogo.tsx:119`, `Carrito.tsx:48`) por un placeholder SVG local/data-URI sin tráfico externo.
- Separar los 2 App Shells (`StorefrontLayout` y `BackofficeLayout` + `/restablecer` y `/cambiar-contrasena` en modo `AuthIsolatedLayout`) cubriendo las **26 rutas** de `App.tsx`, evitando `<main>` anidados y aplicando **`React.lazy` + `<Suspense>`** en `App.tsx` para todas las vistas de Backoffice (incluidas las 3 de `/backoffice/usuarios*`) para no engrosar el bundle inicial del Storefront (`RNF-01`).
- Hidratar el estado de sesión en `useAuthStore` vía `GET /api/v1/auth/me` (incluyendo `debe_cambiar_password`, redirigiendo obligatoriamente a `/cambiar-contrasena` cuando sea `true` y limpiando sesión automáticamente ante `401` por revocación `S-05`), filtrando el menú de `BackofficeLayout` estrictamente según los 6 roles oficiales (`PA-10`). **Enmienda `DA-01 B` (14/12/2026):** se retira la excepción standalone `DP-4a` de `/salud` en `BackofficeLayout.tsx`, restringiendo `/salud` exclusivamente a `admin` y `supervisor` (`403` para el resto de roles).
- **Validación de formularios (`DA-06 A`, 14/12/2026):** incorporar `zod` en `frontend/package.json` para validar los formularios de `HU-12` y el delta LPDP de `/registro` en cumplimiento de `AGENTS.md §5` y `ADR-0004`.

### 6. Previews locales compatibles con la CSP vigente (`backend/web.config:43`)
- Toda previsualización local de imágenes subidas por el usuario (`HU-06` receta, `HU-09` evidencias) usará `FileReader.readAsDataURL()` (`data:`, autorizado en `img-src 'self' data: https:`) en lugar de `URL.createObjectURL()` (`blob:`, bloqueado por la CSP actual), evitando relajar `ADR-0019`. Para archivos PDF se mostrará metadato (icono + nombre + tamaño) sin `<iframe>`/`blob:`.

## Alternativas consideradas

1. **Estilos — Tailwind CSS v4 (`@tailwindcss/vite`) mapeado a tokens `@theme`:**
   - *Pros:* alta velocidad de maquetado responsive (`375px` / `1440px`) y menor número de archivos CSS.
   - *Contras:* añade dependencias y binarios nativos Oxide por plataforma (Windows/Linux CI), requiere alinear `frontend/tests/vitest.config.ts` con plugins Vite, aumenta verbosidad en JSX y facilita escapes de colores fuera de la paleta WCAG AA sin linter adicional. Descartada como recomendación principal frente a CSS Modules (0 dependencias), pero **disponible como Opción B en el gate humano** (`DT-01`).
2. **Estilos — CSS-in-JS en runtime (`styled-components` / `Emotion`):**
   - *Pros:* tipado dinámico de props en estilos.
   - *Contras:* sobrecarga de runtime en cada render (penaliza scroll virtualizado y `RNF-01`), añade peso al bundle y complica endurecimiento futuro de `style-src` en CSP. Descartada.
3. **Iconografía — Catálogo propio `<Icon />` con SVGs inline curados:**
   - *Pros:* 0 dependencias npm nuevas, peso mínimo absoluto (~`1.5–3 KB` gz).
   - *Contras:* exige curar y mantener manualmente ~20–25 SVGs con consistencia de `viewBox` y trazo. **Disponible como Opción B en el gate humano** (`DT-02`).
4. **Gráficos `HU-11` — `recharts`:**
   - *Pros:* listo para series temporales y gráficos interactivos avanzados.
   - *Contras:* ~`130–180 KB` gzip más decenas de subpaquetes `d3-*`, conflictos con `ResizeObserver` en `jsdom`/`Vitest`, y contradice la exclusión de BI avanzado en `HU-11` / `ADR-0020`. Descartada para MVP.
5. **Tipografía — Google Fonts CDN:**
   - *Contras:* **inviable** — bloqueado por `default-src 'self'` en `backend/web.config:43` y prohibido por aislamiento LAN corporativa (`AGENTS.md` §8). Descartada.
6. **Tipografía — `.woff2` manuales en `frontend/public/fonts/` u únicamente `system-ui`:**
   - *Pros:* 0 paquetes npm de fuentes (`system-ui` además = 0 KB de transferencia).
   - *Contras:* `.woff2` manuales requieren gestionar subsetting/licencias/hashes manualmente; `system-ui` sacrifica uniformidad clínica de `Inter` y `JetBrains Mono`. **Disponibles como Opciones B y C en el gate humano** (`DT-04`).
7. **Virtualización `Catalogo.tsx` — Mantener `estimateSize` fijo por breakpoint:**
   - *Contras:* no resuelve alturas variables por combinaciones de badges (`Oferta`, `Precios bajos`, `Requiere receta`, `stock < 6`) ni zoom `200%` (`WCAG 1.4.10`). Descartada.

## Consecuencias

- **Positivas:**
  - Cumplimiento estricto de `ADR-0019` (`backend/web.config:43`) y operación 100% autónoma en red LAN corporativa sin llamadas a CDNs externos (fuentes, íconos ni `placehold.co`).
  - Mínimo impacto en bundle y runtime JS (~`3–6 KB` gz JS en íconos + CSS estático + fuentes cacheadas `immutable` + separación Storefront/Backoffice por `React.lazy`), protegiendo `RNF-01` (`<= 2.5s` bajo 250 usuarios).
  - Compatibilidad directa con la suite actual de Vitest/RTL (`frontend/tests/`), sin introducir plugins de compilación complejos ni mocks de charting en `jsdom`.
  - Mapeo auditable 1:1 con los tokens WCAG 2.1 AA de `docs/ux/DESIGN-SYSTEM.md`.
- **Trade-offs reales:**
  - CSS Modules requiere mantener archivos `.module.css` co-ubicados junto a componentes y páginas (más archivos en `frontend/src/` que con Tailwind utilitario).
  - Las fuentes self-hosted (`Inter` + `JetBrains Mono`) añaden ~`55–80 KB` estáticos en la primera visita del navegador (mitigado con subset `latin`, `font-display: swap` y caché `immutable` en IIS).
  - `style-src` en `backend/web.config:43` conserva `'unsafe-inline'` por requisitos de Stripe Elements y estilos posicionales de `@tanstack/react-virtual` (mientras `script-src` permanece estricto sin `'unsafe-inline'`).
  - Requiere añadir artefacto de despliegue `frontend/web.config` (SPA fallback para las 22 rutas, MIME `font/woff2` explícito y cabeceras de caché/seguridad en IIS 10) antes del pase a producción.
- **Estado de activación:** **Aceptado** el 13/12/2026 en Gate Humano (`DT-01`–`DT-08` aprobados con todas las recomendaciones por defecto) y enmendado el **14/12/2026** en Gate Humano de `CC-01 v1.2` / `HU-12` (`DA-01 B`, `DA-02 A`, `DA-06 A`, 26 rutas).
