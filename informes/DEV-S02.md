# Informe DEV — Ronda 2 de fixes de seguridad: S-02 (cookie guest firmada)

- **Rol:** DEV · **Ronda:** 2 · **Fix:** S-02 (IDOR en carrito guest)
- **Spec:** `contratos/CONTRATO-S02-cookie-guest-firmada.md` v1 (gate humano APROBADO, 19/12/2026)
- **Rama:** `security/fix-s02` (desde `main`; HEAD del contrato `4d84368`) — commit `c717cf5`
- **Rutas tocadas (solo DEV):**
  - `backend/src/modules/carrito/guest_session.py` (nuevo — firmador)
  - `backend/src/modules/carrito/router.py` (`get_cart_actor`)
  - `backend/src/config.py` (`GUEST_CART_SECRET` + validación)
  - `backend/.env.example`
  - `.github/workflows/ci.yml`
- **Rutas NO tocadas:** `backend/tests/**` (TESTER; ya hay `test_s10_abuso_*` en el árbol, no los toqué),
  lógica de `X-Forwarded-For`/`ip_address` en `get_cart_actor` (S-03), limitador (S-09), cart-merge.

---

## 1. Qué se implementó

### 1.1 Firma/validación de la cookie — `guest_session.py` (nuevo)

- **Mecanismo:** HMAC-SHA256 (`hmac`/`hashlib` de stdlib). **No se añadió `itsdangerous`** ni
  ninguna dependencia (decisión DEV dentro de «fuera del contrato»): reusa el mismo patrón HMAC
  del webhook de Stripe (`pagos/gateway.py`) y respeta `AGENTS.md` §5.
- **Formato del valor de cookie:** `<payload>.<hmac_hex>`; el payload es la clave de sesión
  `guest:<uuid4>`.
- `nueva_guest_session_id()` → `guest:<uuid4>` (espacio de claves separado de `user:<id>`).
- `firmar_guest_session(session_id, secret)` → valor firmado.
- `verificar_guest_session(cookie_value, secret)` → devuelve la clave si es válida, `None` si no.
  **Nunca lanza.** Rechaza (en este orden): vacío/sin separador, prefijo distinto de `guest:` (en
  particular `user:` aunque esté firmado), firma inválida (`hmac.compare_digest`), y uuid no v4.

### 1.2 `get_cart_actor` — `router.py`

- Lee `guest_session_id`, la **valida con `verificar_guest_session`**.
- Si es inválida/ausente: **ignora en silencio, regenera una sesión guest nueva** y responde con
  `Set-Cookie` del valor firmado. **Nunca 400/403** (C3/C4: `200` + carrito guest vacío propio).
- Flags conservados: `HttpOnly`, `SameSite=Lax`, `Secure` solo en producción.
- La lógica de `ip_address`/`X-Forwarded-For` quedó **intacta** (S-03 fuera de alcance).

### 1.3 `GUEST_CART_SECRET` — `config.py`

- `guest_cart_secret: str = Field(default="", alias="GUEST_CART_SECRET")` — **sin default**.
- `model_validator` `validar_guest_cart_secret`: **fail-closed en todos los entornos**, exige
  presencia y `>= GUEST_CART_SECRET_MIN_BYTES` (32 bytes). Consistente con S-01/A7.

### 1.4 `.env.example` y CI

- `.env.example`: `GUEST_CART_SECRET=dev-guest-ejemplo-0123456789abcdef-antes-de-produccion`
  (54 bytes) con instrucciones de generación (`secrets.token_urlsafe(48)`).
- `ci.yml`: `GUEST_CART_SECRET` de pruebas en **los dos pasos que cargan `Settings`** (alembic y
  pytest), igual que `JWT_SECRET`.

---

## 2. Evidencia de verificación (checks manuales, sin pytest)

### Settings fail-closed (GUEST_CART_SECRET)

| Caso | Resultado |
|---|---|
| ausente | excepción ✅ |
| vacío `""` | excepción ✅ |
| 31 bytes | excepción ✅ |
| 32 bytes | arranca ✅ |
| 48 bytes | arranca ✅ |

### Firma/validación (18 checks en total, todos verdes)

- `guest:<uuid4>` generado correctamente; roundtrip firma→verifica devuelve la misma clave y es
  estable entre llamadas.
- Rechazos verificados: firma con secreto distinto, firma manipulada, payload manipulado, cookie
  `user:5` (raw y firmada con el secreto), uuid no v4 (`uuid1`), cookie vacía/`None`/sin separador.

### Capa HTTP (ASGITransport, proceso propio — mismo transporte que usa el TESTER)

| Caso | Resultado |
|---|---|
| C1 sin cookie | `200` + `Set-Cookie: guest_session_id=guest:<uuid>.<hmac>; HttpOnly; SameSite=lax` ✅ |
| C2 cookie válida | `200` y **no** re-emite cookie ✅ |
| C3 cookie `user:5` | `200` + cookie guest nueva (no toca el carrito del usuario) ✅ |
| C4 cookie manipulada | `200` + cookie guest nueva (sin 400/403) ✅ |

Arranque de la app factory: `import src.main` → `15 rutas` (exit 0) con el `.env` actual.

---

## 3. Cómo se prueba a mano

```powershell
cd backend
# Sin GUEST_CART_SECRET -> ValidationError (fail-closed)
Remove-Item Env:GUEST_CART_SECRET -ErrorAction SilentlyContinue
.venv\Scripts\python.exe -c "import src.config; print(src.config.Settings())"   # -> ValidationError

# Con secreto -> arranca
$env:GUEST_CART_SECRET="dev-guest-ejemplo-0123456789abcdef-antes-de-produccion"
.venv\Scripts\python.exe -c "import src.main; print(len(src.main.app.routes))"   # -> 15
```

## 4. Variables de entorno y dependencias

- **Nueva:** `GUEST_CART_SECRET` (obligatoria, ≥32 bytes, sin default, todos los entornos).
- **Migraciones de BD:** ninguna (el `Sesion.id` ya es `String(64)`; `guest:<uuid4>` = 42 chars cabe).
- **Dependencias nuevas:** ninguna (HMAC de stdlib).

## 5. Decisiones DEV (fuera del contrato)

1. HMAC manual en vez de `itsdangerous` (sin dependencia nueva).
2. Formato de cookie `<payload>.<hmac_hex>`; módulo `carrito/guest_session.py`.
3. Validación estricta del uuid (solo `version == 4`).

## 6. Notas para LEAD/TESTER/orquestador

- **`backend/.env` local ya define `GUEST_CART_SECRET`** (64 bytes, aportado por orquestador): sin
  acción pendiente; el `uvicorn` local no se rompe por este fix.
- **El `uvicorn` en 127.0.0.1:8000 sirve código viejo** (su `Set-Cookie` sigue mostrando uuid sin
  firmar). No lo gestiono (no es mi ruta); si lo necesitan para pruebas manuales, reiniciarlo para
  que cargue este fix.
- **Impacto en la suite existente (para TESTER):** tests de carrito que envíen cookie guest con
  uuid plano o `user:` sin firmar verán ahora **regenerarse** la cookie (comportamiento nuevo de
  S-02); los que construyan `Settings` sin `GUEST_CART_SECRET` fallarán (necesitan la variable, ya
  en CI y en `.env`).
