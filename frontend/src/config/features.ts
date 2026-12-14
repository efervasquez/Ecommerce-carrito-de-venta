/**
 * Feature flags cliente — Fase 0 KAN-19 (Hallazgo #3 Opción A).
 * `VITE_ENABLE_RECLAMOS` es `false` por defecto; solo el valor exacto `'true'`
 * habilita entradas de reclamos en StorefrontLayout, BackofficeLayout y Despacho.
 */
export function isReclamosEnabled(): boolean {
  return import.meta.env.VITE_ENABLE_RECLAMOS === 'true';
}
