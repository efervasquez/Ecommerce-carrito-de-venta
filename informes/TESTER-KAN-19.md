# Informe de Entrega — TESTER (KAN-19 / UX-T01 — Paso 1: Caracterización)

**Unidad:** `KAN-19` (`UX-T01`) — Fase 0: Fundación Design System, tokens WCAG AA, fuentes self-hosted y App Shells (`StorefrontLayout` + `BackofficeLayout` RBAC)  
**Etapa:** Paso 1 de 2 — Pruebas de caracterización antes del DEV (`DP-3` aprobada)  
**Documento base:** `contratos/CONTRATO-KAN-19.md` (v1.0, Aprobado 2026-12-13)  
**Tipo de tarea:** Refactor (UI / Fundación)  
**Rama:** `feat/kan-19-fase0-design-system-shells`  
**Autor:** Agente TESTER  

---

## 1. Fotografía base del "antes" (`Comportamiento que no cambia`)

Pruebas de caracterización escritas en `frontend/tests/Kan19Caracterizacion.test.tsx` (12 tests) ejecutadas contra el código actual **previo** a la intervención del DEV, complementando la línea base de 17 archivos / 68 tests existentes.

| Caso del contrato (`Comportamiento que no cambia`) | Archivo y prueba | Resultado (antes del DEV) | Notas / Comportamiento fotografiado |
|---|---|---|---|
| 22 rutas registradas en `App.tsx` sin renombrar paths | `Kan19Caracterizacion.test.tsx` › `1. Presencia de las 22 rutas exactas en App.tsx...` › `declara exactamente las 22 rutas del contrato sin renombrar paths` | **PASS** | Verifica las 22 rutas exactas (`/`, `/catalogo`, `/catalogo/productos/:id`, `/carrito`, `/receta`, `/checkout`, `/pedidos/:numero`, `/reclamos`, `/reclamos/nuevo`, `/registro`, `/activar`, `/login`, `/recuperar`, `/restablecer`, `/backoffice/despacho`, `/despacho`, `/backoffice/inventario`, `/backoffice/inventario/nuevo`, `/backoffice/inventario/:id/editar`, `/backoffice/reclamos`, `/backoffice/reportes`, `/salud`) soportando rutas planas y anidadas en `<Route>`. |
| Parámetros dinámicos exactos (`:id`, `:numero`) | `Kan19Caracterizacion.test.tsx` › `1. Presencia de las 22 rutas exactas en App.tsx...` › `preserva los nombres exactos de parámetros dinámicos (:id y :numero)` | **PASS** | Confirma literalmente `/catalogo/productos/:id`, `/pedidos/:numero` y `/backoffice/inventario/:id/editar`. |
| Suite completa de pruebas frontend (`17` archivos / `68` tests) | `cd frontend && npm test` (los 17 archivos existentes) | **PASS** | Línea base verificada antes y junto a caracterización: `17/17` archivos existentes (`68/68` tests) en verde. |
| Montaje aislado de páginas sin Shell padre | Suite existente (`frontend/tests/*.test.tsx`, 17 archivos) | **PASS** | Todas las pantallas se montan aisladas con `<MemoryRouter>` y pasan sus aserciones ARIA, textos y mocks. |
| Firma pública de `useAuthStore` (estructura) | `Kan19Caracterizacion.test.tsx` › `2. Firma pública de useAuthStore` › `expone accessToken, usuario, setSession y clearSession` | **PASS** | Verifica `useAuthStore.getState()` con `accessToken`, `usuario`, `setSession` y `clearSession`. |
| Firma pública de `useAuthStore` (`setSession`) | `Kan19Caracterizacion.test.tsx` › `2. Firma pública de useAuthStore` › `setSession persiste access_token en localStorage y actualiza accessToken y usuario` | **PASS** | Se conserva persistencia en `localStorage` (`access_token`) hasta remediación `S-13`. |
| Firma pública de `useAuthStore` (`clearSession`) | `Kan19Caracterizacion.test.tsx` › `2. Firma pública de useAuthStore` › `clearSession elimina access_token de localStorage y limpia accessToken y usuario` | **PASS** | Elimina `access_token` de `localStorage` y deja `accessToken: null` y `usuario: null`. |
| Exportaciones de `services/auth.ts` | `Kan19Caracterizacion.test.tsx` › `3. Firma pública y manejo de ApiError en services/auth.ts` › `exporta solicitarRegistro, activarCuenta, login, solicitarRecuperacion, restablecerContrasena y ApiError` | **PASS** | Confirma las 5 funciones, la clase `ApiError` y compatibilidad de `UsuarioPublico`. |
| Rutas `/auth/*` y manejo de `ApiError` en `services/auth.ts` | `Kan19Caracterizacion.test.tsx` › `3. Firma pública y manejo de ApiError en services/auth.ts` › `mantiene las rutas /auth/* y devuelve respuesta en camino feliz y lanza ApiError ante error HTTP` | **PASS** | Verifica llamadas a `/auth/registro`, `/auth/activar`, `/auth/login`, `/auth/recuperar`, `/auth/restablecer`, retorno `200 OK` en `login` y rechazo con `ApiError` (`status: 401`, mensaje preservado). |
| Aislamiento estricto de `/restablecer` (`HU-02` CA-3) — formulario activo | `Kan19Caracterizacion.test.tsx` › `4. Aislamiento estricto de /restablecer (HU-02 CA-3)` › `renderiza el formulario en /restablecer sin <nav> ni enlaces hacia la tienda` | **PASS** | Renderiza `<App />` en `/restablecer?token=...`: muestra `password`, `confirm_password`, `"Actualizar contraseña"`, sin `<nav>` ni enlaces a `/`, `/catalogo`, `/carrito`, `/receta`, `/registro`, `/login`. |
| Aislamiento estricto de `/restablecer` (`HU-02` CA-3) — token inválido | `Kan19Caracterizacion.test.tsx` › `4. Aislamiento estricto de /restablecer (HU-02 CA-3)` › `ante token inválido bloquea el formulario y ofrece "Solicitar nuevo enlace" hacia /recuperar sin enlaces a la tienda` | **PASS** | Ante `400`, oculta el formulario, muestra enlace `"Solicitar nuevo enlace"` → `/recuperar`, sin `<nav>` ni enlaces hacia la tienda. |
| Flujo `/despacho` para motorizado (`HU-08`) | `frontend/tests/Despacho.test.tsx` (4 tests) | **PASS** | Pendientes FIFO, `Auto-asignar`, `Mis pedidos`, transiciones `En camino`/`Entregado` y error `409` verificados en la corrida completa. |
| Acceso directo a `/salud` sin autenticación | `Kan19Caracterizacion.test.tsx` › `5. Acceso directo a /salud sin autenticación` › `muestra estado global, MySQL, RabbitMQ y botón "Actualizar Estado" sin bloquear con 403` | **PASS** | Renderiza `<App />` en `/salud` como `guest`: consulta `/api/v1/health`, muestra estado global, `MySQL`, `RabbitMQ` y botón `"Actualizar Estado"`, sin `403` ni `"Acceso restringido"` (se conserva comportamiento actual). |
| Único script externo en `frontend/index.html` | `Kan19Caracterizacion.test.tsx` › `6. frontend/index.html — Stripe como único script externo...` › `conserva exactamente https://js.stripe.com/v3/ como único script externo` | **PASS** | Confirma exactamente 1 `<script src>` externo: `https://js.stripe.com/v3/`. |
| Cero CDNs de fuentes/íconos en `frontend/index.html` | `Kan19Caracterizacion.test.tsx` › `6. frontend/index.html — Stripe como único script externo...` › `no contiene enlaces externos ni CDNs de fuentes, íconos o placeholders` | **PASS** | Confirma `0` `<link href>` externos y ausencia de `fonts.googleapis.com`, `fonts.gstatic.com`, `cdn.jsdelivr.net`, `unpkg.com`, `cdnjs.cloudflare.com`, `fontawesome` y `placehold.co`. |

