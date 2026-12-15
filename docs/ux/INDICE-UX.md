# Índice Maestro UX — Botica la Luz

**Versión:** 1.1  
**Fecha:** 14/12/2026  
**Rol autor:** Diseñador/UX  
**Alcance:** Desglose completo de diseño profesional Web App Responsive (`375px` móvil / `1440px` desktop) para las 12 Historias de Usuario (`HU-01` a `HU-12`, incorporando `CC-01 v1.1`), preservando continuidad funcional, rutas en `frontend/src/App.tsx` y contratos ARIA/tests en `frontend/tests/`.

---

## 1. Índice Maestro de Entregables (`docs/ux/`)

### Documentos transversales
| Documento | Propósito | Archivo |
|---|---|---|
| **Design System** | Identidad clínica moderna, paleta y tokens WCAG AA (ofertas, precios bajos, stock bajo `< 6`, receta, 4 estados de pedido), tipografía, espaciado, componentes reutilizables, estados y reglas responsive | [`docs/ux/DESIGN-SYSTEM.md`](DESIGN-SYSTEM.md) |
| **Arquitectura y Navegación** | Arquitectura de información, App Shells (`StorefrontLayout`, `BackofficeLayout` con matriz RBAC de 6 roles `CC-01 v1.1` y `AuthIsolatedLayout`) y mapa de 26 rutas (22 existentes + 4 de `HU-12`) | [`docs/ux/ARQUITECTURA-NAVEGACION.md`](ARQUITECTURA-NAVEGACION.md) |

### Wireframes por Historia de Usuario (Plantilla `PLAYBOOK-UX.md`)
| HU | Título | Prioridad (`PRIORIZACION-HUs.md`) | MoSCoW | Pantallas / Estados | Archivo |
|---|---|---|---|---|---|
| **HU-01** | Autoregistro rápido con consentimiento LPDP (`CC-01`) y autenticación por enlace seguro | P0 | Must | 4 (`HU-01-S1`..`S4`, incluye delta LPDP) | [`docs/ux/wireframes/HU-01.md`](wireframes/HU-01.md) |
| **HU-02** | Recuperación de contraseña con formulario obligatorio | P1 | Should | 3 (`HU-02-S1`..`S3`) | [`docs/ux/wireframes/HU-02.md`](wireframes/HU-02.md) |
| **HU-03** | Catálogo scroll infinito y buscador difuso (Fuzzy Search) | P0 | Must | 3 (`HU-03-S1`..`S3`) | [`docs/ux/wireframes/HU-03.md`](wireframes/HU-03.md) |
| **HU-04** | Vista de detalle extendida del producto (clínica y comercial) | P1 | Must | 3 (`HU-04-S1`..`S3`) | [`docs/ux/wireframes/HU-04.md`](wireframes/HU-04.md) |
| **HU-05** | Carrito persistente, reserva 24h y ofertas prioritarias | P0 | Must | 4 (`HU-05-S1`..`S4`) | [`docs/ux/wireframes/HU-05.md`](wireframes/HU-05.md) |
| **HU-06** | Automatización OCR de recetas médicas | P1 | Should | 3 (`HU-06-S1`..`S3`) | [`docs/ux/wireframes/HU-06.md`](wireframes/HU-06.md) |
| **HU-07** | Pasarela de pagos Stripe en Modo Test (Sandbox) | P0 | Must | 3 (`HU-07-S1`..`S3`) | [`docs/ux/wireframes/HU-07.md`](wireframes/HU-07.md) |
| **HU-08** | Buzón de despacho logístico y ciclo de vida (4 estados) | P2 | Must | 3 (`HU-08-S1`..`S3`) | [`docs/ux/wireframes/HU-08.md`](wireframes/HU-08.md) |
| **HU-09** | Reclamos por mal estado, logística inversa y cero reembolsos | P3 | Won't *(este release)* | 3 (`HU-09-S1`..`S3`) | [`docs/ux/wireframes/HU-09.md`](wireframes/HU-09.md) |
| **HU-10** | Contingencia de inventario y edición manual de productos | P2 | Could | 3 (`HU-10-S1`..`S3`) | [`docs/ux/wireframes/HU-10.md`](wireframes/HU-10.md) |
| **HU-11** | Reportería y métricas del Backoffice (CQRS solo lectura) | P3 | Could | 3 (`HU-11-S1`..`S3`) | [`docs/ux/wireframes/HU-11.md`](wireframes/HU-11.md) |
| **HU-12** | Gestión administrativa de usuarios y roles (RBAC), segregación de staff y remediación `S-05`/`S-08` (`CC-01 v1.1`) | P0 *(PA-09)* | Must | 5 (`HU-12-S1`..`S5` + delta `HU-01`) | [`docs/ux/wireframes/HU-12.md`](wireframes/HU-12.md) |

