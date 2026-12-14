# Design System — Botica la Luz

**Versión:** 1.0  
**Fecha:** 13/12/2026  
**Rol autor:** Diseñador/UX  
**Canal oficial:** Web App Responsive (PRD v1.8, §3.2 — sin aplicación móvil nativa)  
**Breakpoints de referencia:** Móvil `375px` (`sm`) · Tablet `768px` (`md`) · Desktop `1440px` (`xl`)  
**Estándar de accesibilidad:** WCAG 2.1 Nivel AA  

---

## 1. Principios de Identidad Visual — Farmacia Clínica Moderna

**Botica la Luz** digitaliza la atención farmacéutica 24/7. La interfaz debe transmitir **confianza sanitaria, claridad clínica y agilidad transaccional**, evitando ruido visual propio de marketplaces genéricos.

1. **Claridad clínica antes que decoración:** Jerarquía tipográfica estricta para distinguir nombre comercial, principio activo (componentes), advertencias sanitarias y precio sin ambigüedad.
2. **Semántica cromática inconfundible:** Cada señal de negocio del PRD (`Oferta`, `Precios bajos`, `Stock bajo < 6`, `Necesita receta`, `Venta libre` y los `4 estados de pedido`) usa un par color + ícono + etiqueta textual (nunca solo color, conforme a WCAG 1.4.1).
3. **Respeto a la tarea real del usuario:** En tienda, reducir la fricción de búsqueda, lectura de receta OCR y pago; en Backoffice, densidad operativa legible para despachos, contingencia de inventario y reportes.
4. **Continuidad con pruebas automatizadas:** El sistema visual estandariza estilos sobre la estructura semántica existente (`<main>`, `<section>`, `<article>`, `role="alert"`, `role="status"`, `aria-label` y textos verificados en `frontend/tests/`).

---

## 2. Paleta de Color y Tokens Semánticos

Todos los colores están verificados para cumplir **contraste mínimo WCAG AA** (`>= 4.5:1` en texto normal, `>= 3:1` en texto grande, íconos y bordes de controles interactivos).

### 2.1 Marca y Superficies

| Token CSS | Hex | Uso principal | Contraste verificado |
|---|---|---|---|
| `--color-brand-primary` | `#0F766E` | Verde clínico principal (CTAs primarios, marca, enlaces activos) | `5.4:1` sobre `#FFFFFF` (AA) |
| `--color-brand-primary-hover` | `#115E59` | Estado hover de botones y enlaces primarios | `7.5:1` sobre `#FFFFFF` (AAA) |
| `--color-brand-primary-subtle` | `#F0FDFA` | Fondo suave para elementos seleccionados o destacados de marca | Con `#115E59`: `7.1:1` (AAA) |
| `--color-brand-accent` | `#0284C7` | Azul sanitario secundario (enlaces utilitarios, foco, acciones secundarias) | `4.1:1` (uso en bordes/íconos); texto usar `#0369A1` (`5.9:1`) |
| `--color-brand-accent-text` | `#0369A1` | Texto de enlaces secundarios e información clínica neutra | `5.9:1` sobre `#FFFFFF` (AA) |
| `--color-bg-canvas` | `#F8FAFC` | Fondo global de la aplicación (Storefront y Backoffice) | Superficie base |
| `--color-bg-surface` | `#FFFFFF` | Tarjetas, paneles, modales, barras de navegación | Superficie elevada |
| `--color-bg-subtle` | `#F1F5F9` | Encabezados de tabla, inputs deshabilitados, fondos secundarios | Con `#334155`: `9.4:1` (AAA) |
| `--color-border-default` | `#E2E8F0` | Divisores de tarjetas y tablas | Estructural |
| `--color-border-strong` | `#94A3B8` | Bordes de inputs, checkboxes y controles (`>= 3:1` contra blanco) | `3.0:1` sobre `#FFFFFF` (AA UI) |

### 2.2 Texto Neutro

