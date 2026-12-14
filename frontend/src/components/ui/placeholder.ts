/**
 * Placeholder SVG local en Data-URI (sin peticiones externas, compatible con CSP
 * `img-src 'self' data: https:` — ADR-0021 §5, DP-6).
 */
const PLACEHOLDER_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 240" width="320" height="240" role="img" aria-label="Imagen no disponible"><rect width="320" height="240" fill="#F8FAFC"/><rect x="16" y="16" width="288" height="208" rx="12" fill="#FFFFFF" stroke="#E2E8F0" stroke-width="2"/><rect x="132" y="72" width="56" height="56" rx="12" fill="#F0FDFA" stroke="#0F766E" stroke-width="2"/><path d="M160 86v28M146 100h28" stroke="#0F766E" stroke-width="4" stroke-linecap="round"/><text x="160" y="162" text-anchor="middle" fill="#475569" font-family="system-ui, -apple-system, sans-serif" font-size="14" font-weight="600">Botica la Luz</text><text x="160" y="182" text-anchor="middle" fill="#64748B" font-family="system-ui, -apple-system, sans-serif" font-size="12">Imagen de producto</text></svg>`;

export const PRODUCT_PLACEHOLDER_URL = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(PLACEHOLDER_SVG)}`;