---

## 2. Cómo se corren las pruebas

Suite completa (17 archivos existentes + caracterización `KAN-19`):

```powershell
cd frontend
npm test
```

Solo caracterización `KAN-19`:

```powershell
cd frontend
npx vitest run tests/Kan19Caracterizacion.test.tsx
```

---

## 3. Evidencia de ejecución en verde (antes del DEV)

```text
> frontend@0.1.0 test
> vitest run --maxWorkers=2


 RUN  v5.1.2 C:/Temp2/Ecommerce-carrito-de-venta/frontend

 ✓ tests/Carrito.test.tsx (5 tests) 671ms
   ✓ HU-05 /carrito — ofertas, cantidades y totales (3)
     ✓ muestra ofertas primero y productos regulares después 319ms
 ✓ tests/DetalleProducto.test.tsx (6 tests) 549ms
 ✓ tests/Despacho.test.tsx (4 tests) 662ms
 ✓ tests/Receta.test.tsx (5 tests) 11121ms
   ✓ HU-06 Lectura de receta (OCR) (5)
     ✓ sube el archivo, sondea el job y en completado vuelve al carrito 1633ms
     ✓ requiere_validacion abre la validación asistida 3083ms
     ✓ sin_stock muestra la alerta con el faltante sin redirigir 3078ms
     ✓ error muestra el mensaje de reintento 3065ms
 ✓ tests/Checkout.test.tsx (4 tests) 1008ms
   ✓ HU-07 /checkout — pago con Stripe Elements (4)
     ✓ pago exitoso: Procesando pago... y confirmación con número BL y monto 593ms
 ✓ tests/BackofficeDespacho.test.tsx (4 tests) 697ms
   ✓ HU-08 /backoffice/despacho — buzón y asignación (4)
     ✓ muestra el buzón agrupado por zona con los pedidos registrados 301ms
 ✓ tests/Catalogo.test.tsx (7 tests) 732ms
 ✓ tests/ReportesBackoffice.test.tsx (4 tests) 696ms
 ✓ tests/Login.test.tsx (3 tests) 525ms
   ✓ HU-01 /login — contrato CONTRATO-HU-01.md v1 (3)
     ✓ renderiza inputs email/password y boton "Iniciar sesion" 349ms
 ✓ tests/Restablecer.test.tsx (3 tests) 354ms
 ✓ tests/InventarioContingencia.test.tsx (5 tests) 953ms
 ✓ tests/Registro.test.tsx (3 tests) 301ms
 ✓ tests/Activacion.test.tsx (3 tests) 357ms
 ✓ tests/Reclamos.test.tsx (5 tests) 642ms
   ✓ HU-09 formulario /reclamos/nuevo — registro con evidencias (2)
     ✓ precarga el pedido y exige selector de producto, motivo y las dos evidencias 302ms
 ✓ tests/Recuperar.test.tsx (2 tests) 265ms
 ✓ tests/HU02Login.test.tsx (1 test) 255ms
 ✓ tests/Kan19Caracterizacion.test.tsx (12 tests) 437ms
 ✓ tests/HealthStatus.test.tsx (4 tests) 215ms

 Test Files  18 passed (18)
      Tests  80 passed (80)
   Start at  22:01:57
   Duration  40.74s (environment 50%, tests 29%, import 20%, worker 1%, transform 1%)
```