| Token CSS | Hex | Uso | Contraste sobre `#FFFFFF` |
|---|---|---|---|
| `--color-text-primary` | `#0F172A` | Títulos, nombres de medicamentos, precios finales, datos críticos | `17.8:1` (AAA) |
| `--color-text-secondary` | `#334155` | Cuerpo de texto, etiquetas de formularios, descripciones clínicas | `10.7:1` (AAA) |
| `--color-text-muted` | `#475569` | Componentes/principios activos, metadatos, timestamps, textos de ayuda | `7.6:1` (AAA) |
| `--color-text-inverse` | `#FFFFFF` | Texto sobre botones primarios, badges sólidos y sidebar oscuro | Según fondo `>= 4.5:1` |

### 2.3 Tokens Semánticos de Negocio (PRD v1.8)

| Concepto de negocio | Fondo (`bg`) | Borde (`border`) | Texto (`text`) | Contraste texto/fondo | Regla visual obligatoria |
|---|---|---|---|---|---|
| **Oferta / Descuento (%)** | `#FEF3C7` | `#F59E0B` | `#92400E` | `6.7:1` (AA+) | Badge `-XX%` / `XX% DSCTO` + precio regular tachado (`--color-text-muted`) + precio final destacado |
| **Precios bajos** *(manual PA-02)* | `#DCFCE7` | `#22C55E` | `#166534` | `6.6:1` (AA+) | Etiqueta fija `"Precios bajos"` con ícono de etiqueta de valor |
| **Stock bajo (`< 6` unidades)** | `#FEE2E2` | `#EF4444` | `#991B1B` | `7.0:1` (AAA) | Alerta destacada `"Últimas unidades disponibles (menos de 6 en stock)"` |
| **Necesita receta médica** | `#F3E8FF` | `#9333EA` | `#6B21A8` | `7.9:1` (AAA) | Badge clínico `"Necesita receta para la venta"` / `"Requiere receta"` con ícono Rx |
| **Producto de venta libre** | `#E0F2FE` | `#38BDF8` | `#075985` | `6.9:1` (AA+) | Badge informativo `"Producto de venta libre"` |
| **Reserva activa (TTL 24h)** | `#FFFBEB` | `#D97706` | `#92400E` | `7.2:1` (AAA) | Banner informativo con marca temporal de expiración |

### 2.4 Tokens Semánticos de Estados del Pedido (4 estados obligatorios — RF-07.3)

| Estado del pedido | Fondo (`bg`) | Borde (`border`) | Texto (`text`) | Significado operativo |
|---|---|---|---|---|
| **1. `Registrado`** | `#E0F2FE` | `#0284C7` | `#075985` | Orden pagada y confirmada en espera de preparación |
| **2. `Preparando producto`** | `#FEF3C7` | `#D97706` | `#92400E` | Equipo de botica empaquetando / asignado para despacho |
| **3. `En camino`** | `#EDE9FE` | `#7C3AED` | `#5B21B6` | Motorizado propio en ruta hacia domicilio |
| **4. `Entregado`** | `#DCFCE7` | `#16A34A` | `#166534` | Entrega física culminada (único estado que habilita reclamo posterior PA-04) |

> **Sub-flujo posterior de reclamos (HU-09 — no altera los 4 estados del pedido):**
> - `registrado` / `en_reposicion`: `#E0F2FE` / `#075985`
> - `resuelto_cambio_fisico`: `#DCFCE7` / `#166534`
> - `escalado_supervision` (límite de 3 intentos alcanzado): `#FEE2E2` / `#991B1B` con borde `#DC2626` y etiqueta de alerta `"Escalado a supervisión"`.

### 2.5 Tokens de Feedback del Sistema

| Estado | Fondo (`bg`) | Borde (`border`) | Texto (`text`) | Rol ARIA |
|---|---|---|---|---|
| **Éxito** | `#ECFDF5` | `#10B981` | `#065F46` (`7.3:1`) | `role="status"` |
| **Error / Bloqueo** | `#FEF2F2` | `#EF4444` | `#991B1B` (`7.5:1`) | `role="alert"` |
| **Advertencia** | `#FFFBEB` | `#F59E0B` | `#92400E` (`7.2:1`) | `role="status"` o `role="alert"` |
| **Información** | `#EFF6FF` | `#3B82F6` | `#1E40AF` (`7.6:1`) | `role="status"` |

