# Proyecto: Plataforma E-commerce - Botica la Luz

| Información General | Detalle |
| :--- | :--- |
| **Fecha de Creación** | 27 de Septiembre de 2026 |
| **Última Actualización** | 18 de Diciembre de 2026 (Gobernanza Security Pass S-03/S-11 — Cierre PA-13 + RF-03.7, v1.10) |
| **Estado** | Aprobado / Listo para HUs (`CC-01` v1.1 incorporado — 0 puntos abiertos) |
| **Autores** | Product Manager / Solutions Architect |
| **Público Objetivo** | Clientes recurrentes y nuevos de Botica la Luz y personal operativo del Backoffice |

---

## 1. Control de Versiones

* **v1.0 (27/09/2026):** Definición inicial del alcance del MVP, supuestos, criterios de éxito, automatización de recetas mediante OCR, flujos de devolución y logística de distribución propia.
* **v1.1 (04/10/2026):** Incorporación del módulo de autoregistro de clientes, lógica de persistencia de sesión vinculada al carrito, definición de pasarela de pruebas (Stripe Test), reglas del motor OCR, flujo detallado del buzón de despacho por estados y formalización de la matriz de reportería del Backoffice.
* **v1.2 (08/10/2026):** Actualización completa de flujos de negocio. Incorporación de recuperación de contraseñas por correo, lógica OCR síncrona con carrito/stock, marcas informativas en productos (ofertas, receta, precios bajos), buscador de scroll infinito sin paginación, vista de detalle extendida del producto, sección de ofertas en el carrito, reestructuración estricta del flujo físico de reclamos (límite de 3 intentos en campo), sin reembolsos, y adición del módulo de gestión manual de stock para contingencias ERP. Definición del RNF PA-07 (Concurrencia).
* **v1.3 (14/10/2026):** Revisión de consistencia. Reenumeración de RNF (PA-07 → RNF-01), adición de RF-06 (Pasarela de pagos) y RF-07 (Ciclo logístico), armonización de la disponibilidad con el KPI (99.5%), armonización de la redacción del límite de reintentos en RF-04.3 y formalización de la sección de Puntos Abiertos.
* **v1.4 (15/10/2026):** Actualización de seguridad derivada de la revisión adversarial. En RF-01.1 y Sección 3.1, se reemplaza el despacho de contraseñas provisionales en texto plano por el envío de enlaces seguros de activación de un solo uso con definición autónoma de contraseña por parte del cliente (ADR 0017).
* **v1.5 (31/10/2026):** Revisión de consistencia PRD ↔ HUs. Se corrige el Supuesto 3 de la Sección 7 (eliminada la referencia a "contraseñas provisionales", alineada a v1.4). Se incorpora a la Vista de Detalle del Producto (Sección 3.1) y a RF-02.3 el botón "Agregar al carrito" y un selector de cantidad.
* **v1.6 (31/10/2026):** Resolución formal de Puntos Abiertos (PA-01 a PA-05) por el Product Owner / Negocio: se define la reserva de stock a 24 horas con liberación automática por timeout/expiración (PA-01); se establece la asignación manual para la etiqueta "Precios bajos" (PA-02); se descarta la funcionalidad de inserción parcial ante stock mixto en OCR, suspendiendo la inserción completa si falta cualquier medicamento de la receta (PA-03); se formaliza el flujo de reclamos como sub-flujo posterior manual tras la entrega sin alterar los 4 estados base del pedido (PA-04); y se incorpora formalmente al alcance la Matriz de Reportería del Backoffice con la creación de RF-08 (PA-05).
* **v1.7 (31/10/2026):** Decisión de negocio sobre la reserva de stock por tipo de sesión (derivada de la revisión de ADR 0016 anti-abuso). Se define que el cliente **invitado (guest)** reserva stock únicamente al llegar al checkout, mientras que el cliente **autenticado** reserva al agregar al carrito; ambos con vigencia de 24 horas y liberación automática (PA-06).
* **v1.8 (31/10/2026):** Aprobación de los parámetros anti-abuso de reserva propuestos en el ADR 0016. Se fijan límites de cara al cliente (3 unidades por SKU, 10 productos por carrito guest) y controles técnicos (rate limit de 1 req/s con burst 5 al agregar al carrito, 3 inicios de checkout por minuto por IP, techo de 1 checkout guest activo con reservas o máximo 15 unidades reservadas por IP). Se formaliza mediante RF-03.6 y PA-07.
* **v1.9 (14/12/2026):** Incorporación integral del Control de Cambio **`CC-01` (`v1.1 — Cerrado / Aprobado`, `HU-12: Gestión de Usuarios y Roles RBAC`)** con cierre de `PA-08`, `PA-09` y `PA-10` (**0 puntos abiertos**). Se separan oficialmente los 6 actores/perfiles del sistema (`cliente`, `admin`, `supervisor`, `farmaceutico`, `operador`, `motorizado`), habilitando a `farmaceutico` (Despacho, Reclamos y Reportes) y `operador` (Inventario incluida etiqueta `PA-02`, Reclamos y Reportes), ambos sin `/salud` ni `/backoffice/usuarios` (`PA-10`); se añade **`RF-09`** (acceso exclusivo `admin` con anti-lockout, perfiles predefinidos sin CRUD dinámico, alta exclusiva de staff con contraseña inicial DP-2 y cambio obligatorio en el 1.er login, listado de staff y clientes con baja lógica, edición de rol restringida únicamente entre perfiles de staff manteniendo `cliente` inmutable `PA-08`, revocación inmediata en BD `S-05`, auditoría en logs JSON + `creado_por`/`actualizado_en` y seed *bootstrap* no destructivo `S-08`); se actualiza **`RF-01`** (`RF-01.1` y `RF-01.3`) con consentimiento informado LPDP obligatorio en `/registro` persistido en `usuarios.consentimiento_datos_en` sin bloquear cuentas históricas; se prioriza `HU-12` como **`P0 / Must have`** para go-live real (`PA-09`); y se actualizan exclusiones (§3.2), `RNF-02` y criterios operativos/seguridad (§8).
* **v1.10 (18/12/2026):** Cierre del Punto Abierto **PA-13** (Gobernanza del Security Pass): IP real (confianza en `X-Forwarded-For` solo desde proxy de confianza con último salto, `ADR-0019` §6) y topes de reserva de usuario autenticado (**RF-03.7**: 10 SKUs / 30 unidades por carrito, 3 u/SKU, una reserva activa por cuenta, sin exigir inicio de pago; límite por email/dominio diferido a monitoreo post-lanzamiento).

