# Priorización y orden de ejecución de HUs — Botica la Luz

**Fecha base:** 31/10/2026  
**Última actualización:** 14/12/2026 (Control de Cambio `CC-01` v1.1 / `PRD.md` v1.9 — cierre de `PA-09`, `HU-12` aprobada como `P0 / Must have`)  
**Decide:** Usuario humano / Product Owner  
**Estado:** Aprobado (`HU-01`–`HU-12` — **0 puntos abiertos**)  
**Contexto:** Todas las HUs (`HU-01`–`HU-12`) están definidas y sin puntos abiertos (`PRD.md` v1.9 / `CC-01` v1.1). Este documento fija el orden de ejecución y la clasificación MoSCoW aprobados por el Product Owner para DEV / TESTER / LEAD.

---

## 1. Decisiones aplicadas

1. **HU-10 (Contingencia) queda como contingencia pura.** El catálogo inicial se carga vía seed/scripts (`AGENTS.md`), por lo que `HU-10` **no** sube a P0 y se programa como mecanismo de resiliencia ante caídas del ERP (P2).
2. **HU-06 (OCR) se adelanta a P1**, aceptando el riesgo técnico (precisión del OCR, procesamiento en worker).
3. **HU-12 (Gestión de Usuarios y Roles RBAC — `CC-01` v1.1, `14/12/2026`, `PA-09` RESUELTO):** Clasificada oficialmente por el Product Owner como **`P0 / Must have`** para go-live en producción real. Habilita el gobierno administrativo de staff (`admin`, `supervisor`, `farmaceutico`, `operador`, `motorizado`), el rol `cliente` inmutable (`PA-08`), acceso de `farmaceutico` y `operador` a Reportes y Reclamos además de su módulo principal (`PA-10`), la remediación obligatoria de seguridad `S-05` (revocación inmediata en BD) y `S-08` (seed *bootstrap* no destructivo), y el consentimiento informado LPDP obligatorio en `/registro` (`HU-01`).

---

## 2. Orden de ejecución

| # | HU | Título | Tier | Depende de | Justificación |
|---|---|---|---|---|---|
| 1 | HU-01 | Autoregistro y autenticación de clientes | 🔴 P0 | — | Base de identidad, sesión y RBAC. Todo (carrito, pago, backoffice) cuelga de la sesión. Ya tiene contrato aprobado. *(Ajuste LPDP `DUDA-10` de `CC-01` entregado junto con `HU-12`.)* |
| 2 | HU-02 | Recuperación de contraseña | 🟢 P1 | HU-01 | Completa el módulo de usuarios; barato y obligatorio para un go-live real. *(Sin cambios en `CC-01`.)* |
| 3 | HU-03 | Catálogo scroll infinito + Fuzzy Search | 🔴 P0 | — | Valor visible central; habilita la búsqueda y consulta de stock. |
| 4 | HU-04 | Vista de detalle extendida del producto | 🟢 P1 | HU-03 | Decisión de compra informada (flag de receta, contraindicaciones). |
| 5 | HU-05 | Carrito + persistencia + reserva 24h + ofertas | 🔴 P0 | HU-03 | Corazón transaccional; habilita HU-06 (OCR) y HU-07 (pago). |
| 6 | HU-07 | Pasarela de pagos Stripe Sandbox | 🔴 P0 | HU-05 | Convierte el carrito en ingreso; crea el pedido en estado `Registrado`. |
| 7 | HU-06 | Automatización OCR de recetas médicas | 🟢 P1 | HU-05 | Diferenciador de alto valor; riesgo técnico aceptado (decisión humana). |
| 8 | HU-08 | Buzón de despacho y ciclo de vida | 🟡 P2 | HU-07 | Cumplimiento operativo de los pedidos confirmados. *(En `CC-01` habilita rol `farmaceutico`.)* |
| 9 | HU-10 | Contingencia y edición manual de stock | 🟡 P2 | HU-03 | Resiliencia ante caídas del ERP; contingencia pura (catálogo se carga por seed). *(En `CC-01` habilita rol `operador`, incluida etiqueta `PA-02`.)* |
| 10 | HU-09 | Reclamos y logística inversa | 🟢 P3 | HU-08 | Flujo de borde post-entrega; no bloquea lanzar la venta. *(En `CC-01` / `PA-10` habilita panel Backoffice para `farmaceutico` y `operador`.)* |
| 11 | HU-11 | Reportería y métricas del Backoffice | 🟢 P3 | HU-07, HU-08 | Operación madura; requiere datos reales de ventas y pedidos. *(En `CC-01` / `PA-10` habilita acceso para `farmaceutico` y `operador`.)* |
| 12 | **HU-12** | **Gestión de usuarios y roles (RBAC) + consentimiento LPDP (`CC-01`)** | 🔴 **P0** | HU-01, HU-08, HU-09, HU-10, HU-11 | **Prerrequisito de go-live real (`PA-09` aprobado):** acceso exclusivo `admin` con anti-lockout, roles separados (`farmaceutico`: Despacho/Reclamos/Reportes; `operador`: Inventario+`PA-02`/Reclamos/Reportes; `PA-10`), `cliente` inmutable (`PA-08`), revocación inmediata (`S-05`), seed no destructivo (`S-08`) y consentimiento LPDP obligatorio en `/registro` (`DUDA-10`). |