---

## 3. Tipografía

### 3.1 Familias tipográficas
- **Principal (UI y textos clínicos):** `'Inter', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif` — alta legibilidad en dosis (`mg`, `ml`), números y textos de advertencia médica.
- **Monoespaciada (códigos de pedido `#BL-XXXX`, lotes, timestamps):** `'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace`.
- **Números tabulares (`font-variant-numeric: tabular-nums`):** Obligatorio en precios, subtotales, ahorros, cantidades, tablas de inventario y KPIs del Backoffice para alineación vertical limpia.

### 3.2 Escala tipográfica responsive

| Token | Tamaño Desktop (`1440px`) | Tamaño Móvil (`375px`) | Peso | Line-height | Uso |
|---|---|---|---|---|---|
| `--text-h1` | `1.875rem` (`30px`) | `1.5rem` (`24px`) | `700` | `1.2` | Título principal de página (`<h1>`, único por vista) |
| `--text-h2` | `1.375rem` (`22px`) | `1.25rem` (`20px`) | `700` | `1.3` | Títulos de sección (`Productos en Oferta`, `Contraindicaciones`, módulos Backoffice) |
| `--text-h3` | `1.125rem` (`18px`) | `1.0625rem` (`17px`) | `600` | `1.35` | Nombre de medicamento en tarjeta, subsecciones clínicas y modales |
| `--text-body` | `1rem` (`16px`) | `1rem` (`16px`) | `400` | `1.5` | Texto general, instrucciones, inputs (evita auto-zoom en iOS Safari) |
| `--text-body-sm` | `0.875rem` (`14px`) | `0.875rem` (`14px`) | `400`/`500` | `1.45` | Principios activos, metadatos de pedidos, celdas de tabla |
| `--text-caption` | `0.75rem` (`12px`) | `0.75rem` (`12px`) | `600` | `1.35` | Badges, etiquetas de estado, eyebrow de marca, timestamps |
| `--text-price-lg` | `1.75rem` (`28px`) | `1.5rem` (`24px`) | `700` | `1.15` | Precio principal en ficha de detalle y total en resumen |
| `--text-kpi` | `2rem` (`32px`) | `1.5rem` (`24px`) | `700` | `1.1` | Cifras destacadas en `BackofficeReportes` |

---

## 4. Espaciado, Radios, Elevación y Grilla

### 4.1 Escala de espaciado (base `4px`)

| Token | Valor | Uso típico |
|---|---|---|
| `--space-1` | `4px` (`0.25rem`) | Separación mínima entre ícono y badge |
| `--space-2` | `8px` (`0.5rem`) | Gap entre chips/badges, padding interno compacto |
| `--space-3` | `12px` (`0.75rem`) | Gap entre inputs y labels, separación de botones en fila |
| `--space-4` | `16px` (`1rem`) | Padding móvil de página y tarjetas compactas |
| `--space-5` | `20px` (`1.25rem`) | Padding estándar de tarjetas de producto y formularios |
| `--space-6` | `24px` (`1.5rem`) | Padding de paneles principales en desktop, separación entre secciones |
| `--space-8` | `32px` (`2rem`) | Separación entre bloques mayores de página |
| `--space-12` | `48px` (`3rem`) | Margen vertical de cabecera en páginas de autenticación y confirmación |

### 4.2 Radios de borde y sombras

| Token | Valor | Uso |
|---|---|---|
| `--radius-sm` | `6px` | Inputs, selects, checkboxes, alertas compactas |
| `--radius-md` | `10px` | Botones, alertas de sección, miniaturas de producto |
| `--radius-lg` | `14px` | Tarjetas de producto, paneles de formulario, tarjetas KPI |
| `--radius-pill` | `9999px` | Badges de estado, etiquetas `Precios bajos`, contador de carrito |
| `--shadow-xs` | `0 1px 2px rgba(15, 23, 42, 0.05)` | Tarjetas base en reposo |
| `--shadow-sm` | `0 4px 12px rgba(15, 23, 42, 0.08)` | Hover de tarjetas, barra sticky de cabecera |
| `--shadow-md` | `0 12px 28px rgba(15, 23, 42, 0.14)` | Modales (`Validación asistida` OCR), drawers móviles |