---

## 2. Introducción, Problema y Objetivos

### 2.1 Problema Comercial
Botica la Luz procesa todas sus ventas de medicamentos e insumos de manera presencial o mediante interacciones manuales por llamadas y WhatsApp. Este modelo limita la atención al horario comercial físico, genera cuellos de botella operativos y provoca pérdidas de ventas debido al tiempo de espera en la respuesta de los canales digitales actuales.

### 2.2 Objetivos Estratégicos
* Digitalizar la experiencia del cliente mediante un carrito de compras interactivo con atención automatizada 24/7.
* Reducir la fricción y el tiempo de atención, permitiendo que el usuario autogestione la búsqueda de existencias y sus compras sin depender de asistencia telefónica o presencial.
* Gobernar de forma centralizada, segura y conforme a la LPDP las cuentas del personal interno de la botica y sus perfiles operativos (RBAC), garantizando segregación de funciones y revocación inmediata de privilegios (`CC-01`).

---

## 3. Alcance del Proyecto (Scope)

### 3.1 Lo que INCLUYE (MVP)

* **Módulo de Autoregistro, Autenticación y Recuperación (Clientes):**
  * Permite al cliente realizar un auto-registro ingresando su correo electrónico y **confirmando explícitamente su consentimiento informado de uso de información personal (LPDP)** mediante una casilla obligatoria (sin pre-marcar) con texto estándar de Botica la Luz; la aceptación se persiste en `usuarios.consentimiento_datos_en` (UTC) sin bloquear cuentas históricas y preservando la protección anti-enumeración (`CC-01`, `DUDA-10`). El sistema genera y despacha un enlace seguro de activación de un solo uso para que el cliente configure su propia contraseña de acceso de manera privada y protegida.
  * Control de sesión activa para mantener al cliente reconocido en la web.
  * **Recuperación de Contraseña (`HU-02`, sin cambios en `CC-01`):** Si el cliente olvida sus credenciales, el módulo dispondrá de una opción de recuperación desde `/login`. El sistema enviará una notificación por correo electrónico con un enlace de acceso directo que redirigirá al usuario a un formulario obligatorio de cambio de contraseña para restablecer su ingreso.

* **Catálogo Digital y Buscador Avanzado (Fuzzy Search):**
  * Búsqueda difusa (*Fuzzy Search*) tolerante a errores ortográficos o de tipeo (ej. mapear *"camiaa"* a *"camisa"*).
  * **Diseño de Interfaz sin Paginación:** Los productos se mostrarán en una lista continua de arriba a abajo (scroll infinito).
  * **Campos obligatorios en Tarjeta de Producto (Lista):** Cada ítem en el buscador debe mostrar: foto, nombre, componentes (principios activos), precio regular, descuentos por oferta (si aplica), una alerta visual si quedan menos de 6 unidades en stock o la etiqueta de "Precios bajos" (asignada manualmente por el operador), y un botón directo de "Agregar al carrito".

* **Vista de Detalle del Producto:**
  * Al hacer clic sobre cualquier producto de la lista, el sistema abrirá una página dedicada que contendrá: foto del producto, componentes, precio, indicador de si requiere receta médica, detalle del producto, presentación (empaque/ml/mg), métodos de entrega disponibles (Delivery o Retiro en la misma botica), contraindicaciones, precauciones/advertencias, reacciones adversas, y un botón de "Agregar al carrito" con selector de cantidad.

* **Reglas de Negocio y Atributos del Producto:**
  * **Venta restringida:** Cada producto de la botica contará con un flag/marca lógica que indique si "Necesita receta para la venta". Si no tiene activada esta marca, se considerará un producto de venta libre.
  * **Atributos comerciales:** Campos específicos para registrar si el producto está en oferta (con el valor porcentual correspondiente) y si cuenta con la etiqueta de "Precios bajos". La activación de la etiqueta "Precios bajos" es de carácter manual y se asigna directamente a cada producto por el operador (`operador` / `admin`) en el catálogo/Backoffice (`PA-02`, `PA-10`).

* **Carrito de Compras con Persistencia e Interfaz Orientada a Ofertas:**
  * Selección y reserva de productos ligada a la sesión del cliente con una vigencia máxima de 24 horas. Tras 24 horas de inactividad o expiración sin concretar la compra, el sistema libera automáticamente el stock reservado devolviéndolo al inventario disponible (PA-01).
  * **Regla de reserva por tipo de sesión:** el cliente **invitado (guest)** reserva stock únicamente al iniciar el checkout, mientras que el cliente **autenticado** reserva en el momento de agregar al carrito; ambos con TTL de 24 horas y liberación automática (PA-06).
  * **Parámetros anti-abuso de reserva (ADR 0016):** límite de **3 unidades por SKU** por carrito y **10 productos por carrito guest**; rate limit de **1 req/s con burst 5** al agregar al carrito; **3 inicios de checkout por minuto por IP**; techo de **1 checkout guest activo con reservas (o máximo 15 unidades reservadas) por IP** (PA-07).
  * **Sección Prioritaria:** Al ingresar a la vista del carrito de compras, la interfaz desplegará de forma obligatoria y en la parte superior todos los productos agregados que cuenten con ofertas activas.

* **Módulo OCR Automatizado para Recetas Médicas:**
  * Opción explícita "Leer receta" para que el cliente adjunte una foto o PDF del documento médico.
  * El sistema procesará el documento mediante OCR para determinar qué componente o marca de medicamento está solicitando el médico, cruzándolo de inmediato con la cantidad solicitada en la receta y el stock disponible.
  * **Flujo Automatizado Exitoso:** Una vez encontrados todos los medicamentos prescritos en la receta con existencias completas, el sistema los añadirá de forma automática y mostrará directamente el carrito de compras al cliente para que continúe el pago.
  * **Alertas de Quiebre y Descarte de Inserción Parcial:** En caso de que la botica no cuente con alguna medicina extraída por el OCR (o exista disponibilidad parcial con stock mixto), el sistema descartará la inserción parcial automática, suspenderá el ingreso de toda la receta al carrito y lanzará una alerta explícita indicando qué medicamentos no tienen stock disponible para que el cliente tome una decisión informada (PA-03).