---

## 4. `NO VERIFICADO` y alcance diferido al Paso 2

- **Casos `NO VERIFICADO` en Paso 1:** Ninguno. Todos los casos de *Comportamiento que no cambia* del contrato `v1.0` quedaron cubiertos y verificados en verde contra el código actual.
- **Paso 2 (`DP-3`):** No se escribieron aún pruebas del *Comportamiento nuevo observable (Fundación Fase 0)* (tokens CSS, 8 primitivas UI + `PRODUCT_PLACEHOLDER_URL`, `StorefrontLayout`, `BackofficeLayout` RBAC, `VITE_ENABLE_RECLAMOS`, hidratación `GET /api/v1/auth/me`, `React.lazy` + `<Suspense>` y cero `<main>` anidados); irán en `frontend/tests/Kan19Fase0.test.tsx` durante el Paso 2 en paralelo con el DEV.

---

## 5. Alcance respetado

- Solo se crearon/editaron rutas asignadas a `TESTER` según `AGENTS.md` y `CONTRATO-KAN-19.md`:
  - `frontend/tests/Kan19Caracterizacion.test.tsx`
  - `informes/TESTER-KAN-19.md`
- No se tocó `frontend/src/**`, `backend/**`, `SECURITY-REPORT.md` ni ningún archivo fuera de ruta.
- No se realizó `push` ni `merge`.