### 4.3 Grilla y Contenedores Responsive

| Breakpoint | Ancho viewport | Contenedor máximo | Columnas / Layout |
|---|---|---|---|
| **Móvil (`sm`)** | `375px` (`< 768px`) | `100%` (`padding: 16px`) | 1 columna; resumen de carrito/checkout al pie o sticky bar; sidebar Backoffice colapsado en drawer |
| **Tablet (`md`)** | `768px – 1023px` | `100%` (`padding: 24px`) | 2 columnas en detalle de producto y formularios; tablas con scroll horizontal contenido |
| **Desktop (`xl`)** | `1440px` (`>= 1024px`) | Storefront: `1200px` · Auth: `460px` · Backoffice: `1360px` | Storefront con header sticky y layout 2 columnas en detalle/carrito/checkout; Backoffice con sidebar fijo `260px` + área de trabajo fluida |

---

## 5. Catálogo de Componentes Reutilizables

### 5.1 Botones (`Button`)
Todos los botones tienen **área táctil mínima de `44×44px`** en móvil (WCAG 2.5.5 / ergonómico) y anillo de foco visible `2px solid #0284C7` con `outline-offset: 2px`.

| Variante | Apariencia | Uso |
|---|---|---|
| `primary` | Fondo `#0F766E`, texto `#FFFFFF`, hover `#115E59` | Acción principal de la pantalla (`Agregar al carrito`, `Pagar ahora`, `Guardar cambios`, `Registrarme`) |
| `secondary` | Fondo `#FFFFFF`, borde `1px solid #94A3B8`, texto `#0F172A`, hover `#F1F5F9` | Acciones de apoyo (`Ver historial`, `Ver detalle`, `Cargar productos del pedido`, `Guardar` inline) |
| `danger-subtle` | Fondo `#FEE2E2`, texto `#991B1B`, hover `#FECACA` | Acción destructiva puntual (`Eliminar` ítem del carrito, `Cerrar sesión`) |
| `ghost` / `link` | Sin fondo, texto `#0369A1` subrayado al hover | Navegación secundaria (`Volver al catálogo`, `¿Olvidaste tu contraseña?`) |
| `disabled` | Opacidad `0.55`, cursor `not-allowed`, sin cambio al hover | Producto sin stock, envío en curso (`enviando` / `isPending`), lote sin selección |

### 5.2 Campos de Formulario (`Input`, `Select`, `Textarea`, `Checkbox`, `Radio`, `FileDropzone`)
- **Label siempre visible y asociado** (`htmlFor` + `id`); nunca depender solo del `placeholder`.
- **Estado de foco:** Borde `#0284C7` + halo `0 0 0 3px rgba(2, 132, 199, 0.2)`.
- **Estado de error:** Borde `#DC2626` + texto de error debajo con `role="alert"` (o vinculado por `aria-describedby` y `aria-invalid="true"`).
- **Inputs numéricos de cantidad (`spinbutton`):** Mantener `<input type="number" min="1" ...>` accesible (usado por `Carrito.test.tsx` y `DetalleProducto.test.tsx`), opcionalmente flanqueado por botones `-` / `+` en propuesta de mejora.
- **Carga de archivos (`FileDropzone`):** Envolver el `<input type="file" accept="...">` manteniendo su `id`, `aria-label` y activación nativa para pruebas (`Receta.test.tsx`, `Reclamos.test.tsx`), mostrando nombre del archivo seleccionado y formatos aceptados (`JPG, PNG, PDF`).