* **Buzón de Despacho Logístico (Gestión de Pedidos):**
  * Centralización de órdenes confirmadas, consolidación de rutas por cercanía geográfica de zona y asignación a motorizados por orden de llegada o auto-asignación manual, operado por `farmaceutico` y `admin` (y ejecución en campo por `motorizado`).
  * Ciclo de vida del pedido controlado por 4 estados obligatorios: *Registrado*, *Preparando producto*, *En camino* y *Entregado*.

* **Flujo de Reclamaciones por Mal Estado e Inmodificabilidad Transaccional:**
  * **Logística Inversa en Campo y Gestión en Backoffice:** Ante un reclamo aprobado por producto en mal estado, la botica preparará un nuevo medicamento y lo enviará con un motorizado propio. El panel de reclamos en Backoffice (`/backoffice/reclamos`) es accesible para `admin`, `farmaceutico` y `operador` (`PA-10`).
  * **Sub-flujo Posterior Manual:** Los reclamos por mal estado se gestionan como un sub-flujo operativo posterior, independiente y manual tras la entrega física del pedido. No alteran los 4 estados base de la orden (`Registrado`, `Preparando producto`, `En camino`, `Entregado`); una vez que el pedido pasa a estado *Entregado*, cualquier reclamo de cambio físico en campo se coordina mediante este procedimiento manual (PA-04).
  * **Validación en la entrega:** El motorizado exigirá físicamente al cliente el comprobante de pago original y verificará que el producto devuelto pertenezca efectivamente a "Botica la Luz" y se encuentre en mal estado. Solo tras cumplir esto entregará el nuevo artículo.
  * **Límite de Reintentos de Reclamo:** Si el nuevo producto entregado por el motorizado también presenta fallas o mal estado en el momento de la inspección física en campo, este paso se podrá repetir hasta un número máximo de 3 intentos adicionales.
  * **Política estricta de No Reembolso:** Todos los reclamos por mal estado se resolverán exclusivamente mediante cambio físico del producto. No existen reembolsos de dinero bajo ningún supuesto. Si el cliente manifiesta que se equivocó al realizar la compra, no habrá devolución de dinero ni cambios.

* **Módulo de Contingencia y Gestión Manual de Stock:**
  * Panel interno exclusivo (`operador` y `admin`) para el registro manual de nuevos productos o la actualización inmediata de existencias (stock).
  * Este módulo actuará como mecanismo de tolerancia a fallos en caso de que la integración en línea con el ERP central sufra algún problema de conectividad. Permitirá registrar y modificar todos y cada uno de los campos de datos del producto descritos en este PRD (fotos, componentes, precios, marcas de receta, ofertas, contraindicaciones, etc.).

* **Pasarela de Pagos Integrada:**
  * Integración con Stripe en Modo Test (Sandbox) para el entorno MVP.

* **Módulo de Reportería del Backoffice:**
  * Panel de control y reportería (`/backoffice/reportes`) para `admin`, `supervisor`, `farmaceutico` y `operador` (`PA-05`, `PA-10`) con indicadores clave de ventas, consolidado de pedidos por estado, reporte de productos de mayor rotación y alertas de quiebre de stock para reabastecimiento oportuno.

* **Módulo de Gestión Administrativa de Usuarios y Roles (RBAC) — `CC-01` (`HU-12`):**
  * **Acceso exclusivo `admin` y anti-lockout:** Opción administrativa en Backoffice (`/backoffice/usuarios`) visible y accesible únicamente para usuarios con rol `admin` (`require_admin` en backend), bloqueando que un `admin` pueda suspenderse o quitarse el rol `admin` a sí mismo y garantizando siempre al menos un (`≥ 1`) `admin` activo (`DUDA-07`).
  * **Perfiles predefinidos del sistema:** Consulta informativa de los perfiles oficiales predefinidos y sus módulos habilitados (`admin`, `supervisor`, `farmaceutico`, `operador`, `motorizado`, `cliente`), sin CRUD dinámico de roles/permisos en BD en esta versión (`DUDA-01 = A`, `DUDA-02`, `PA-10`).
  * **Listado integral (Staff y Clientes) con minimización LPDP:** Tabla paginada/filtrable con búsqueda por correo y filtros por perfil/rol y estado que incluye tanto cuentas de staff como de clientes registrados, conservando los campos mínimos de negocio (`email`, `rol`, `estado`, `creado_en`) más las columnas técnicas/LPDP (`consentimiento_datos_en`, `debe_cambiar_password`, `token_version`, `creado_por`, `actualizado_en`) (`DUDA-05 = A`, `DUDA-07`).
  * **Alta administrativa exclusiva para staff con cambio obligatorio de contraseña en el 1.er login:** Creación exclusivamente de cuentas de staff (`admin`, `supervisor`, `farmaceutico`, `operador`, `motorizado`; `cliente` excluido), con contraseña inicial asignada por el `admin` cumpliendo política **DP-2** (`bcrypt`), naciendo en estado `activo` con `debe_cambiar_password = true` y forzando cambio de contraseña en pantalla aislada (`/cambiar-contrasena`) antes de habilitar endpoints operativos (`DUDA-03 = B`).
  * **Mantenimiento de cuentas y baja lógica:** Edición de perfil/rol restringida **únicamente entre los 5 perfiles de staff** respetando anti-lockout — manteniendo el rol **`cliente` inmutable** (sin promoción a staff ni degradación de staff a `cliente`; sobre cuentas `cliente` solo consulta, suspensión/reactivación y soporte de credenciales, `PA-08`) —, suspensión y reactivación mediante baja lógica (sin eliminación física), reenvío de enlace de activación (`pendiente_activacion`) y disparo de recuperación de contraseña por correo (`activo`) (`DUDA-04`).
  * **Revocación inmediata (`S-05`), auditoría ligera y seed no destructivo (`S-08`):** Revalidación de estado `activo`, rol vigente y `token_version` contra MySQL en cada petición protegida (`DUDA-06 = A`); logs JSON estructurados con `correlation_id` (sin credenciales/tokens) y metadatos `creado_por`/`actualizado_en` (`DUDA-08 = A`); y conversión del seed inicial a modo *bootstrap* no destructivo (`DUDA-09 = A`).