---

## 2. Fases Sugeridas de Rediseño (por Impacto y Riesgo)

Alineado a `docs/pm/PRIORIZACION-HUs.md` (camino crítico `HU-01 → HU-03 → HU-04 → HU-05 → HU-07 → HU-08`), minimizando regresiones en los tests actuales de Vitest/RTL:

| Fase | Alcance | Impacto | Riesgo técnico | Criterio de salida sugerido |
|---|---|---|---|---|
| **Fase 0 — Fundación visual y Shells** | Tokens CSS del Design System, primitivas UI (`Button`, `Badge`, `AlertBanner`, `Input`, `Card`, `ModalDialog`), `StorefrontLayout` y `BackofficeLayout` con filtrado RBAC | Muy alto (estandariza las 22 rutas) | Bajo (si se preservan landmarks y roles ARIA) | Suite completa de `frontend/tests/` en verde + contraste WCAG AA verificado |
| **Fase 1 — Camino crítico de venta (Storefront Must)** | `HU-01`, `HU-03`, `HU-04`, `HU-05`, `HU-07` (`Home`, `Registro`, `Activar`, `Login`, `Catalogo`, `DetalleProducto`, `Carrito`, `Checkout`, `Confirmacion`) | Crítico (conversión y KPI 25% facturación web) | Medio (virtualización en `Catalogo.tsx` y `CardElement` en `Checkout.tsx`) | Flujo E2E catálogo → carrito → checkout en `375px` y `1440px` sin solapamiento |
| **Fase 2 — Seguridad y diferenciador (Storefront Should)** | `HU-02` (`Recuperar`, `Restablecer` en shell aislado) y `HU-06` (`LeerReceta` en `/receta` y `/carrito`) | Alto (retención y reducción 30% WhatsApp/llamadas) | Medio (modal `Validación asistida` y subida móvil) | Aislamiento estricto en `/restablecer` + alerta PA-03 sin inserción parcial |
| **Fase 3 — Operación y Backoffice (Must + Could)** | `HU-08` (`/backoffice/despacho`, `/despacho` mobile-first motorizado), `HU-10` (`/backoffice/inventario`, `ProductoForm`) y `HU-11` (`/backoffice/reportes` + `/salud`) | Alto (eficiencia logística, contingencia ERP y decisiones de stock) | Bajo-Medio (tablas responsive y formulario de 15 campos) | Motorizado operando cómodo en `375px` + tablas legibles en `1440px` |
| **Fase 4 — Post-venta (Won't en release inicial)** | `HU-09` (`/reclamos`, `/reclamos/nuevo`, `InspeccionCampo`, `/backoffice/reclamos`) | Medio (calidad post-entrega) | Bajo | Cero menciones/botones de reembolso y resaltado de `escalado_supervision` |
| **Fase 5 — Gobernanza RBAC y Seguridad go-live (`P0 / Must`, `CC-01 v1.1`)** | `HU-12` (`/backoffice/usuarios`, `/backoffice/usuarios/nuevo`, `/backoffice/usuarios/:id/editar`, `/cambiar-contrasena` en `AuthIsolatedLayout`, actualización RBAC 6 roles en `BackofficeLayout` + delta LPDP `/registro` en `HU-01`) | Crítico (prerrequisito *go-live* `PA-09`, remedia `S-05` y `S-08`) | Medio (revalidación `S-05` y segregación 6 roles) | Acceso exclusivo `admin` (`403` resto), `cliente` inmutable (`PA-08`), anti-lockout, cambio obligatorio 1.er login y consentimiento LPDP en `/registro` |

---

## 3. Resumen Consolidado de Propuestas Adicionales (Pendientes de Aprobación Humana / PM)

Ninguno de los siguientes elementos fue pedido explícitamente en las HUs; se separan para decisión consciente del Product Owner y LEAD antes de implementarlos:

### 3.1 Mejoras de interfaz pura (bajo riesgo, no alteran contratos de backend)
| HU | Propuesta UX adicional | Beneficio |
|---|---|---|
| HU-01, HU-02 | Botón `"Mostrar / ocultar contraseña"` en `/login`, `/activar` y `/restablecer` | Reduce errores de digitación en móvil `375px` |
| HU-01 | Indicador visual en tiempo real de coincidencia de contraseñas en `/activar` | Feedback inmediato antes de enviar |
| HU-02 | Enlace `"Volver a iniciar sesión"` en `/recuperar` | Evita depender del botón Atrás del navegador |
| HU-03 | Botón `"Limpiar búsqueda"` (`X`), skeleton cards y mostrar precio con descuento calculado junto al regular tachado | Mejora escaneo de ofertas y percepción de velocidad |
| HU-04 | Breadcrumb visual (`Catálogo / Producto`), botones `-`/`+` junto al `spinbutton` y ayuda visual del límite 3 u./SKU | Mejora ergonomía táctil y anticipa bloqueo |
| HU-05 | Botones `-`/`+` junto al `spinbutton` (alineado al Escenario 2), unificación visual `S/` vs `PEN` | Coherencia visual de moneda y mejor UX táctil |
| HU-06 | Vista previa del archivo subido, tips breves de foto legible y botón `Cancelar` en el modal de validación | Menos errores de lectura OCR |
| HU-07 | Lista completa de ítems en resumen de `/checkout`, badge `"Modo Pruebas"` en sandbox y botón `"Copiar #pedido"` en `/pedidos/:numero` | Mayor confianza previa y posterior al pago |
| HU-08 | Stepper visual de 4 pasos en el historial del pedido | Comprensión inmediata del ciclo de vida |
| HU-09 | Previsualización de archivos adjuntos, visor lightbox de evidencias en Backoffice y barra visual `Intento X/3` | Auditoría y carga más claras |
| HU-10 | Previsualización en vivo de `imagen_url` en `ProductoForm` y filtro rápido `"Solo stock bajo (< 6)"` | Detección rápida de URLs rotas y quiebres |
| HU-11 | Atajos de fechas (`Hoy`, `Últimos 7 días`, `Mes actual`), barras visuales proporcionales en balance/rotación y acceso rápido a inventario para `admin` | Lectura ejecutiva inmediata |
| HU-12 | Botón `"Mostrar / ocultar contraseña"` y checklist DP-2 en vivo en alta y `/cambiar-contrasena`; diálogo de confirmación previo a suspender; etiqueta `"Sesión actual"` en el propio `admin`; acordeón colapsable de perfiles en móvil `375px` | Menos errores de tipeo, prevención de suspensiones accidentales y mejor legibilidad móvil |

### 3.2 Mejoras que requieren ajuste de contrato / backend / tests (decisión PM + ARCH)
| HU | Propuesta / Hallazgo | Qué requiere |
|---|---|---|
| HU-01 | Redirección post-login según rol (`admin`/`supervisor` → Backoffice, `motorizado` → `/despacho`, `cliente` → `/catalogo`) | Verificar impacto en `Login.test.tsx` |
| HU-02 | Pre-validación de token al abrir `/restablecer?token=...` (mostrar bloqueo antes de que el usuario escriba su clave) | Nuevo endpoint liviano `GET /auth/restablecer/validar` |
| HU-05 | Unificar el doble CTA (`Reservar y continuar` + `Continuar al pago`) en un solo flujo directo a `/checkout` | Ajuste de contrato y `Carrito.test.tsx` |
| HU-06 | Reemplazar input numérico `ID Producto` en modal `Validación asistida` por selector buscable por nombre de producto | Consumir búsqueda difusa + actualizar `Receta.test.tsx` |
| HU-07 | Diferenciar mensaje UI para error `429` (rate limit 3/min IP o techo 1 checkout guest activo) en `Checkout.tsx` | Propagar `detail` del API en vez de `MSG_OTHER` genérico |
| HU-08 | Dropdown de motorizados por nombre en `/backoffice/despacho` y dropdown de zonas en `/despacho`; mostrar usuario responsable en historial | Endpoint de listado de motorizados + campo responsable en historial |
| HU-09 | Mostrar nombre comercial del producto en lugar de `producto_id` numérico; lista seleccionable de reclamos en `InspeccionCampo` | Ampliar DTO de `ReclamoListado` |
| HU-10 | Permitir editar el motivo del ajuste manual de stock y ajustar stock dentro de `ProductoForm` en edición | Ajustar payload/UI en `BackofficeInventario.tsx` y `ProductoForm.tsx` |
| HU-11 | Mostrar contador de recurrencia de quiebres en la tabla `Quiebres de stock` (Escenario 2) | Ampliar DTO `ProductoStockCritico` |
| HU-12 | **RESUELTO (`DA-02 A`, `CONTRATO-HU-12.md` v1.0, `2026-12-14`):** `POST /api/v1/auth/cambiar-contrasena` retorna un nuevo JWT (`LoginResponse`) tras incrementar `token_version` y limpia `debe_cambiar_password`, redirigiendo directo al módulo del rol sin exigir nuevo login. | Implementado en `backend/src/modules/auth/router.py:89` y `backend/src/modules/auth/service.py:285-306` |

---

## 4. Hallazgos de Consistencia UX ↔ Negocio / Backend (A Confirmar por PM / ARCH)

1. **Roles RBAC del Backoffice — RESUELTO (`CC-01 v1.1` / `PA-10`, `2026-12-14`):** Catálogo cerrado en 6 perfiles predefinidos (`admin`, `supervisor`, `farmaceutico`, `operador`, `motorizado`, `cliente`). `farmaceutico` opera Despacho + Reclamos + Reportes (sin Inventario, Usuarios ni `/salud`); `operador` opera Inventario (incl. `PA-02`) + Reclamos + Reportes (sin Despacho, Usuarios ni `/salud`); `supervisor` opera Reportes + `/salud`; `admin` acceso total + exclusivo `/backoffice/usuarios`. *(Nota técnica para ARCH/LEAD: alinear `DP-4a` en `BackofficeLayout.tsx` para que `farmaceutico` y `operador` queden efectivamente sin acceso a `/salud`.)*
2. **Estado `'incidencia_stock'` en filtro de `BackofficeDespacho.tsx`:** El código actual incluye 5 opciones en el filtro de estados (`Registrado`, `Preparando producto`, `En camino`, `Entregado`, `incidencia_stock`), mientras PRD RF-07.3 y PA-04 estipulan estrictamente 4 estados. Confirmar si se mantiene oculto/técnico o se retira del selector.
3. **Visibilidad de `HU-09` (Reclamos) en menús principales:** `PRIORIZACION-HUs.md` marca `HU-09` como *Won't have (este release)*, pero las rutas ya están en `App.tsx`. Confirmar si `"Mis reclamos"` y `"Reclamos"` se exponen en la navegación o quedan detrás de un feature flag.
4. **Mensaje de correo duplicado en `/registro` — RESUELTO (`ADR-0017` / `CC-01` §2.5):** Se preserva la respuesta genérica HTTP `200` anti-enumeración con bloque neutro permanente (`Inicia sesión` y `Recuperar contraseña`), incorporando la casilla obligatoria sin pre-marcar de consentimiento LPDP (`DUDA-10`).
5. **Puntos Abiertos de `HU-12` — RESUELTOS (`CC-01 v1.2`, Gate Humano `2026-12-14`, `CONTRATO-HU-12.md` v1.0):**
   - **`PA-11` (`Opción A`):** `/restablecer` limpia `debe_cambiar_password = false` e incrementa `token_version += 1` (`backend/src/modules/auth/service.py:223-224`).
   - **`PA-12` (`Opción A`):** cooldown de 15 min y tope de 3 envíos/24 h con `429` en `reenviar-activacion` y `recuperar-contrasena` (`backend/src/modules/usuarios/service.py:437-438,501-502`).

---

## 5. Necesidades Técnicas Sugeridas para Evaluación de ARCH

A partir de `frontend/package.json` actual (React `18.3.1`, Vite `7.3.1`, TypeScript `5.9.3`, `@tanstack/react-query`, `@tanstack/react-virtual`, `zustand`, `vitest`) y las restricciones de `AGENTS.md` (entorno Windows 11 Pro / IIS 10 en red LAN corporativa protegida):

| Área | Necesidad UX | Opciones sugeridas para decisión de ARCH | Restricciones clave a evaluar |
|---|---|---|---|
| **1. Sistema de estilos CSS** | Reemplazar objetos `styles` inline por tokens CSS del Design System con soporte responsive (`375px`/`1440px`), `:focus-visible`, hover y `prefers-reduced-motion` | **Opción A (Recomendada por simplicidad):** CSS Modules (`*.module.css`) + hoja global de Custom Properties (`tokens.css`) — cero dependencias de runtime, build mínimo en Vite, 100% compatible con Vitest/jsdom.<br>**Opción B:** Tailwind CSS v4 mapeado a los tokens de `DESIGN-SYSTEM.md` — alta velocidad de iteración para `StorefrontLayout` y `BackofficeLayout`. | Sin CSS-in-JS pesado en runtime; compatibilidad total con `vitest run` y build estático servido por IIS 10. |
| **2. Librería de iconografía** | Íconos clínicos y operativos consistentes (`Rx`, alerta stock, carrito, menú drawer, candado Stripe, cámara/PDF, estados logísticos, cerrar sesión) | **`lucide-react`** (tree-shakeable, trazos uniformes `1.75px`, accesibilidad fácil con `aria-hidden="true"`, peso mínimo) o SVG inline curados en un componente `<Icon />`. | Evitar icon fonts externas (CDN) por operación en red LAN corporativa protegida. |
| **3. Gráficos en Reportería (HU-11)** | Si PM aprueba la propuesta de visualización gráfica para Balance de pedidos (4 estados) y Ranking de rotación | **Opción A (Preferida para MVP):** Barras proporcionales en SVG puro / CSS con tokens del Design System (0 KB extra, 100% accesible con tabla semántica paralela).<br>**Opción B:** `recharts` solo si se proyecta ampliar reportería en futuras versiones. | Respetar exclusión de BI avanzado (HU-11) y mantener bundle liviano para RNF-01 (`<= 2.5s` bajo 250 usuarios). |
| **4. Tipografía en red LAN protegida** | Fuente `Inter` + `JetBrains Mono` con `tabular-nums` | Alojar archivos `.woff2` localmente en `frontend/public/fonts/` o vía `@fontsource/inter` (self-hosted), con fallback a `system-ui` — **NO depender de CDN externo de Google Fonts** por aislamiento perimetral (AGENTS.md §8). | Cero peticiones salientes no autorizadas desde el cliente web en IIS. |
| **5. Virtualización dinámica (`Catalogo.tsx`)** | Las tarjetas de catálogo varían de altura según combinación de badges (`Oferta`, `Precios bajos`, `Requiere receta`, alerta `stock < 6`) y ancho móvil `375px` | Habilitar `measureElement` de `@tanstack/react-virtual` (ya instalado) en lugar de `estimateSize: () => 330` fijo, evitando solapamiento o espacios vacíos en móvil. | Preservar scroll infinito continuo sin paginación y `Catalogo.test.tsx`. |

---

## 6. Checklist de Calidad (`PLAYBOOK-UX.md`)

- [x] Se leyeron `PRD.md` (v1.9), `ControlCambios/Cambio-01_Gestión_de Usuarios_y_Roles_RBAC.md` (v1.1), `docs/ba/VALIDACION-CC-01-HU-12.md`, `docs/pm/PRIORIZACION-HUs.md`, las 12 HUs (`HU-01` a `HU-12`), `AGENTS.md`, `frontend/src/App.tsx`, los layouts y pantallas relevantes y los contratos ARIA/tests en `frontend/tests/`.
- [x] Cada escenario Gherkin (camino feliz + todos los casos borde de las 12 HUs) tiene una pantalla o estado visual asociado.
- [x] No se inventaron reglas de negocio ni se contradijo ninguna regla escrita en `PRD.md` o las HUs.
- [x] Todo elemento visual o mejora adicional no solicitada quedó explícitamente separado en *"Elementos no solicitados por la HU (pendientes de aprobación)"*.
- [x] Se documentaron las decisiones de interfaz y los hallazgos/puntos abiertos que requieren confirmación de PM/ARCH.
- [x] Se respetaron estrictamente todos los ítems de **Fuera de alcance** (`PRD.md` §3.2 y exclusiones por HU): sin app nativa, sin telemedicina, sin reembolsos, sin inserción parcial automática OCR.
- [x] Todos los entregables se guardaron exclusivamente dentro de `docs/ux/` sin modificar código en `frontend/`, `backend/`, `PRD.md` ni `HUs/`.