### 5.3 Tarjeta de Producto (`ProductCard` — Lista Scroll Infinito)
Estructura obligatoria según **RF-02.2 / HU-03**:
- **Zona izquierda (desktop) / superior-izquierda (móvil):** Imagen `aspect-ratio: 4/3` con `object-fit: contain` sobre fondo `#F8FAFC` (evita recortar cajas de medicamentos) y placeholder clínico limpio si `imagen_url` es `null`.
- **Zona central:**
  1. Fila de badges (solo los activos): `Oferta -XX%`, `Precios bajos`, `Requiere receta`.
  2. Nombre comercial (`<h2>` con `<Link>` al detalle `/catalogo/productos/:id`).
  3. Principios activos (`componentes`, texto `--color-text-muted`, máximo 2 líneas con truncado accesible).
  4. Alerta de stock bajo si `stock < 6`: `"Últimas unidades disponibles (menos de 6 en stock)"` con ícono de advertencia.
- **Zona de precio y acción:**
  1. Precio regular (tachado si tiene oferta) + precio final en `tabular-nums`.
  2. Botón `Agregar al carrito` (`aria-label="Agregar {nombre} al carrito"`).

### 5.4 Badges Semánticos (`Badge`)
- Altura mínima `24px`, padding `2px 10px`, `--radius-pill`, tipografía `12px` semibold.
- Siempre incluye **texto explícito** + indicador visual (punto/ícono) para accesibilidad daltónica.

### 5.5 Alertas y Banners (`AlertBanner`)
- Borde izquierdo de acento `4px`, fondo suave semántico, ícono alineado arriba, título opcional y cuerpo legible.
- Uso crítico: quiebre de stock OCR (HU-06), política de cero reembolsos (HU-09), expiración de reserva 24h (HU-05), rechazos de pago Stripe (HU-07).

### 5.6 Modales (`ModalDialog`)
- Contenedor `role="dialog" aria-modal="true"` con `aria-label` o `aria-labelledby`.
- Trap de foco por teclado, cierre con `Esc` (cuando la regla de negocio lo permita; en validación OCR asistida, cancelar mantiene al usuario sin alterar carrito).
- Backdrop `rgba(15, 23, 42, 0.55)`, ancho máximo `560px` en desktop y `calc(100% - 32px)` en móvil.

### 5.7 Tablas Operativas Responsive (`DataTable`)
- Uso exclusivo en Backoffice (`BackofficeDespacho`, `BackofficeInventario`, `BackofficeReportes`).
- Encabezado sticky suave (`#F1F5F9`), filas con altura mínima `48px`, `tabular-nums` en columnas numéricas.
- **En móvil (`375px`):** Contenedor con scroll horizontal (`overflow-x: auto`) y sombra lateral indicadora o apilado en tarjetas operativas (en inventario y despacho se recomienda vista tarjeta en `< 768px` preservando `<table>` o controles accesibles con los mismos `aria-label`).

### 5.8 Tarjetas KPI (`MetricCard`)
- Uso en `BackofficeReportes` (HU-11) y resumen por zona de `BackofficeDespacho` (HU-08).
- Composición: etiqueta (`--text-body-sm`, `--color-text-muted`) + cifra destacada (`--text-kpi`, `tabular-nums`) + descriptor opcional (moneda o estado).

---

## 6. Estados Transversales Obligatorios

Toda pantalla que consuma APIs (`TanStack Query`) debe implementar los 4 estados de forma consistente:

| Estado | Patrón visual | Regla de accesibilidad y continuidad de tests |
|---|---|---|
| **Carga (`isLoading` / `isPending`)** | Texto de estado claro (ej. `"Cargando catálogo..."`, `"Procesando receta..."`, `"Procesando pago..."`) acompañado de indicador animado discreto (`Spinner` o `Skeleton` con `aria-hidden="true"`). | Conservar exactamente un nodo visible con `role="status"` y el texto esperado por las pruebas actuales. Respetar `prefers-reduced-motion: reduce`. |
| **Vacío (`empty`)** | Panel centrado con ícono lineal neutro, mensaje explicativo (`"No se encontraron productos."`, `"No tienes reclamos registrados."`) y CTA de recuperación cuando aplique (`Limpiar búsqueda`, `Explorar catálogo`). | Mantener los textos exactos en carrito vacío (`"No hay productos en oferta."`, `"No hay productos regulares."`) y catálogo vacío (`"No se encontraron productos."`). |
| **Error (`isError` / validación)** | `AlertBanner` de error con fondo `#FEF2F2`, borde `#EF4444` y texto `#991B1B`. Cuando sea error de red recuperable, incluir botón `Reintentar` o enlace de retorno seguro. | Usar `role="alert"` para anuncios inmediatos en lectores de pantalla. Nunca mostrar stack traces ni errores crudos internos (AGENTS.md §6). |
| **Carga incremental (Scroll infinito)** | Al pie de la lista virtualizada en `/catalogo`, barra compacta con `role="status"` `"Cargando más productos..."`. | Sin paginación numérica (prohibida por PRD §3.1 y HU-03). |