### 3.2 Lo que NO INCLUYE (Fuera de Alcance)
* **Aplicación Móvil Nativa:** Operación exclusiva como Web App Responsive.
* **Consultas Médicas Online / Telemedicina.**
* **Devolución de dinero en efectivo o extornos:** Cláusula cerrada de cero reembolsos por error de cliente o insatisfacción.
* **Inserción parcial automática de recetas OCR con stock mixto:** Descartada la inserción parcial si falta stock de algún fármaco (PA-03).
* **Alta administrativa de clientes ni conversión de rol hacia/desde `cliente` (`CC-01`, `PA-08`):** El módulo administrativo crea únicamente cuentas del staff de la botica y el rol `cliente` es inmutable (no se promueve un `cliente` a staff ni se degrada un staff a `cliente`); los clientes se autoregistran y recuperan su contraseña de manera autónoma desde `/login` y `/registro` (`HU-01` / `HU-02`).
* **CRUD dinámico de roles y permisos granulares en BD (`CC-01`, `DUDA-01 = A`):** Esta versión opera exclusivamente sobre perfiles predefinidos del sistema; la creación/edición dinámica de roles y matrices configurables queda diferida a versiones futuras.
* **Tabla o vista UI dedicada de historial de auditoría de usuarios (`auditoria_usuarios`) (`CC-01`, `DUDA-08 = A`):** En esta versión la trazabilidad se cubre con logs JSON estructurados (`correlation_id`) y metadatos `creado_por` / `actualizado_en` en `usuarios`.
* **Campos personales adicionales en la entidad de usuario (`nombre_completo`, `telefono`, `documento`) (`CC-01`, `DUDA-05 = A`):** Por minimización LPDP (`ADR-0015`), en esta versión no se agregan campos personales adicionales al usuario.
* **Eliminación física de cuentas de usuario (`CC-01`, `DUDA-04`):** Toda desactivación opera mediante baja lógica (`suspendido`) para preservar integridad histórica de pedidos, despachos y reclamos.
* **Integración con directorios corporativos externos (`LDAP` / `Active Directory` / `SSO SAML-OIDC`) (`CC-01`):** Fuera de alcance en esta iteración.

---

## 4. Personas y Actores del Sistema

Con el Control de Cambio `CC-01` (`v1.1`, `DUDA-02` y `PA-08`/`PA-10`), los actores del sistema corresponden a los **6 perfiles predefinidos oficiales**:

* **Cliente Final (`cliente`):** Usuario externo que se autoregistra de forma autónoma aceptando el consentimiento informado LPDP (`/registro`), recupera su contraseña vía correo (`/login`), busca productos en la lista continua, adjunta recetas para compra directa automatizada por OCR, visualiza ofertas prioritarias en el carrito y recibe reposiciones bajo las reglas del motorizado. Su cuenta es visible en el listado administrativo del `admin` con **rol inmutable** (`PA-08`, únicamente consulta, suspensión/reactivación y soporte de credenciales), y nunca se crea desde el Backoffice.
* **Administrador (`admin`):** Perfil de staff con acceso integral al Backoffice y **acceso exclusivo** al módulo de Gestión de Usuarios y Perfiles (`/backoffice/usuarios`, bajo protección anti-lockout), además de Despacho (`/backoffice/despacho`), Inventario (`/backoffice/inventario`), Reclamos (`/backoffice/reclamos`), Reportes (`/backoffice/reportes`) y Estado del sistema (`/salud`).
* **Supervisor (`supervisor`):** Perfil de staff enfocado en supervisión comercial y operativa mediante el módulo de Reportería y Métricas del Backoffice (`/backoffice/reportes`) y Estado del sistema (`/salud`).
* **Farmacéutico (`farmaceutico`):** Perfil de staff separado responsable del **despacho de medicinas, reclamos y reportes** (`CC-01`, `DUDA-02`, `PA-10`): opera el Buzón de despacho (`/backoffice/despacho`, auditoría farmacéutica de recetas y control del ciclo de despacho), el Panel de reclamos (`/backoffice/reclamos`) y la Reportería (`/backoffice/reportes`). Sin acceso a Inventario (`/backoffice/inventario`), Gestión de Usuarios (`/backoffice/usuarios`) ni Estado del sistema (`/salud`).
* **Operador de Inventario (`operador`):** Perfil de staff separado responsable del **inventario/stocks, reclamos y reportes** (`CC-01`, `DUDA-02`, `PA-10`): opera el módulo de contingencia manual (`/backoffice/inventario`, alta/edición de productos, etiqueta manual `"Precios bajos"` de `PA-02` y validación/ajuste manual de stock), el Panel de reclamos (`/backoffice/reclamos`) y la Reportería (`/backoffice/reportes`). Sin acceso a Despacho (`/backoffice/despacho`), Gestión de Usuarios (`/backoffice/usuarios`) ni Estado del sistema (`/salud`).
* **Motorizado (`motorizado`):** Repartidor propio y enlace logístico de campo que opera la Hoja de ruta de entregas (`/despacho`) y ejecuta la inspección en campo de reclamos (`HU-08`, `HU-09`), con facultad técnica y administrativa de validar comprobantes, verificar el origen del producto dañado, autorizar el cambio físico directo e iterar hasta un máximo de 3 intentos en caso de persistencia de fallos.

---

## 5. Requerimientos Funcionales

