# Evaluación de Producto y Alcance sobre la Entrega UX — Botica la Luz

| Campo | Detalle |
|---|---|
| **Proyecto** | Plataforma E-commerce — Botica la Luz (`Ecommerce_DMC` / Jira `KAN`) |
| **Fecha** | 13/12/2026 |
| **Rol autor** | Product Manager (`PM`) |
| **Estado** | **Aprobado en Gate Humano (13/12/2026)** — Todas las recomendaciones PM/ARCH ratificadas (`P1`–`P7`, `DT-01`–`DT-08`; Hallazgo #2 Opción A `"Excepciones técnicas"`, Hallazgo #1/#3/#4 Opción A). |
| **Insumos evaluados** | `docs/ux/INDICE-UX.md` (v1.0), `docs/ux/ARQUITECTURA-NAVEGACION.md` (v1.0), `docs/ux/wireframes/HU-01..HU-11.md`, `PRD.md` (v1.8), `docs/pm/PRIORIZACION-HUs.md`, `HUs/HU-01..HU-11`, `contratos/CONTRATO-HU-01..11.md`, `SECURITY-REPORT.md` y `AGENTS.md` |
| **Alcance de este documento** | Evaluación de alcance, priorización, consistencia negocio↔backend, plan por fases y borrador de tickets Jira `KAN`. **No modifica código, `PRD.md`, `HUs/` ni crea tickets en Jira hasta aprobación humana.** |

---

## 0. Resumen Ejecutivo (Veredicto de Producto)

1. **Alineación general de la entrega UX:** Los 14 entregables en `docs/ux/` respetan `PRD.md` v1.8, las exclusiones de §3.2 (sin app nativa, sin telemedicina, cero reembolsos, sin inserción parcial OCR) y la continuidad de las **22 rutas existentes** en `frontend/src/App.tsx`. Se recomienda **aprobar la dirección de rediseño** bajo ejecución incremental por fases (Fase 0 → Fase 4) sujeta al gate humano y a la evaluación técnica de **ARCH**.
2. **Mejoras UI puras (`INDICE-UX.md` §3.1 — 12 grupos):** Se recomienda **aprobar 11 grupos dentro de sus respectivas fases** (Fases 1 a 3) sin modificar contratos de backend, dejando el grupo de `HU-09` condicionado a la decisión del PO sobre Fase 4 / visibilidad *Won't have*, y condicionando los gráficos ligeros de `HU-11` a la validación técnica de ARCH (SVG/CSS puro, sin BI avanzado).
3. **Propuestas con impacto en contrato/backend/tests (`INDICE-UX.md` §3.2 — 9 ítems):**
   - **Recomendadas para entrar ahora (5 ítems):** `HU-01` (redirección post-login por rol), `HU-05` (unificar doble CTA hacia checkout preservando PA-06), `HU-07` (mensaje diferenciado `429`), `HU-06` (selector buscable en validación asistida OCR) y `HU-08` (dropdowns de motorizados/zonas + responsable en historial).
   - **Recomendadas para diferir (4 ítems):** `HU-02` (pre-validación de token `GET /auth/restablecer/validar`), `HU-09` (DTO nombre comercial y lista en campo — diferida a Fase 4), `HU-10` (ajustar stock dentro de `ProductoForm` y motivo editable) y `HU-11` (contador de recurrencia de quiebres).
4. **Decisiones abiertas obligatorias para el Product Owner (4 hallazgos de `INDICE-UX.md` §4 + 2 aclaraciones menores):** Siguiendo `PLAYBOOK-PM.md`, **ninguna decisión de negocio se asume en silencio**. Se formulan preguntas exactas con opciones y recomendación PM en la Sección 3 antes de pasar a **ARCH** y construcción.

---

## 1. Evaluación de Mejoras UI Puras (`INDICE-UX.md` §3.1)

Todas las propuestas de `INDICE-UX.md` §3.1 son mejoras de interfaz que **no alteran contratos HTTP ni lógica de negocio del backend**, y que fueron separadas por UX como *elementos no solicitados explícitamente en las HUs*. Requieren visto bueno del Product Owner para incorporarse al alcance del rediseño por fase.

### 1.1 Matriz de recomendación por fase

| # | HU | Propuesta UI pura (`INDICE-UX.md` §3.1) | Fase sugerida | Impacto en KPIs (`PRD.md` §8) | Recomendación PM | Condición / salvaguarda de alcance |
|---|---|---|---|---|---|---|
| 1 | **HU-01, HU-02** | Botón `"Mostrar / ocultar contraseña"` en `/login`, `/activar` y `/restablecer` | Fase 1 (`HU-01`) y Fase 2 (`HU-02`) | Reduce fricción de acceso en móvil `375px` (25% facturación web) | **Aprobar** | Mantener labels y roles ARIA existentes; no almacenar ni loguear texto plano. |
| 2 | **HU-01** | Indicador visual en tiempo real de coincidencia/requisitos de contraseña en `/activar` | Fase 1 | Menor abandono en activación de cuentas nuevas | **Aprobar** | Solo feedback visual; las reglas de validación siguen siendo las del contrato `CONTRATO-HU-01`. |
| 3 | **HU-02** | Enlace `"Volver a iniciar sesión"` en `/recuperar` | Fase 2 | Evita callejón sin salida en móvil | **Aprobar** | **Nunca** agregar navegación a tienda en `/restablecer` (preservar aislamiento estricto de `HU-02` CA-3). |
| 4 | **HU-03** | Botón `"Limpiar búsqueda"` (`X`), skeleton cards y precio con descuento calculado junto al regular tachado | Fase 1 | Escaneo rápido de ofertas y percepción de velocidad (`RNF-01 <= 2.5s`) | **Aprobar** | Verificar que el cálculo visual del precio descontado coincida al centavo con el backend y no rompa `Catalogo.test.tsx`. |
| 5 | **HU-04** | Breadcrumb visual (`Catálogo / Producto`), botones `-`/`+` junto al `spinbutton` y ayuda visual del límite `3 u./SKU` | Fase 1 | Ergonomía táctil móvil y anticipa bloqueo anti-abuso (`RF-03.6`) | **Aprobar** | Conservar el `<input type="number">` (`spinbutton`) y el texto `"Volver al catálogo"` para no romper pruebas. |
| 6 | **HU-05** | Botones `-`/`+` junto al `spinbutton` (alineado al Escenario 2 de `HU-05`) y unificación visual `S/` vs `PEN` | Fase 1 | Coherencia comercial y reducción de fricción en carrito | **Aprobar** | Validar con TESTER que el cambio `PEN` → `S/` no rompa aserciones de moneda en `Carrito.test.tsx` (si alguna aserción exige `PEN`, conservar o actualizar contrato de UI). |
| 7 | **HU-06** | Vista previa del archivo subido, tips breves de foto legible y botón `Cancelar` en el modal de validación | Fase 2 | Reduce rechazos OCR y evita llamadas/WhatsApp (-30% atención manual) | **Aprobar** | No introducir inserción parcial ni permitir saltar la validación de stock (`PA-03`). |
| 8 | **HU-07** | Lista completa de ítems en resumen de `/checkout`, badge `"Modo Pruebas"` en sandbox y botón `"Copiar #pedido"` en `/pedidos/:numero` | Fase 1 | Confianza en el pago y reducción de consultas post-compra | **Aprobar** | El badge `"Modo Pruebas"` debe condicionarse al modo sandbox (`VITE_STRIPE_MODE` o entorno test) para que no aparezca en un futuro paso a producción. Preservar `aria-label="producto carrito"`. |
| 9 | **HU-08** | Stepper visual de 4 pasos en el historial del pedido (`Registrado → Preparando → En camino → Entregado`) | Fase 3 | Comprensión inmediata del ciclo de vida en operación | **Aprobar** | Mostrar estrictamente los 4 estados de `RF-07.3`; para pedidos en `incidencia_stock` aplicar la decisión del Hallazgo #2. |
| 10 | **HU-09** | Previsualización de archivos adjuntos, visor lightbox de evidencias en Backoffice y barra visual `Intento X/3` | Fase 4 *(condicional)* | Claridad en auditoría de reclamos y límite de 3 intentos (`RF-04.3`) | **Diferir a Fase 4 (condicional)** | Supeditado a la decisión del Hallazgo #3 sobre `HU-09` (*Won't have este release*). Cero menciones/botones de reembolso (`RF-04.2`). |
| 11 | **HU-10** | Previsualización en vivo de `imagen_url` en `ProductoForm` y filtro rápido `"Solo stock bajo (< 6)"` | Fase 3 | Agiliza operación de contingencia ante caída ERP | **Aprobar** | Validar que la carga de preview respete restricciones de red/CSP definidas por ARCH (sin filtrar credenciales ni romper `ProductoForm.test.tsx`). |
| 12 | **HU-11** | Atajos de fechas (`Hoy`, `Últimos 7 días`, `Mes actual`), barras visuales proporcionales en balance/rotación y acceso rápido a inventario para `admin` | Fase 3 | Lectura ejecutiva rápida para decisiones de reabastecimiento | **Aprobar con condición ARCH** | (a) Barras solo en **SVG/CSS puro** sin librería BI pesada (respetando exclusión de BI avanzado en `HU-11` y `RNF-01`); (b) el enlace a inventario es solo navegación para rol `admin`, manteniendo `/backoffice/reportes` estrictamente CQRS solo lectura. |

### 1.2 Pregunta de aprobación para el Product Owner (Sección 3.1)

> **Pregunta PO-3.1:** ¿Aprueba incorporar los **11 grupos de mejoras UI puras** de las Fases 1, 2 y 3 (ítems `#1` al `#9`, `#11` y `#12` de la tabla anterior) dentro del alcance del rediseño sin alterar contratos de backend, dejando el ítem `#10` (`HU-09`) condicionado a la decisión de Fase 4 (Hallazgo #3)?

---

## 2. Evaluación de las 9 Propuestas con Impacto en Contratos / Backend / Tests (`INDICE-UX.md` §3.2)

Estas 9 propuestas exceden el rediseño visual puro porque requieren modificar contratos de comportamiento, DTOs, endpoints o suites de pruebas existentes. Se evalúan según valor para el negocio (KPIs de `PRD.md` §8), alineación con `PRIORIZACION-HUs.md` (MoSCoW) y riesgo técnico/regresión.

### 2.1 Resumen de decisión recomendada

| Decisión recomendada | Cantidad | Ítems (`INDICE-UX.md` §3.2) |
|---|---|---|
| **ENTRA AHORA** (en su fase de rediseño, tras validación ARCH y contrato LEAD) | **5** | `#1` (HU-01), `#3` (HU-05), `#4` (HU-06), `#5` (HU-07), `#6` (HU-08) |
| **DIFERIR** (post-MVP o Fase 4 condicional) | **4** | `#2` (HU-02), `#7` (HU-09), `#8` (HU-10), `#9` (HU-11) |

### 2.2 Evaluación detallada uno por uno

| # | HU (MoSCoW) | Propuesta (`INDICE-UX.md` §3.2) | Decisión PM recomendada | Fase destino | Impacto de negocio / usuario | Riesgo e impacto técnico (para ARCH / LEAD) | Justificación PM |
|---|---|---|---|---|---|---|---|
| **1** | **HU-01** (`P0` / Must) | Redirección post-login según rol (`admin`/`supervisor` → Backoffice, `motorizado` → `/despacho`, `cliente` → `/catalogo`) | **ENTRA AHORA** | **Fase 1** | **Medio-Alto:** Evita que staff operativo y clientes aterricen en un `/` genérico y da sentido práctico a los 2 App Shells (`StorefrontLayout` / `BackofficeLayout`). | **Bajo:** Cambio solo en frontend (`Login.tsx`) y ajuste controlado en `Login.test.tsx`. No altera API ni JWT. Depende de resolver Hallazgo #1 para la ruta inicial de `supervisor`. | Alto retorno de UX con costo mínimo y cero impacto en backend. |
| **2** | **HU-02** (`P1` / Should) | Pre-validación de token al abrir `/restablecer?token=...` mediante nuevo endpoint `GET /auth/restablecer/validar` | **DIFERIR** *(Post-MVP)* | Backlog post-MVP | **Bajo-Medio:** Ahorra escribir la contraseña si el enlace expiró, pero el flujo actual ya bloquea correctamente al enviar y ofrece `"Solicitar nuevo enlace"`. | **Medio-Alto:** Introduce un endpoint público nuevo que consulta estado de tokens de un solo uso; exige revisión de seguridad (`ADR-0017` anti-enumeración, `ADR-0019` rate-limit por IP), nuevo contrato backend, tests y migración de lógica. | `HU-02` ya satisface `RF-01.2` y todos sus CA. El riesgo de abrir superficie de ataque en auth no compensa el beneficio marginal en este rediseño. |
| **3** | **HU-05** (`P0` / Must) | Unificar el doble CTA (`Reservar y continuar` + `Continuar al pago`) en un solo flujo directo a `/checkout` | **ENTRA AHORA** | **Fase 1** | **Muy Alto:** Está en el corazón del camino crítico de conversión (KPI 25% facturación web). Tener dos botones consecutivos confunde al cliente invitado y genera abandonos antes de pagar. | **Medio:** Requiere actualizar el contrato de interacción de `Carrito.tsx` y `Carrito.test.tsx`. **Invariante obligatorio (`PA-06` / `RF-03.5`):** la reserva del cliente `guest` debe seguir ocurriendo únicamente al disparar el inicio de checkout (no al agregar al carrito) y respetando los topes de `RF-03.6`. | Eliminar fricción en el paso Carrito → Pago es la mejora de mayor impacto comercial de toda la entrega UX. ARCH/LEAD deben blindar `PA-06`. |
| **4** | **HU-06** (`P1` / Should) | Reemplazar input numérico `ID Producto` en modal `Validación asistida` por selector buscable por nombre de producto | **ENTRA AHORA** *(sujeto a PA-UX-01)* | **Fase 2** | **Crítico:** Un cliente final desconoce los `producto_id` internos de la base de datos. Mantener un input numérico hace inusable la validación asistida y empuja al cliente de vuelta a WhatsApp (contradice KPI -30% atención manual). | **Medio:** Consume el buscador difuso existente del catálogo (`HU-03`) desde el modal y actualiza `Receta.test.tsx`. **Invariante obligatorio (`PA-03`):** mantener descarte completo ante stock faltante, sin inserción parcial. ARCH debe verificar si basta el endpoint de catálogo actual. | Es una brecha de usabilidad crítica en el diferenciador estrella (`HU-06`, adelantada a P1 por el PO). Ver pregunta `PA-UX-01` en §3.5. |
| **5** | **HU-07** (`P0` / Must) | Diferenciar mensaje UI para error `429` (rate limit 3/min IP o techo 1 checkout guest activo) en `Checkout.tsx` | **ENTRA AHORA** | **Fase 1** | **Alto:** Hoy cualquier excepción cae en un error genérico de pago (`MSG_OTHER`). Cuando un usuario real o red compartida dispara `RF-03.6` (`429`), necesita saber claramente que debe esperar unos minutos y no creer que su tarjeta falló. | **Muy Bajo:** El backend ya emite `HTTP 429` con `detail` (`ADR-0016` / `ADR-0019`). Solo requiere propagar el caso `429` en `Checkout.tsx` y añadir/ajustar test en `Checkout.test.tsx`. | Relación valor/riesgo óptima y directa coherencia con `PRD.md` v1.8 (`PA-07` / `RF-03.6`). |
| **6** | **HU-08** (`P2` / Must) | Dropdown de motorizados por nombre en `/backoffice/despacho`, dropdown de zonas en `/despacho` y mostrar usuario responsable en historial | **ENTRA AHORA** | **Fase 3** | **Muy Alto (operativo):** `HU-08` es *Must have* del camino crítico. En operación diaria ningún supervisor ni motorizado debe memorizar IDs numéricos de personas o zonas; además, `HU-08` CA-5 ya exige trazabilidad del usuario responsable en el historial. | **Medio:** Requiere (a) endpoint acotado `GET /api/v1/despacho/motorizados` (o equivalente RBAC `admin`), (b) reutilizar `GET /api/v1/zonas` ya existente desde `HU-07`, y (c) exponer identificador/correo del responsable en el DTO de historial + actualizar tests `Despacho`. | Sin esto, el módulo *Must have* de despacho es propenso a errores humanos de digitación en producción. ARCH debe definir el contrato mínimo. |
| **7** | **HU-09** (`P3` / Won't) | Mostrar nombre comercial del producto en vez de `producto_id` numérico; lista seleccionable de reclamos en `InspeccionCampo` | **DIFERIR A FASE 4** | **Fase 4** *(condicional)* | **Alto cuando se active post-venta**, pero **nulo** mientras `HU-09` permanezca *Won't have (este release)* según `PRIORIZACION-HUs.md` §5. | **Bajo-Medio:** Ampliar DTO `ReclamoListado` y exponer reclamos asignados al motorizado + tests `HU-09`. | Respetar la priorización MoSCoW aprobada por el PO; no invertir capacidad backend en una HU diferida antes de cerrar Fases 0–3. Si el PO promueve `HU-09` al release (Hallazgo #3), se recomienda incluirla en Fase 4. |
| **8** | **HU-10** (`P2` / Could) | Permitir editar el motivo del ajuste manual de stock y ajustar stock dentro de `ProductoForm` en modo edición | **DIFERIR** *(Post-MVP)* | Backlog post-MVP | **Medio-Bajo:** `HU-10` es *Could have* y **contingencia pura** ante caídas del ERP (`PRIORIZACION-HUs.md` §1). Hoy ya es posible ajustar stock desde la tabla y editar descuentos/datos desde `ProductoForm`. | **Medio:** Unificar el ajuste de stock dentro de `PUT/PATCH` de ficha completa de producto exige cuidar concurrencia con reservas activas de carrito (`ADR-0012`) y doble ruta de auditoría. | No conviene introducir riesgo transaccional en una HU *Could have* de contingencia durante el rediseño UI. *(Nota: si ARCH confirma que el campo opcional `motivo` ya es aceptado por el endpoint de stock actual, podrá habilitarse como mejora menor en Fase 3 sin tocar backend.)* |
| **9** | **HU-11** (`P3` / Could) | Mostrar contador de recurrencia de quiebres en la tabla `Quiebres de stock` | **DIFERIR** *(Post-MVP)* | Backlog post-MVP | **Bajo en lanzamiento:** `HU-11` es *Could have* y al arranque no existe histórico de quiebres recurrentes; además no existe aún definición de negocio sobre la fórmula (¿ventana de 30 días? ¿n° de veces en stock 0?). | **Medio:** Requiere definir regla de negocio, nueva consulta/proyección CQRS y ampliación del DTO `ProductoStockCritico` + tests `HU-11`. | Evita inventar una fórmula de negocio no confirmada (`PLAYBOOK-PM.md`) y mantiene el foco en el camino crítico. |

### 2.3 Pregunta de aprobación para el Product Owner (Sección 3.2)

> **Pregunta PO-3.2:** ¿Aprueba incluir en el alcance del rediseño los **5 ítems recomendados** (`#1` HU-01, `#3` HU-05, `#4` HU-06, `#5` HU-07 y `#6` HU-08) sujetos a validación técnica de ARCH y contrato del LEAD, y **diferir los 4 ítems restantes** (`#2` HU-02, `#7` HU-09 a Fase 4, `#8` HU-10 y `#9` HU-11)?

---

## 3. Análisis y Preguntas Exactas sobre los 4 Hallazgos de Consistencia Negocio ↔ Backend (`INDICE-UX.md` §4)

En cumplimiento estricto de `PLAYBOOK-PM.md`, ninguna contradicción entre `PRD.md`, `HUs/`, `PRIORIZACION-HUs.md` y la implementación/contratos existentes se resuelve en silencio. Cada hallazgo presenta su evidencia verificable, las opciones de negocio, la **pregunta exacta** para el Product Owner y la recomendación del PM.

---

### Hallazgo 1 — Roles RBAC del Backoffice (`supervisor`, *Farmacéutico*, *Operador de Stock* vs `admin`)

* **Evidencia verificada:**
  * `PRD.md` §4 define un perfil compuesto: *"Administrador de Pedidos / Farmacéutico / Operador de Stock: Supervisor que controla los despachos, procesa excepciones del catálogo, consulta reportes y métricas del Backoffice, y utiliza el módulo de contingencia manual"*.
  * `HU-08` nombra *Administrador de Pedidos / Supervisor logístico*; `HU-09` CA-4 define el estado *"Escalado a supervisión"*; `HU-10` CA-5 nombra *Administrador, Farmacéutico u Operador de Stock*; `HU-11` CA-1 nombra *Administrador, Supervisor o Farmacéutico*.
  * En la implementación backend actual (`docs/ux/ARQUITECTURA-NAVEGACION.md` §2.2 Nota 1 y `contratos/CONTRATO-HU-08..11.md`), el rol `admin` tiene acceso a Despacho, Inventario, Reclamos y Reportes; `motorizado` a `/despacho`; y `supervisor` **solo** está autorizado en `/backoffice/reportes` (`CONTRATO-HU-11.md`).
  * Complementariamente, `SECURITY-REPORT.md` (L418-424) señala la deuda entre autorización por `rol` vs `scopes` en `ADR-0004`.
* **Impacto en UX y alcance:** Define qué enlaces muestra `BackofficeLayout` al rol `supervisor`, cuál es su pantalla inicial tras `/login` (Propuesta §3.2 `#1`) y si es necesario abrir cambios en `despacho/auth.py` y `reclamos/auth.py`.
* **Opciones para decisión del PO:**
  * **Opción A — Mantener matriz RBAC actual en el MVP:** `admin` opera todo el Backoffice (incluyendo funciones de farmacéutico/operador de stock y despacho); `supervisor` tiene perfil de **solo lectura / gestión en Reportes** (`/backoffice/reportes`); `motorizado` opera `/despacho`. Se documenta la equivalencia de perfiles en `PRD.md`/HUs y se difieren roles granulares (`farmaceutico`, `operador_stock`) a una iteración posterior.
  * **Opción B — Ampliar `supervisor` a Despacho y Reclamos:** Autorizar al rol `supervisor` en `/backoffice/despacho` (`HU-08`) y `/backoffice/reclamos` (`HU-09`, coherente con *"Escalado a supervisión"*), dejando `/backoffice/inventario` (edición de precios/stock) exclusivo para `admin`. Requiere ajuste backend en `despacho/auth.py` y `reclamos/auth.py` + tests RBAC.
  * **Opción C — Crear roles granulares nuevos (`farmaceutico`, `operador_stock`):** Implica cambios en modelo de usuarios, seed, RBAC y tests en múltiples módulos (fuera del alcance de un rediseño UX).
* **Recomendación PM:** **Opción A** para no dilatar el rediseño con cambios de autorización backend (o **Opción B** únicamente si en la operación real de Botica la Luz existe un puesto de Supervisor distinto al Administrador que deba despachar pedidos sin poder editar precios ni stock). **Se desaconseja Opción C** para este ciclo.
* **Pregunta exacta para el Product Owner (PA-HALLAZGO-01):**
  > **¿Para este lanzamiento del MVP, el rol `supervisor` debe permanecer con acceso únicamente a `/backoffice/reportes` (Opción A, operando Despacho/Inventario/Reclamos bajo `admin`), o requiere autorización también en `/backoffice/despacho` y `/backoffice/reclamos` (Opción B)?**

---

### Hallazgo 2 — Estado técnico `'incidencia_stock'` en `BackofficeDespacho.tsx` vs los 4 estados obligatorios de `PRD.md`

* **Evidencia verificada:**
  * `PRD.md` `RF-07.3` y `PA-04` (resuelto el 31/10/2026) estipulan estrictamente **4 estados obligatorios** en el ciclo de vida del pedido: `Registrado`, `Preparando producto`, `En camino`, `Entregado`.
  * Sin embargo, `CONTRATO-HU-07.md` (L102, L170, L215 — aprobado por el usuario humano el 25/11/2026 a partir de `ADR-0013` C-02 y `TECH-DESIGN.md` L114) introdujo `incidencia_stock` como **estado de contingencia técnica** cuando un pago aprobado en Stripe (`payment_intent.succeeded`) encuentra inconsistencia física de stock al confirmar el decremento.
  * `CONTRATO-HU-08.md` (L54, L104) reflejó esta decisión permitiendo listar y filtrar `incidencia_stock` en `/backoffice/despacho`, pero bloqueándolo fuera de la máquina de 4 estados (no puede transicionar por las 4 etapas).
* **Impacto en UX y alcance:** Existe una brecha documental entre `PRD.md` v1.8 (solo 4 estados) y el contrato técnico aprobado (`ADR-0013` / `HU-07` / `HU-08`), que se hace visible en el selector de estados del buzón de despacho (`BackofficeDespacho.tsx`). Ocultarlo sin canal alternativo dejaría pedidos ya cobrados en Stripe invisibles para el administrador.
* **Opciones para decisión del PO:**
  * **Opción A — Separación visual clara + alineación documental:** Retirar `'incidencia_stock'` del selector principal de los **4 estados del ciclo de vida** y mostrar esos pedidos en una pestaña o alerta dedicada **`"Excepciones técnicas (Incidencia de stock)"`** dentro de `/backoffice/despacho` (solo visible para `admin`), aclarando en `PRD.md` (v1.9 tras aprobación) que es una excepción técnica de contingencia de pago (`ADR-0013`) ajena a los 4 estados logísticos.
  * **Opción B — Mantenerlo en el filtro actual con etiqueta diferenciada:** Dejar las 5 opciones en el filtro `#estado`, pero rotulando claramente `"Incidencia técnica de stock (excepción)"` con badge de advertencia para no confundirlo con un estado logístico. *(Menor impacto en `BackofficeDespacho.test.tsx`.)*
  * **Opción C — Retirarlo completamente de la interfaz de despacho:** Adherencia literal a 4 opciones en UI, pero requiere definir otro canal operativo para atender pedidos ya cobrados con quiebre físico.
* **Recomendación PM:** **Opción B** en Fase 3 si se prioriza cero ruptura de contrato/tests actuales, o **Opción A** si se desea máxima pureza visual de los 4 estados de negocio; **en ambos casos** actualizar una nota en `PRD.md` (solo tras aprobación humana) para que negocio y contratos queden sincronizados. **Se desaconseja Opción C** por riesgo operativo con pagos ya cobrados.
* **Pregunta exacta para el Product Owner (PA-HALLAZGO-02):**
  > **Respecto a los pedidos caídos en el estado técnico de contingencia `incidencia_stock` (aprobado en `ADR-0013` / `CONTRATO-HU-07`), ¿prefiere (A) retirarlo del filtro de los 4 estados y aislarlo en una sección/pestaña de "Excepciones técnicas" dentro de `/backoffice/despacho`, o (B) mantenerlo en el selector actual con una etiqueta visual claramente diferenciada como excepción técnica, y autoriza documentar esta excepción técnica en `PRD.md`?**

---

### Hallazgo 3 — Visibilidad de `HU-09` (Reclamos y Logística Inversa) en menús principales

* **Evidencia verificada:**
  * `docs/pm/PRIORIZACION-HUs.md` §5 (Clasificación MoSCoW aprobada por el PO el 01/11/2026) ubica a **`HU-09` en *Won't have (este release)***: *"Reclamos y logística inversa: post-venta/borde; se difiere a release posterior"*.
  * No obstante, `HU-09` ya fue implementada y mergeada en el repositorio: existen las rutas `/reclamos`, `/reclamos/nuevo`, `/backoffice/reclamos` y la sección `InspeccionCampo` dentro de `/despacho` (`frontend/src/App.tsx`).
* **Impacto en UX y alcance:** Afecta directamente los menús de `StorefrontLayout` (`"Mis reclamos"`), `BackofficeLayout` (`"Reclamos"`), la vista móvil del motorizado (`/despacho`) y la decisión de ejecutar o posponer la **Fase 4**.
* **Opciones para decisión del PO:**
  * **Opción A — Respetar MoSCoW (`Won't have`) mediante feature flag:** Ocultar las entradas de navegación `"Mis reclamos"`, `"Reclamos"` y la sección `InspeccionCampo` tras un flag de configuración (ej. `VITE_ENABLE_RECLAMOS=false` por defecto en el lanzamiento inicial), preservando las rutas y tests existentes intactos, y activar el módulo tras completar la Fase 4 en un release posterior.
  * **Opción B — Promover formalmente `HU-09` al release actual:** Dado que el código funcional ya está construido y verificado, reclasificar `HU-09` en `PRIORIZACION-HUs.md` (de *Won't have* a *Could/Should* del lanzamiento completo), exponer sus entradas en `StorefrontLayout` y `BackofficeLayout`, y ejecutar la Fase 4 antes del go-live.
* **Recomendación PM:** **Opción A** si el objetivo es salir cuanto antes al mercado con el camino crítico de ventas (`Fases 0–3`) sin asumir soporte operativo inmediato de logística inversa digital; **Opción B** solo si Botica la Luz ya tiene listo el protocolo operativo en campo de los motorizados para los 3 intentos de cambio físico y desea lanzar las 11 HUs juntas.
* **Pregunta exacta para el Product Owner (PA-HALLAZGO-03):**
  > **Dado que `HU-09` (Reclamos) ya tiene código funcional en el repo pero figura como *Won't have (este release)* en `PRIORIZACION-HUs.md`, ¿desea (A) ocultarla en los menús detrás de un feature flag (`VITE_ENABLE_RECLAMOS=false`) y diferir su activación/rediseño a un release posterior (Fase 4), o (B) promoverla formalmente a este release y exponerla en la navegación?**

---

### Hallazgo 4 — Mensaje de correo duplicado en `/registro` (`HU-01` CA-5 vs seguridad anti-enumeración)

* **Evidencia verificada:**
  * `HUs/HU-01-autoregistro-y-autenticacion-cliente.md` CA-5 establece: *"Si el correo ya se encuentra registrado previamente en el sistema, se rechaza la creación de una cuenta duplicada y se orienta al usuario hacia el inicio de sesión o al flujo de recuperación de contraseña."*
  * En contraste, `CONTRATO-HU-01.md` (L55, basado en `ADR-0017 §Protección contra enumeración`) especifica que ante un correo duplicado el backend responde **`HTTP 200` con exactamente el mismo JSON y tiempo de respuesta** que el camino feliz (`"Si el correo ingresado es válido, recibirás un enlace de activación en tu buzón."`).
  * `SECURITY-REPORT.md` (L43) destaca explícitamente esta defensa contra enumeración/timing como una de las principales fortalezas de seguridad del sistema (relevante bajo `RNF-02` y la Ley de Protección de Datos Personales — LPDP Perú, al tratarse de clientes de una botica/salud).
* **Impacto en UX y alcance:** Define qué muestra la pantalla `HU-01-S2` (`/registro`) cuando un cliente intenta registrarse con un correo ya existente, y si `HU-01` CA-5 debe alinearse con `ADR-0017`.
* **Opciones para decisión del PO:**
  * **Opción A — Solución híbrida segura (Anti-enumeración + orientación neutra):** Mantener intacto el comportamiento `HTTP 200` neutro y tiempo constante de `ADR-0017` en backend, y mostrar en la pantalla de confirmación de `/registro` — **para todos los envíos, sin revelar si el correo existe o no** — un texto de ayuda permanente con enlaces claros: *"Si ya tenías una cuenta con este correo, puedes **Iniciar sesión** o **Recuperar tu contraseña**."* Alinear la redacción de `HU-01` CA-5 con `ADR-0017`.
  * **Opción B — Error explícito de correo duplicado (`HTTP 409`):** Cambiar el contrato y backend de `HU-01` para informar abiertamente que el correo ya está registrado y redirigir a login/recuperación. *(Implica relajar `ADR-0017` y permitir enumeración de correos de pacientes/clientes de la botica.)*
* **Recomendación PM:** **Opción A (fuertemente recomendada).** Protege la privacidad de clientes de salud bajo LPDP (`RNF-02`), conserva intacto el backend y la seguridad ya validada en `SECURITY-REPORT.md`, y aun así ofrece orientación clara al cliente confundido sin revelar si un correo existe en la base de datos.
* **Pregunta exacta para el Product Owner (PA-HALLAZGO-04):**
  > **En el autoregistro (`/registro`), ¿aprueba (A) mantener la respuesta neutra anti-enumeración de `ADR-0017` complementada con un enlace permanente y neutro hacia "Iniciar sesión / Recuperar contraseña" (actualizando la redacción de `HU-01` CA-5), o (B) exigir un rechazo visible explícito de correo duplicado sacrificando la protección anti-enumeración?**

---

### 3.5 Aclaraciones menores adicionales detectadas en los wireframes UX (sin asumir decisiones)

Durante la revisión de `docs/ux/wireframes/HU-01..HU-11.md` se detectaron 2 puntos menores adicionales que también requieren confirmación simple del PO para evitar suposiciones:

1. **`PA-UX-01` — Modal `Validación asistida` OCR (`HU-06`):** Hoy, ante baja legibilidad OCR, el sistema abre un modal pidiendo ingresar manualmente un `producto_id` numérico.
   * **Pregunta exacta:** *¿Confirma evolucionar el modal de validación asistida OCR a un **selector buscable por nombre de medicamento** (Propuesta §3.2 `#4`, recomendada por PM), o prefiere descartar la corrección manual y simplemente pedir al cliente que suba una foto más legible?*
2. **`PA-UX-02` — Coexistencia de badges `stock < 6` y `"Precios bajos"` (`HU-03`):** `PRD.md` `RF-02.2` usa la conjunción *"o"* (*"alerta visual si quedan menos de 6 unidades en stock o la etiqueta de 'Precios bajos'"*), mientras el código y el wireframe permiten mostrar **ambos badges simultáneamente** sin colisión.
   * **Pregunta exacta:** *Cuando un producto tiene stock bajo (`< 6`) y además tiene activa la etiqueta manual `"Precios bajos"`, ¿confirma que **ambos badges deben mostrarse simultáneamente** (recomendado por PM para no ocultar urgencia de stock ni la promoción comercial), o deben ser mutuamente excluyentes?*

> **Nota de visibilidad para el PO (fuera del rediseño UX):** `SECURITY-REPORT.md` (hallazgo `S-11`, L301-308) dejó abierta una decisión de producto sobre definir límites de reserva de stock para usuarios autenticados (hoy solo los clientes `guest` tienen tope de 10 productos / 15 unidades por IP). No bloquea las fases de rediseño UX, pero conviene agendarla en el backlog de producto antes de pasar a producción real.

---

## 4. Borrador de Plan por Fases (Fase 0 a Fase 4) y Propuesta de Tickets Jira `KAN`

### 4.1 Secuencia de gobernanza antes de construir

Siguiendo la secuencia definida por el usuario y las reglas de `AGENTS.md`:

```text
[1. PM — ESTA EVALUACIÓN]
        │
        ▼
[2. GATE HUMANO #1 (Product Owner)]
  Aprueba §3.1, §3.2, los 4 Hallazgos (§3) y el borrador de plan/tickets
        │
        ▼
[3. ARCH — EVALUACIÓN TÉCNICA]
  Decide stack de estilos (CSS Modules vs Tailwind), íconos (lucide-react vs SVG),
  fuentes self-hosted LAN/IIS, virtualización dinámica (measureElement), gráficos SVG
  y contratos backend/API de los ítems §3.2 aprobados (+ eventual ajuste RBAC/flag)
        │
        ▼
[4. GATE HUMANO #2 + CREACIÓN DE TICKETS EN JIRA KAN]
  Se crean los tickets aprobados en estado "Por hacer" (AGENTS.md Regla de estados)
  y se actualiza PRD.md / PRIORIZACION-HUs.md solo si las decisiones del PO lo requieren
        │
        ▼
[5. CONSTRUCCIÓN POR FASES (LEAD → TESTER + DEV → VEREDICTO → PR)]
  Cada ticket pasa a "En curso" SOLO con contrato aprobado y rama activa
```

### 4.2 Plan de ejecución por fases (Fase 0 a Fase 4)

Alineado a `docs/ux/INDICE-UX.md` §2 y al camino crítico de `docs/pm/PRIORIZACION-HUs.md` (`HU-01 → HU-03 → HU-04 → HU-05 → HU-07 → HU-08`):

| Fase | Nombre y prioridad MoSCoW | Alcance funcional y rutas | Propuestas §3.1 / §3.2 incluidas (si PO aprueba) | Dependencia | Criterio de salida (DoD de fase) |
|---|---|---|---|---|---|
| **Fase 0** | **Fundación Visual, Design System y App Shells** *(Habilitador P0)* | Tokens CSS WCAG AA (`DESIGN-SYSTEM.md`), fuentes self-hosted LAN/IIS, primitivas UI (`Button`, `Badge`, `AlertBanner`, `Input`, `Card`, `ModalDialog`), `StorefrontLayout` (con contador carrito global y drawer móvil `375px`) y `BackofficeLayout` (filtrado estricto por RBAC) preservando las 22 rutas | Ninguna de §3.2 (fundación UI pura); incorpora decisión de Hallazgo #1 (menú RBAC) y Hallazgo #3 (feature flag `HU-09` si aplica) | Decisión PO + ADR/decisión técnica ARCH | Suite completa `frontend/tests/` en verde sin regresiones; contraste WCAG AA validado; cero dependencias a CDN externo (LAN/IIS). |
| **Fase 1** | **Camino Crítico de Venta — Storefront Must** *(P0 / Must)* | `HU-01` (`/`, `/registro`, `/activar`, `/login`), `HU-03` (`/catalogo` con virtualización dinámica), `HU-04` (`/catalogo/productos/:id`), `HU-05` (`/carrito`), `HU-07` (`/checkout` modo enfocado, `/pedidos/:numero`) | **§3.1:** ítems `#1` (HU-01), `#2`, `#4`, `#5`, `#6`, `#8`.<br>**§3.2:** `#1` (redirección por rol), `#3` (CTA unificado preservando `PA-06`), `#5` (mensaje diferenciado `429`).<br>**Hallazgo #4:** orientación neutra en `/registro`. | Fase 0 en `Completado` | Flujo completo catálogo → detalle → carrito → checkout Stripe Sandbox → confirmación validado en `375px` y `1440px`; tests backend/frontend en verde; cobertura >= 85% en auth/pagos si hay cambios backend. |
| **Fase 2** | **Seguridad de Cuenta y Diferenciador OCR — Storefront Should** *(P1 / Should)* | `HU-02` (`/recuperar`, `/restablecer` en **Auth Aislado** sin navegación de tienda) y `HU-06` (`/receta` + bloque `Leer receta` en `/carrito`) | **§3.1:** ítems `#1` (HU-02), `#3`, `#7`.<br>**§3.2:** `#4` (selector buscable en modal `Validación asistida`, sujeto a `PA-UX-01`). | Fase 1 en `Completado` | Aislamiento estricto verificado en `/restablecer` (`HU-02` CA-3); flujo OCR respeta `PA-03` (sin inserción parcial); subida móvil usable en `375px`. |
| **Fase 3** | **Operación Logística y Backoffice — Must + Could** *(P2/P3)* | **Must:** `HU-08` (`/backoffice/despacho`, `/despacho` mobile-first motorizado).<br>**Could:** `HU-10` (`/backoffice/inventario`, `ProductoForm`) y `HU-11` (`/backoffice/reportes` CQRS + `/salud`). | **§3.1:** ítems `#9`, `#11`, `#12` (barras SVG/CSS puro).<br>**§3.2:** `#6` (dropdowns motorizados/zonas + responsable en historial).<br>**Hallazgo #1 y #2:** RBAC final y tratamiento visual de `incidencia_stock`. | Fase 1 en `Completado` *(puede correr en paralelo o tras Fase 2 según capacidad; `HU-08` es prioritaria por ser Must)* | Motorizado opera cómodo con una mano en `375px`; tablas legibles en `1440px`; reportes estrictamente CQRS solo lectura; SAST y tests en verde. |
| **Fase 4** | **Post-venta y Reclamos — Condicional Won't** *(P3 / Won't este release)* | `HU-09` (`/reclamos`, `/reclamos/nuevo`, `InspeccionCampo` en `/despacho`, `/backoffice/reclamos`) | **§3.1:** ítem `#10` (previews, lightbox, barra `Intento X/3`).<br>**§3.2:** `#7` (nombre comercial de producto y lista de reclamos en campo). | Aprobación explícita de activación (Hallazgo #3) + Fase 3 | Cero botones/menciones de reembolso (`RF-04.2`); resaltado claro de `escalado_supervision`; activación controlada del feature flag. |

### 4.3 Propuesta de Tickets para Jira `KAN` (SOLO BORRADOR — NO CREADOS AÚN)

> **Regla operativa (`AGENTS.md` — Regla de estados):**
> - Ningún ticket se crea en Jira hasta la aprobación explícita del Product Owner y la revisión técnica de ARCH.
> - Todos los tickets aprobados nacen en estado **`Por hacer`** (evidencia: documento de alcance/diseño sin contrato de construcción aprobado ni rama activa).
> - Un ticket solo pasa a **`En curso`** cuando tiene `contratos/CONTRATO-<ID>.md` en estado `Aprobado` en gate humano y rama de trabajo con commits activos (`isDraft: true` **no** cuenta como `En curso`).
> - Para pasar a **`En revisión`** exige entrega `TESTER` + `DEV`, `VEREDICTO` en verde, cobertura >= 85% en seguridad/usuarios/pagos (§7), SAST limpio (§10) y PR `OPEN` con `isDraft: false`.
> - Para pasar a **`Completado`** exige PR `MERGED` en `main` + cierre documental `[LEAD]`.

#### Épica propuesta
* **`[BORRADOR-EPIC-UX]` Rediseño UX Profesional Responsive (Web App `375px` / `1440px`) — Botica la Luz**
  * **Tipo:** Epic · **Estado inicial al crear:** `Por hacer` · **Prioridad:** High
  * **Objetivo:** Implementar el Design System clínico, los 2 App Shells (`StorefrontLayout` / `BackofficeLayout`) y el rediseño de pantallas de `docs/ux/` preservando las 22 rutas y contratos vigentes.

#### Tickets hijos propuestos (borrador)

| ID Borrador | Tipo | Título propuesto para Jira `KAN` | Fase | Prioridad | Impacto en contrato/backend | Dependencias | Estado inicial |
|---|---|---|---|---|---|---|---|
| **UX-T00** | Task *(Arquitectura)* | Evaluación técnica ARCH y decisiones de stack frontend/contratos para rediseño UX (`INDICE-UX.md` §5 y §3.2) | Pre-Fase 0 | P0 / Highest | Define ADRs/contratos base (CSS, íconos, fuentes LAN, `measureElement`, APIs §3.2) | Gate PO sobre este documento | `Por hacer` |
| **UX-T01** | Story / Task | **Fase 0:** Fundación Design System, tokens WCAG AA, fuentes self-hosted y App Shells (`StorefrontLayout` + `BackofficeLayout` RBAC) | Fase 0 | P0 / Highest | Solo Frontend (preserva 22 rutas y landmarks ARIA; agrega flag `HU-09` si PO elige Opción A en Hallazgo #3) | `UX-T00` | `Por hacer` |
| **UX-T02** | Story | **Fase 1A:** Rediseño Storefront Auth (`HU-01`: `/`, `/registro`, `/activar`, `/login`) + redirección por rol y ayuda neutra anti-enumeración | Fase 1 | P0 / Highest | Frontend + ajuste de test `Login.test.tsx` (§3.2 `#1` + Hallazgo #4) | `UX-T01` | `Por hacer` |
| **UX-T03** | Story | **Fase 1B:** Rediseño Catálogo Fuzzy Search (`HU-03` con `measureElement`) y Detalle de Producto (`HU-04`) | Fase 1 | P0 / Highest | Solo Frontend (mejoras UI §3.1 `#4` y `#5`; sin cambio backend) | `UX-T01` | `Por hacer` |
| **UX-T04** | Story | **Fase 1C:** Rediseño Carrito (`HU-05` con CTA unificado respetando `PA-06`) y Checkout Stripe/Confirmación (`HU-07` con manejo `429`) | Fase 1 | P0 / Highest | Frontend + ajuste contrato UI/tests `Carrito.test.tsx` y `Checkout.test.tsx` (§3.2 `#3` y `#5`; sin romper `PA-06`/`RF-03.6`) | `UX-T03` | `Por hacer` |
| **UX-T05** | Story | **Fase 2A:** Rediseño Recuperación de Contraseña (`HU-02`: `/recuperar` y `/restablecer` en Auth Aislado) | Fase 2 | P1 / High | Solo Frontend (mejoras UI §3.1 `#1`, `#3`; sin endpoint nuevo) | `UX-T02` | `Por hacer` |
| **UX-T06** | Story | **Fase 2B:** Rediseño Automatización OCR (`HU-06`: `/receta` y bloque en `/carrito`) + selector buscable en `Validación asistida` | Fase 2 | P1 / High | Frontend + consumo búsqueda catálogo / ajuste `Receta.test.tsx` (§3.2 `#4`, sujeto a `PA-UX-01` y `PA-03`) | `UX-T04` | `Por hacer` |
| **UX-T07** | Story | **Fase 3A (Must):** Rediseño Despacho Logístico (`HU-08`: `/backoffice/despacho` y `/despacho` móvil) + dropdowns motorizados/zonas, responsable en historial y manejo `incidencia_stock` | Fase 3 | P1 / High | **Backend + Frontend** (nuevo endpoint listado motorizados, DTO historial con responsable, ajuste eventual RBAC según Hallazgo #1 y tratamiento Hallazgo #2) | `UX-T01`, `UX-T04` | `Por hacer` |
| **UX-T08** | Story | **Fase 3B (Could):** Rediseño Backoffice Inventario (`HU-10`) y Reportería CQRS (`HU-11` + `/salud` con barras SVG/CSS puro) | Fase 3 | P2 / Medium | Solo Frontend (mejoras UI §3.1 `#11` y `#12`; mantiene CQRS solo lectura) | `UX-T01`, `UX-T07` *(o paralelo)* | `Por hacer` |
| **UX-T09** *(Condicional)* | Story | **Fase 4 (Won't / Post-venta):** Rediseño Reclamos y Logística Inversa (`HU-09`) + nombre comercial en DTO y lista seleccionable en `InspeccionCampo` | Fase 4 | P3 / Low | **Backend + Frontend** (ampliación DTO `ReclamoListado`, lista asignados motorizado y activación feature flag) | Aprobación explícita de activación (Hallazgo #3) + `UX-T07` | `Por hacer` *(crear solo si se aprueba Fase 4)* |

*(Nota: Los 4 ítems diferidos de §3.2 — `HU-02` pre-validación de token, `HU-10` edición de stock en `ProductoForm`/motivo y `HU-11` recurrencia de quiebres — quedan fuera de este lote de tickets; solo se registrarían en backlog futuro si el PO solicita crearlos expresamente.)*

---

## 5. Checklist Consolidado de Decisiones para el Product Owner (Gate Humano #1)

Para desbloquear el pase a **ARCH** y posteriormente la creación de tickets en Jira `KAN`, el Product Owner solo necesita responder estos **7 puntos concretos**:

1. **Mejoras UI puras (§3.1):** ¿Aprueba los 11 grupos de Fases 1–3 (y diferir `HU-09` a Fase 4)? *(Recomendación PM: Sí.)*
2. **Propuestas con impacto en contrato/backend (§3.2):** ¿Aprueba la selección **5 entran ahora** (`HU-01`, `HU-05`, `HU-06`, `HU-07`, `HU-08`) y **4 se difieren** (`HU-02`, `HU-09` a Fase 4, `HU-10`, `HU-11`)? *(Recomendación PM: Sí.)*
3. **Hallazgo #1 (RBAC `supervisor`):** ¿Opción A (`supervisor` solo Reportes en MVP) u Opción B (`supervisor` también en Despacho y Reclamos)? *(Recomendación PM: Opción A, o B solo si existe el puesto diferenciado en operación.)*
4. **Hallazgo #2 (`incidencia_stock`):** ¿Opción A (sección/pestaña separada de Excepciones técnicas) u Opción B (mantener en selector con etiqueta diferenciada de excepción técnica) + autorizar nota de alineación en `PRD.md`? *(Recomendación PM: Opción B por menor riesgo de regresión, o A por mayor pureza de los 4 estados, siempre documentando la excepción en PRD.)*
5. **Hallazgo #3 (Visibilidad `HU-09`):** ¿Opción A (feature flag `VITE_ENABLE_RECLAMOS=false` respetando *Won't have* hasta Fase 4) u Opción B (promover `HU-09` al release actual)? *(Recomendación PM: Opción A.)*
6. **Hallazgo #4 (`/registro` duplicado):** ¿Opción A (respuesta neutra anti-enumeración `ADR-0017` + enlace permanente neutro a login/recuperar y alinear `HU-01` CA-5) u Opción B (rechazo explícito `409`)? *(Recomendación PM: Opción A.)*
7. **Aclaraciones menores (`PA-UX-01` y `PA-UX-02`) y plan de tickets:** ¿Confirma selector buscable por nombre en modal OCR (`HU-06`), coexistencia simultánea de badges `stock < 6` y `"Precios bajos"` (`HU-03`), y el borrador de plan Fase 0–4 + tickets Jira `KAN` para continuar con **ARCH**?

---

## 6. Checklist de Calidad (`PLAYBOOK-PM.md`)

- [x] Se leyeron todos los insumos obligatorios completos (`docs/ux/INDICE-UX.md`, `docs/ux/ARQUITECTURA-NAVEGACION.md`, `PRD.md` v1.8, `docs/pm/PRIORIZACION-HUs.md`, `AGENTS.md`) y se cruzaron contra las HUs, contratos y reporte de seguridad antes de redactar.
- [x] Ninguna decisión de negocio abierta fue asumida en silencio: los 4 hallazgos de §4 y los 2 puntos menores de wireframes están formulados como preguntas exactas con opciones y recomendación explícita.
- [x] Ninguna mejora adicional de UX (§3.1 o §3.2) se incorporó al `PRD.md` ni al alcance aprobado sin pasar por gate humano.
- [x] Se respetaron estrictamente las exclusiones del `PRD.md` §3.2 y las restricciones del encargo: no se modificó código (`frontend/`, `backend/`), no se editó `PRD.md` ni se crearon tickets en Jira `KAN`.
- [x] El entregable quedó guardado como archivo Markdown en `docs/pm/EVALUACION-UX-ALCANCE.md`, listo para gate del Product Owner y pase a **ARCH**.