---

## 7. Estándar de Accesibilidad (WCAG 2.1 AA)

1. **Estructura de landmarks:** Cada página contiene un único `<main>`, un `<header>`, navegación `<nav aria-label="...">` y jerarquía estricta de encabezados (`<h1>` → `<h2>` → `<h3>` sin saltos).
2. **Enlace de salto:** Primer elemento enfocable del layout: `<a href="#main-content" class="sr-only focus:not-sr-only">Saltar al contenido principal</a>`.
3. **Navegación 100% por teclado:** Todos los botones, enlaces, checkboxes, tabs y cierres de modal operables con `Tab`, `Shift+Tab`, `Enter`, `Space` y `Esc`.
4. **Foco visible inalterable:** Nunca aplicar `outline: none` sin reemplazo visible de contraste `>= 3:1` (`:focus-visible`).
5. **Regiones vivas (`aria-live`):**
   - Contador de carrito y confirmaciones no bloqueantes: `role="status"` / `aria-live="polite"`.
   - Errores de validación, rechazos Stripe, quiebre de stock OCR y bloqueos RBAC: `role="alert"` / `aria-live="assertive"`.
6. **Imágenes y medios:** Todo producto con `alt={product.nombre}`; íconos decorativos con `aria-hidden="true"`.
7. **Zoom y reflujo:** Soportar zoom del navegador al `200%` y viewport de `375px` sin pérdida de contenido ni scroll horizontal de página completa (WCAG 1.4.10).
8. **Privacidad visual (LPDP — RNF-02):** Campos de contraseña con `type="password"` y `autoComplete` correcto (`new-password` / `current-password`); datos de tarjeta encapsulados exclusivamente dentro del iframe seguro de Stripe Elements.

---

## 8. Matriz de Reglas Responsive (`375px` vs `1440px`)

| Patrón | Móvil (`375px`) | Desktop (`1440px`) |
|---|---|---|
| **Storefront Header** | Logo compacto + ícono Carrito con contador + botón Menú (drawer) | Logo + Barra de navegación (`Catálogo`, `Leer receta`, `Reclamos`) + Carrito con contador + Estado de sesión |
| **Backoffice Shell** | Topbar con botón Menú + título módulo + Drawer deslizable con menú RBAC | Sidebar izquierdo fijo (`260px`) con menú filtrado por rol + Topbar con usuario/rol y `Cerrar sesión` + área de contenido |
| **Tarjeta de catálogo** | Imagen `88×88px` a la izquierda + datos a la derecha; botón `Agregar al carrito` ancho completo abajo | Tarjeta horizontal limpia (`140×110px` imagen + columna de información clínica/comercial + columna derecha de precio y CTA) |
| **Detalle de producto** | 1 columna: imagen arriba → datos comerciales y CTA → bloques clínicos en secuencia clara | 2 columnas (`42%` imagen fija / `58%` ficha comercial, compra y bloques clínicos) |
| **Carrito y Checkout** | 1 columna: ofertas arriba → regulares → resumen y CTA al final (sin ocultar el bloque de ofertas) | 2 columnas (`66%` ítems con `Productos en Oferta` arriba + `34%` resumen sticky a la derecha) |
| **Formularios Auth** | Tarjeta al `100%` con padding `20px` sobre fondo `#F8FAFC` | Tarjeta centrada `max-width: 440px` con marca Botica la Luz arriba |
| **Tablas Backoffice** | Scroll horizontal contenido en tabla o filas adaptadas manteniendo controles táctiles `44px` | Tabla completa con columnas alineadas y acciones inline sin envoltura excesiva |