### RF-01: Módulo de Gestión de Usuarios y Accesos (Autoregistro y Recuperación de Clientes)
* **RF-01.1:** El sistema permitirá el autoregistro rápido de clientes (`rol = "cliente"`) ingresando su correo electrónico y confirmando obligatoriamente el consentimiento informado LPDP (`RF-01.3`), enviando un enlace seguro de activación de un solo uso que permitirá al cliente definir su propia contraseña de acceso de manera privada y protegida.
* **RF-01.2:** El sistema dispondrá de un flujo de recuperación de contraseña (`HU-02`, sin cambios) que enviará un correo con un link único. Este link dirigirá a una interfaz donde se solicitará obligatoriamente la nueva contraseña para permitir el reingreso.
* **RF-01.3 (`CC-01` / `DUDA-10`):** En `/registro`, el sistema mostrará una casilla de verificación obligatoria (sin pre-marcar) con texto estándar de autorización de uso de información personal de Botica la Luz (incluyendo su visualización y gestión administrativa por personal autorizado conforme a LPDP). El backend (`POST /api/v1/auth/registro`) exigirá `acepta_tratamiento_datos: true` (devolviendo `422` si es `false` o ausente, manteniendo la protección anti-enumeración una vez validado el formulario) y persistirá la fecha/hora UTC en `usuarios.consentimiento_datos_en`. Las cuentas históricas previas (`consentimiento_datos_en = NULL`) no serán bloqueadas retroactivamente.

### RF-02: Catálogo y Experiencia de Usuario (UI/UX)
* **RF-02.1:** El motor de búsqueda implementará *Fuzzy Search* (búsqueda difusa) y renderizará los resultados de arriba a abajo en una sola lista sin paginación (scroll infinito).
* **RF-02.2:** La tarjeta del producto en la lista presentará de forma obligatoria: foto, nombre, componentes, precio, porcentaje de descuento por oferta (si aplica), alerta de stock bajo (< 6 unidades) o etiqueta de "Precios bajos" (asignada manualmente al producto), y el botón "Agregar al carrito".
* **RF-02.3:** Al hacer clic en un ítem, el sistema cargará una página detallada que incluirá: foto, componentes, precio, flag de receta requerida, detalle, presentación, métodos de entrega (delivery/retiro), contraindicaciones, precauciones/advertencias, reacciones adversas, y un botón "Agregar al carrito" con selector de cantidad.

### RF-03: Automatización OCR y Carrito de Compras
* **RF-03.1:** Al adjuntar una receta médica, el sistema extraerá mediante OCR los componentes/marcas y cantidades prescritas, consultará las existencias locales y, si todo está disponible, insertará los ítems y redirigirá directamente al usuario a la vista del carrito.
* **RF-03.2:** Si falta algún medicamento detectado por el OCR en el inventario (disponibilidad parcial o total ausencia), el sistema descartará la inserción parcial automática, detendrá la incorporación de la receta al carrito y mostrará una alerta explícita detallando la ausencia de stock de los productos afectados.
* **RF-03.3:** El sistema ordenará la interfaz del carrito de compras colocando todos los productos que tengan ofertas activas en la sección superior inicial de la pantalla.
* **RF-03.4:** El carrito mantendrá la reserva de inventario vinculada a la sesión por un lapso de 24 horas; al transcurrir dicho tiempo sin formalizar el pago, el sistema liberará automáticamente la reserva devolviendo las existencias al catálogo.
* **RF-03.5:** La reserva de stock se regirá por el tipo de sesión: el cliente **invitado (guest)** reservará únicamente al iniciar el checkout, mientras que el cliente **autenticado** reservará al agregar productos al carrito; en ambos casos la reserva expira y se libera automáticamente a las 24 horas (PA-06).
* **RF-03.6:** El sistema aplicará límites anti-abuso de reserva: máximo **3 unidades por SKU** por carrito y **10 productos por carrito guest**; limitará la adición al carrito a **1 req/s con burst 5**; limitará el inicio de checkout a **3 por minuto por IP**; y permitirá un techo de **1 checkout guest activo con reservas (o máximo 15 unidades reservadas) por IP** (PA-07).
* **RF-03.7:** El sistema aplicará topes anti-abuso al carrito de usuarios **autenticados**: máximo **10 productos (SKUs) distintos** y **30 unidades totales** por carrito, conservando el máximo de **3 unidades por SKU**; solo existirá **una sola reserva activa por cuenta**; la reserva **no exigirá inicio de pago** para nacer (rigen únicamente los topes y el TTL de 24 h de `RF-03.4`/`RF-03.5`); el límite de cuentas por email/dominio queda **diferido a monitoreo post-lanzamiento** (PA-13).

### RF-04: Logística Inversa y Gestión de Reclamos
* **RF-04.1:** El sistema permitirá registrar reclamos por mal estado obligando a adjuntar la foto del producto dañado y el comprobante. Esto disparará la orden de despacho de un motorizado con un producto de reemplazo. El seguimiento administrativo en Backoffice (`/backoffice/reclamos`) estará habilitado para `admin`, `farmaceutico` y `operador` (`PA-10`).
* **RF-04.2:** El sistema bloqueará cualquier opción de reembolso o devolución de dinero, tanto en la interfaz del cliente como en la del administrador.
* **RF-04.3:** El sistema permitirá registrar hasta un máximo de 3 intentos adicionales secuenciales de cambio en campo administrados por la hoja de ruta del motorizado antes de marcar la incidencia como escalada o cerrada.
* **RF-04.4:** El flujo de reclamos opera como un sub-flujo posterior manual e independiente una vez que la orden alcanza el estado `Entregado`, sin crear estados adicionales en el ciclo de vida del pedido.

### RF-05: Módulo de Stock Manual (Contingencia)
* **RF-05.1:** El Backoffice dispondrá de un módulo de inventario manual e independiente (`operador` y `admin`) que permitirá dar de alta nuevos productos y actualizar la cantidad de stock de forma directa.
* **RF-05.2:** El módulo manual permitirá la edición total de la estructura de datos del producto descrita en este PRD (precios, ofertas, etiqueta manual de "Precios bajos", descripciones clínicas, requisitos de receta) para mitigar pérdidas de conexión con las APIs del ERP principal.

### RF-06: Pasarela de Pagos Integrada
* **RF-06.1:** El sistema integrará una pasarela de pagos mediante Stripe operando en Modo Test (Sandbox) para el entorno MVP.