---

## 3. Camino crítico mínimo para vender y operar en producción real (MVP + Go-Live)

`HU-01 → HU-03 → HU-04 → HU-05 → HU-07 → HU-08 → HU-12`

> **Criterio de Go-Live (`PA-09` aprobado el `14/12/2026`):** `HU-12` forma parte oficial del grupo **`P0 / Must have`** como habilitador obligatorio de seguridad (`S-05`, `S-08`), segregación operativa RBAC (`farmaceutico`/`operador`) y cumplimiento LPDP (`/registro`) para salida a producción real.

---

## 4. Notas

- Los identificadores `HU-XX` son **estables** y **no se renombran**, para no romper las referencias existentes en `PRD.md`, `SPRINT0.md`, `adrs/` y `contratos/`. El orden de ejecución se expresa aquí, no en el nombre de archivo.
- Tiers: **P0** crítico · **P1** alto · **P2** medio · **P3** posterior.
- Conforme a `AGENTS.md — Regla de estados`, `HU-12` nace en estado **`Por hacer`** al formalizarse en `HUs/` y Jira `KAN`, y pasa a **`En curso`** únicamente con `contratos/CONTRATO-HU-12.md` aprobado en gate humano y rama activa.

---

## 5. Clasificación MoSCoW (aprobada)

**Línea base (`HU-01`–`HU-11`):** 01/11/2026 · **Actualización (`HU-12` / `PA-09`):** 14/12/2026 · **Decide:** Product Owner · **Estado:** Aprobado

| Categoría | HUs | Justificación |
|---|---|---|
| **Must have** | HU-01, HU-03, HU-04, HU-05, HU-07, HU-08, **HU-12** | Camino crítico de venta, entrega y go-live seguro en producción real: identidad, catálogo, detalle (flag de receta), carrito, pago, despacho y gobierno de usuarios/roles RBAC + remediación `S-05`/`S-08` + consentimiento LPDP (`CC-01` / `PA-09`). |
| **Should have** | HU-02, HU-06 | Importantes, no bloquean el lanzamiento. Recuperación de contraseña y OCR de recetas (riesgo asumido). |
| **Could have** | HU-10, HU-11 | Deseables, se recortan primero. Contingencia manual de stock (catálogo por seed) y reportería Backoffice. |
| **Won't have (este release)** | HU-09 | Reclamos y logística inversa: post-venta/borde; se difiere a release posterior. |

Orden de ejecución MoSCoW:

```text
MUST     HU-01 → HU-03 → HU-04 → HU-05 → HU-07 → HU-08 → HU-12
SHOULD   HU-02, HU-06
COULD    HU-10, HU-11
WON'T    HU-09
```