### RF-07: Buzón de Despacho Logístico (Gestión de Pedidos)
* **RF-07.1:** El sistema centralizará las órdenes confirmadas (`farmaceutico` y `admin`) y consolidará las rutas de despacho por cercanía geográfica de zona.
* **RF-07.2:** El sistema asignará los pedidos a motorizados por orden de llegada o mediante auto-asignación manual.
* **RF-07.3:** El ciclo de vida del pedido estará controlado por 4 estados obligatorios: `Registrado`, `Preparando producto`, `En camino` y `Entregado`.

### RF-08: Reportería y Métricas del Backoffice
* **RF-08.1:** El sistema dispondrá de un panel de reportería para el Backoffice (`admin`, `supervisor`, `farmaceutico` y `operador`, `PA-10`) que permitirá visualizar reportes consolidados de ventas y facturación en rangos de fechas seleccionables.
* **RF-08.2:** El panel presentará el balance de pedidos distribuidos por cada uno de los estados del ciclo de vida (`Registrado`, `Preparando producto`, `En camino`, `Entregado`).
* **RF-08.3:** El sistema generará reportes de inventario crítico, identificando productos con stock bajo (< 6 unidades), medicamentos con quiebres recurrentes y productos de mayor rotación comercial.

### RF-09: Gestión Administrativa de Usuarios y Roles (RBAC) — `CC-01` (`HU-12`)
* **RF-09.1 (Acceso exclusivo `admin` y consulta integral):** El sistema expondrá en el Backoffice un módulo de Gestión de Usuarios y Perfiles (`/backoffice/usuarios` y endpoints `/api/v1/backoffice/usuarios` y `/api/v1/backoffice/perfiles`) visible y accesible **exclusivamente para el perfil `admin`** (`require_admin`: `401` sin token/inválido, `403` para cualquier otro rol). Permitirá listar, buscar por correo electrónico y filtrar por perfil/rol y estado tanto a usuarios del staff como a cuentas `cliente`, mostrando los campos de negocio vigentes (`email`, `rol`, `estado`, `creado_en`).
* **RF-09.2 (Catálogo oficial de perfiles predefinidos y separación operativa):** El sistema proveerá una vista/consulta informativa de los perfiles predefinidos (`admin`, `supervisor`, `farmaceutico`, `operador`, `motorizado`, `cliente`) y sus módulos habilitados, sin CRUD dinámico de roles/permisos en esta versión (`DUDA-01 = A`). Asimismo habilitará el acceso operativo de `farmaceutico` a Despacho (`/backoffice/despacho`), Reclamos (`/backoffice/reclamos`) y Reportes (`/backoffice/reportes`), y de `operador` a Inventario (`/backoffice/inventario`), Reclamos (`/backoffice/reclamos`) y Reportes (`/backoffice/reportes`), manteniendo ambos perfiles sin acceso a `/salud` ni `/backoffice/usuarios` (`DUDA-02`, `PA-10`).
* **RF-09.3 (Alta administrativa exclusiva para staff):** Permitirá al `admin` crear nuevos usuarios asignando exclusivamente un perfil del staff (`admin`, `supervisor`, `farmaceutico`, `operador`, `motorizado`), excluyendo el rol `cliente` en frontend y rechazándolo en backend (`422`/`400`), validando formato y unicidad de correo (`409 Conflict`) y exigiendo una contraseña inicial conforme a política **DP-2** (mínimo 8 caracteres, 1 mayúscula, 1 minúscula y 1 dígito) almacenada con hash `bcrypt`.
* **RF-09.4 (Cambio obligatorio de contraseña en el 1.er inicio de sesión):** Toda cuenta de staff creada por el `admin` nacerá en `estado = "activo"` con `debe_cambiar_password = true`. Al iniciar sesión por primera vez, el sistema exigirá obligatoriamente definir una nueva contraseña propia (DP-2 y distinta a la inicial) en una pantalla aislada (`/cambiar-contrasena` → `POST /api/v1/auth/cambiar-contrasena`), pasando `debe_cambiar_password` a `false` e incrementando `token_version`. Mientras el flag siga activo, el backend bloqueará con `403` el acceso a los endpoints operativos del Backoffice (`DUDA-03 = B`).
* **RF-09.5 (Mantenimiento, inmutabilidad de `cliente`, baja lógica y soporte de credenciales):** Permitirá al `admin` editar el perfil/rol **únicamente entre los 5 perfiles de staff** respetando la regla anti-lockout — manteniendo el rol **`cliente` inmutable** (sin promoción de `cliente` a staff ni degradación de staff a `cliente`, `PA-08`) —, suspender y reactivar cuentas mediante **baja lógica** sin borrado físico, reenviar el enlace de activación a cuentas en `pendiente_activacion` y disparar el restablecimiento de contraseña por correo para cuentas en `activo` (`DUDA-04`).
* **RF-09.6 (Protección anti-lockout):** El sistema impedirá que un `admin` pueda suspenderse a sí mismo o quitarse el rol `admin` en su propia sesión activa, y garantizará en todo momento al menos un (`≥ 1`) usuario `admin` activo en la plataforma (`DUDA-07`).
* **RF-09.7 (Revocación inmediata de privilegios — `S-05`):** Las dependencias de autorización RBAC revalidarán contra MySQL (estado `activo`, rol vigente y `token_version`) en cada petición protegida, haciendo que cualquier suspensión, cambio de rol o cambio obligatorio de contraseña surta efecto inmediato (`DUDA-06 = A`).
* **RF-09.8 (Auditoría ligera):** Toda operación administrativa de usuarios generará logs estructurados en JSON con `correlation_id` sin exponer contraseñas, hashes ni tokens, y persistirá `creado_por` y `actualizado_en` en `usuarios` (`DUDA-08 = A`).
* **RF-09.9 (Seed inicial *bootstrap* no destructivo — `S-08`):** El mecanismo de inicialización (`seed.py`) operará en modo *bootstrap* no destructivo, insertando la cuenta inicial únicamente si no existe previamente y sin sobrescribir rol, estado ni contraseña de usuarios gestionados desde el Backoffice (`DUDA-09 = A`).

---

## 6. Requerimientos No Funcionales

### RNF-01: Rendimiento y Concurrencia de la Plataforma
* **Métrica de Carga Concurrente:** El sistema deberá garantizar un rendimiento óptimo y estable con una carga sostenida de hasta 250 clientes conectados de forma simultánea, realizando operaciones críticas en paralelo como solicitudes de pedidos, búsquedas difusas en el catálogo o la carga y procesamiento de recetas médicas mediante el motor OCR.
* **Tiempo de Respuesta:** Bajo la máxima carga concurrente estipulada (250 usuarios), el tiempo de respuesta del servidor para búsquedas y procesamiento de carritos no deberá exceder los 2.5 segundos.

### RNF-02: Seguridad y Privacidad de Datos
* **Cifrado y LPDP:** Implementación de cifrado SSL/TLS para la transferencia de datos y cumplimiento estricto con la Ley de Protección de Datos Personales (LPDP) de Perú al procesar recetas médicas, cuentas de usuario e historiales de compra, aplicando minimización de datos (`ADR-0015`) y persistencia auditable del consentimiento informado en el autoregistro (`usuarios.consentimiento_datos_en`, `CC-01`).
* **Gobierno de Identidades, RBAC y Calidad de Seguridad (`CC-01` / `AGENTS.md §6, §7, §8`):** Validación estricta de payloads con `Pydantic` (backend) y `Zod` (frontend), política de contraseñas seguras **DP-2** con hash `bcrypt`, revocación inmediata de privilegios contra MySQL (`S-05`), seed *bootstrap* no destructivo (`S-08`), logs estructurados en JSON con `correlation_id` prohibiendo el registro de credenciales/tokens, y cobertura mínima de pruebas automatizadas **≥ 85%** en el backend de seguridad y usuarios.

### RNF-03: Disponibilidad (Uptime)
* **Operación Continua:** Disponibilidad de la plataforma web 24/7 para el autoregistro, búsqueda y pasarela transaccional, con un objetivo de disponibilidad mínima del 99.5% alineado al KPI de la Sección 8.

---

## 7. Supuestos del Proyecto (Assumptions)

* El ERP de la botica cuenta con la infraestructura para soportar las consultas en línea y decrementos de stock concurrentes.
* El motor OCR mantiene un tiempo de procesamiento base estable para no degradar la experiencia de usuario durante la carga concurrente masiva.
* El canal de mensajería (servidor SMTP) posee la capacidad para despachar inmediatamente enlaces seguros de activación de un solo uso y links de recuperación sin encolamientos. *(Con `CC-01`, el alta administrativa de staff con contraseña inicial no consume cuota diaria SMTP; la cola `email.auth` se usa en autoregistro, reenvío de activación y recuperación de contraseña.)*

---

## 8. Criterios de Éxito (KPIs a los 3 meses y Criterios Operativos/Seguridad)

### KPIs de Negocio (a los 3 meses)
* **Eficiencia Operativa:** Disminución de un 30% en el volumen de atención manual (mensajes de WhatsApp y llamadas) para consultas de stock y cotizaciones.
* **Penetración Digital:** Lograr que al menos el 25% de la facturación global de la botica provenga del canal de ventas web.
* **Estabilidad del Sistema:** Mantener una disponibilidad mínima del 99.5% en la plataforma digital para asegurar la ventana de atención 24/7.

### Criterios de Éxito Operativos y de Seguridad derivados de `CC-01` (`HU-12`)
* **Gobierno Administrativo de Staff (`S-08`):** 100% de las cuentas del personal interno (`admin`, `supervisor`, `farmaceutico`, `operador`, `motorizado`) administrables desde `/backoffice/usuarios` sin intervención directa en BD ni sobrescritura por reinicios del seed.
* **Revocación Inmediata de Privilegios (`S-05`):** 0 minutos de ventana de acceso residual tras suspender una cuenta o cambiar su perfil/rol desde el Backoffice.
* **Cumplimiento LPDP Auditable en Autoregistro (`DUDA-10`):** 100% de los nuevos clientes registrados en `/registro` con consentimiento informado explícito persistido en `usuarios.consentimiento_datos_en`, manteniendo intactas las cuentas históricas.
* **Calidad Verificada de Seguridad (`AGENTS.md §7`):** Cobertura mínima de pruebas automatizadas **≥ 85%** en el backend del módulo de usuarios y seguridad.

---

## 9. Puntos Abiertos (Resueltos — 0 puntos abiertos)

Todos los puntos abiertos identificados en el proyecto (`PA-01` a `PA-10`, más `PA-13`) han sido definidos y cerrados formalmente por el Product Owner / Negocio:

### 9.1 Resueltos el 31/10/2026 (`v1.6`–`v1.8`)

* **PA-01 — Reserva de stock:** **RESUELTO.** La duración de la sesión y reserva de stock queda establecida en **24 horas**. Transcurrido este lapso sin concretar la compra o por inactividad/timeout, el sistema libera automáticamente las unidades reservadas devolviéndolas al stock disponible.
* **PA-02 — Etiqueta "Precios bajos":** **RESUELTO.** La etiqueta es de asignación **manual** en la ficha del producto desde `/backoffice/inventario` bajo responsabilidad de **`operador`** y **`admin`** *(alineado con `PA-10` en `v1.9`)*.
* **PA-03 — OCR con stock mixto:** **RESUELTO.** Se **descarta la funcionalidad de inserción parcial**. Ante una receta con stock mixto (algunos medicamentos disponibles y otros no), el sistema suspende la inserción completa de la receta al carrito y alerta explícitamente al cliente los ítems faltantes para evitar compras incompletas inadvertidas.
* **PA-04 — Reclamos en el ciclo de vida:** **RESUELTO.** Los reclamos por mal estado se gestionan como un **sub-flujo posterior manual** tras la recepción del pedido en estado `Entregado`. No se crean estados adicionales en la máquina de estados de pedidos de la plataforma.
* **PA-05 — Reportería del Backoffice:** **RESUELTO.** Se **incorpora formalmente al alcance** del MVP, formalizado a través del requerimiento funcional **RF-08: Reportería y Métricas del Backoffice**.
* **PA-06 — Reserva de stock por tipo de sesión:** **RESUELTO.** Derivada de la revisión del ADR 0016 (anti-abuso de carrito guest). El cliente **invitado (guest)** reserva stock únicamente al iniciar el checkout, mientras que el cliente **autenticado** reserva al agregar al carrito; ambos con TTL de 24 horas y liberación automática. Se formaliza mediante el requerimiento **RF-03.5**.
* **PA-07 — Parámetros anti-abuso de reserva:** **RESUELTO.** Se aprueban los límites propuestos en el ADR 0016: **3 unidades por SKU** y **10 productos por carrito guest** (límites de cara al cliente); rate limit de **1 req/s con burst 5** al agregar, **3 inicios de checkout por minuto por IP** y techo de **1 checkout guest activo con reservas (o máx. 15 unidades) por IP** (controles técnicos). Se formaliza mediante el requerimiento **RF-03.6**.

### 9.2 Resueltos el 14/12/2026 (`CC-01 v1.1` / `v1.9`)

* **PA-08 — Mutabilidad de rol en cuentas `cliente` al editar desde Backoffice (`HU-12`):** **RESUELTO (14/12/2026).** El cambio de rol en `/backoffice/usuarios` aplica **exclusivamente entre los 5 perfiles de staff** (`admin`, `supervisor`, `farmaceutico`, `operador`, `motorizado`) respetando anti-lockout. El rol **`cliente` es inmutable** (no se puede promover un `cliente` a staff ni degradar un staff a `cliente`; sobre cuentas `cliente` se admite únicamente consulta, suspensión/reactivación y soporte de credenciales). Formalizado en `RF-09.5` y §3.2.
* **PA-09 — Priorización formal (Tier y clasificación MoSCoW) de `HU-12`:** **RESUELTO (14/12/2026).** `HU-12` queda clasificada oficialmente como **`P0 / Must have`** para go-live en producción real (prerrequisito por remediación de `S-05`/`S-08`, roles operativos `farmaceutico`/`operador` y consentimiento LPDP obligatorio en `/registro`). Formalizado en [PRIORIZACION-HUs.md](file:///C:/Temp2/Ecommerce-carrito-de-venta/docs/pm/PRIORIZACION-HUs.md).
* **PA-10 — Acceso de `farmaceutico` y `operador` a módulos del Backoffice y alineación de `PA-02`:** **RESUELTO (14/12/2026).** Tanto **`farmaceutico`** como **`operador`** tienen acceso a **Reportes** (`/backoffice/reportes`) y **Reclamos** (`/backoffice/reclamos`), además de su módulo principal (`farmaceutico` en `/backoffice/despacho`; `operador` en `/backoffice/inventario` incluida la etiqueta manual `"Precios bajos"` de `PA-02`); ambos **sin acceso** a `/salud` ni `/backoffice/usuarios`. Formalizado en §4, `RF-04.1`, `RF-08.1` y `RF-09.2`.

### 9.3 Resuelto el 18/12/2026 (Gobernanza Security Pass — `SECURITY-REPORT.md`)

* **PA-13 — Gobernanza S-03 / S-11 (IP real y topes de reserva):** **RESUELTO (18/12/2026, aprobación humana "recomendado en todos").**
  * **S-03 (IP real):** se confía en `X-Forwarded-For` **solo** cuando el peer es proxy de confianza (loopback/ARR), tomando el **último salto**; si la petición llega directa, el header se ignora. Habilitación de `DynamicIpRestrictions` (W-01) y URL Rewrite con exclusión de `q` (W-06) de `ADR-0019` §6 en **ventana de mantenimiento** (hoy `NO VERIFICADO`). Defensas en código: **techo global de reservas guest** y **límite de intentos por cuenta**.
  * **S-11 (topes de reserva autenticada):** máximo **10 SKUs distintos** y **30 unidades totales** por carrito autenticado (conserva **3 u/SKU**), **una sola reserva activa por cuenta**, **sin exigir inicio de pago** para reservar; límite de cuentas por email/dominio **diferido a monitoreo post-lanzamiento**.
  * Formalizado en **`RF-03.7`**, `ADR-0019` §6 y `ADR-0016`.

---

## 10. Próximo paso

Con **0 puntos abiertos** en `PRD.md` `v1.9`, `CC-01 v1.1` y [EVALUACION-CC-01-HU-12.md](file:///C:/Temp2/Ecommerce-carrito-de-venta/docs/pm/EVALUACION-CC-01-HU-12.md), entrega formal al Agente **BA** (y coordinación subsecuente con **ARCH**, **UX** y **LEAD**):
1. **BA:** Redactar la nueva historia `HUs/HU-12-gestion-usuarios-y-roles-rbac.md` derivada de `RF-09` (`CC-01 v1.1`), incorporando las reglas cerradas de `PA-08`, `PA-09` y `PA-10` (**0 puntos abiertos**).
2. **BA:** Actualizar [HU-01](file:///C:/Temp2/Ecommerce-carrito-de-venta/HUs/HU-01-autoregistro-y-autenticacion-cliente.md) incorporando el consentimiento informado LPDP obligatorio en `/registro` (`RF-01.1` / `RF-01.3`), manteniendo `HU-02` sin cambios.
3. **BA:** Alinear los roles de staff en [HU-08](file:///C:/Temp2/Ecommerce-carrito-de-venta/HUs/HU-08-buzon-despacho-logistico-y-ciclo-vida-pedidos.md) (`farmaceutico` y `admin`), [HU-09](file:///C:/Temp2/Ecommerce-carrito-de-venta/HUs/HU-09-logistica-inversa-reclamos-y-cambio-fisico.md) (`admin`, `farmaceutico` y `operador` en `/backoffice/reclamos`), [HU-10](file:///C:/Temp2/Ecommerce-carrito-de-venta/HUs/HU-10-modulo-contingencia-inventario-y-edicion-manual.md) (`operador` y `admin`) y [HU-11](file:///C:/Temp2/Ecommerce-carrito-de-venta/HUs/HU-11-reporteria-y-metricas-del-backoffice.md) (`admin`, `supervisor`, `farmaceutico` y `operador`), y registrar `HU-12` en `docs/hus/MAPA-JIRA.md`.
4. **ARCH / UX / LEAD:** Actualizar `ADR-0003`, `ADR-0004`, `ADR-0015` y `docs/ux/ARQUITECTURA-NAVEGACION.md` + wireframe `HU-12`, y redactar `contratos/CONTRATO-HU-12.md` para aprobación humana antes de pasar `HU-12` a `En curso`.
