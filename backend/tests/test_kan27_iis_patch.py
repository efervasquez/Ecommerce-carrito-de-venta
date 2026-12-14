"""Pruebas de caja negra para KAN-27 (UX-T-IIS — Pre-despliegue IIS y verbo PATCH).

Fuente de verdad: contratos/CONTRATO-KAN-27.md (v1.0, Aprobado 2026-12-14).
Escritas estrictamente contra la interfaz observable del contrato sin
inspeccionar el código nuevo del DEV ni depender de RabbitMQ/MySQL activos.

Cubre:
  1. Preflight CORS OPTIONS con verbo PATCH sobre los 3 endpoints PATCH activos
     desde origen permitido (200 OK + Access-Control-Allow-Methods con PATCH) y
     rechazo 400 sin Access-Control-Allow-Origin desde origen no permitido.
  2. Validación XML de backend/web.config (verb PATCH allowed=true dentro de
     verbs allowUnlisted=false, preservación de GET/POST/PUT/DELETE/OPTIONS,
     requestLimits, handlers/httpPlatform y cabeceras ADR-0019).
  3. Validación XML de frontend/web.config (regla SPA fallback rewrite a
     /index.html excluyendo archivos, directorios y /api/, mimeMap .woff2
     font/woff2 con remove previo, caché immutable en assets y no-cache en
     index.html, y cabeceras ADR-0019/ADR-0021 sin fonts.googleapis.com,
     fonts.gstatic.com ni blob:).
"""

from pathlib import Path
import re
import xml.etree.ElementTree as ET

import httpx
from httpx import ASGITransport
import pytest

REPO_ROOT = Path(__file__).resolve().parents[2]
BACKEND_WEB_CONFIG = REPO_ROOT / "backend" / "web.config"
FRONTEND_WEB_CONFIG = REPO_ROOT / "frontend" / "web.config"

ALLOWED_ORIGIN = "http://localhost:5173"
DISALLOWED_ORIGIN = "https://evil.example.com"

PATCH_ENDPOINTS = (
    "/api/v1/carrito/items/1",
    "/api/v1/despacho/pedidos/BL-1/estado",
    "/api/v1/backoffice/productos/1/stock",
)

REQUIRED_VERBS = ("GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS")

ADR0019_HEADERS = {
    "Strict-Transport-Security": "max-age=31536000; includeSubDomains",
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "strict-origin-when-cross-origin",
}

FORBIDDEN_CSP_TOKENS = ("fonts.googleapis.com", "fonts.gstatic.com", "blob:")


def _load_fastapi_app():
    import src.main as main_module

    if hasattr(main_module, "create_app"):
        return main_module.create_app()
    return main_module.app


def _strip_xml_comments(text: str) -> str:
    return re.sub(r"<!--[\s\S]*?-->", "", text)


def _custom_headers_map(system_web_server: ET.Element) -> tuple[set[str], dict[str, str]]:
    custom_headers = system_web_server.find("./httpProtocol/customHeaders")
    assert custom_headers is not None, "Falta <httpProtocol><customHeaders>"
    removed = {
        el.attrib.get("name", "")
        for el in custom_headers.findall("remove")
    }
    added = {
        el.attrib.get("name", ""): el.attrib.get("value", "")
        for el in custom_headers.findall("add")
    }
    return removed, added


# =============================================================================
# 1. PREFLIGHT CORS OPTIONS PARA VERBO PATCH (backend/src/main.py)
# =============================================================================
class TestKan27CorsPatchPreflight:
    @pytest.mark.parametrize("endpoint", PATCH_ENDPOINTS)
    async def test_preflight_options_patch_desde_origen_permitido_retorna_200(
        self, default_env, endpoint: str
    ):
        fastapi_app = _load_fastapi_app()
        transport = ASGITransport(app=fastapi_app)
        async with httpx.AsyncClient(transport=transport, base_url="http://testserver") as client:
            resp = await client.options(
                endpoint,
                headers={
                    "Origin": ALLOWED_ORIGIN,
                    "Access-Control-Request-Method": "PATCH",
                },
            )

        assert resp.status_code == 200, (
            f"Preflight OPTIONS PATCH en {endpoint} devolvió {resp.status_code}: {resp.text}"
        )
        assert resp.headers.get("access-control-allow-origin") == ALLOWED_ORIGIN
        assert resp.headers.get("access-control-allow-credentials") == "true"

        allow_methods_raw = resp.headers.get("access-control-allow-methods", "")
        methods = {m.strip().upper() for m in allow_methods_raw.split(",") if m.strip()}
        assert "PATCH" in methods, (
            f"Access-Control-Allow-Methods debe incluir PATCH; recibido: {allow_methods_raw!r}"
        )
        for verb in REQUIRED_VERBS:
            assert verb in methods, f"Falta verbo {verb} en Access-Control-Allow-Methods: {methods}"

    @pytest.mark.parametrize("endpoint", PATCH_ENDPOINTS)
    async def test_preflight_options_patch_desde_origen_no_permitido_retorna_400(
        self, default_env, endpoint: str
    ):
        fastapi_app = _load_fastapi_app()
        transport = ASGITransport(app=fastapi_app)
        async with httpx.AsyncClient(transport=transport, base_url="http://testserver") as client:
            resp = await client.options(
                endpoint,
                headers={
                    "Origin": DISALLOWED_ORIGIN,
                    "Access-Control-Request-Method": "PATCH",
                },
            )

        assert resp.status_code == 400, (
            f"Origen no permitido {DISALLOWED_ORIGIN} debe devolver 400, obtuvo {resp.status_code}"
        )
        header_names = {k.lower() for k in resp.headers.keys()}
        assert "access-control-allow-origin" not in header_names


# =============================================================================
# 2. VALIDACIÓN XML DE backend/web.config (S-15 + ADR-0019)
# =============================================================================
class TestKan27BackendWebConfig:
    def test_backend_web_config_habilita_patch_y_preserva_verbos_y_limites(self):
        assert BACKEND_WEB_CONFIG.is_file(), f"No existe {BACKEND_WEB_CONFIG}"
        tree = ET.parse(BACKEND_WEB_CONFIG)
        root = tree.getroot()
        assert root.tag == "configuration"

        sws = root.find("./system.webServer")
        assert sws is not None, "Falta <system.webServer> en backend/web.config"

        # <verbs allowUnlisted="false"> con PATCH + verbos existentes
        verbs_el = sws.find("./security/requestFiltering/verbs")
        assert verbs_el is not None, "Falta <security><requestFiltering><verbs>"
        assert verbs_el.attrib.get("allowUnlisted", "").lower() == "false"

        allowed_verbs = {
            el.attrib.get("verb", "").upper(): el.attrib.get("allowed", "").lower()
            for el in verbs_el.findall("add")
        }
        for verb in REQUIRED_VERBS:
            assert allowed_verbs.get(verb) == "true", (
                f"Verbo {verb} debe estar habilitado con allowed='true' en backend/web.config"
            )

        # <requestLimits> preservados
        limits_el = sws.find("./security/requestFiltering/requestLimits")
        assert limits_el is not None, "Falta <requestLimits> en backend/web.config"
        assert limits_el.attrib.get("maxAllowedContentLength") == "10485760"
        assert limits_el.attrib.get("maxQueryString") == "4096"
        assert limits_el.attrib.get("maxUrl") == "4096"

        # <handlers> y <httpPlatform> preservados
        assert sws.find("./handlers") is not None, "Falta <handlers> en backend/web.config"
        assert sws.find("./httpPlatform") is not None, "Falta <httpPlatform> en backend/web.config"

    def test_backend_web_config_preserva_cabeceras_adr0019(self):
        tree = ET.parse(BACKEND_WEB_CONFIG)
        sws = tree.getroot().find("./system.webServer")
        assert sws is not None

        removed, added = _custom_headers_map(sws)
        assert "X-Powered-By" in removed

        for name, expected_val in ADR0019_HEADERS.items():
            assert added.get(name) == expected_val, (
                f"Cabecera {name} en backend/web.config debe ser {expected_val!r}, "
                f"recibido {added.get(name)!r}"
            )

        csp = added.get("Content-Security-Policy", "")
        assert "default-src 'self'" in csp
        assert "https://js.stripe.com" in csp
        assert "https://api.stripe.com" in csp
        for forbidden in FORBIDDEN_CSP_TOKENS:
            assert forbidden not in csp.lower(), (
                f"Token prohibido {forbidden!r} encontrado en CSP de backend/web.config"
            )


# =============================================================================
# 3. VALIDACIÓN XML DE frontend/web.config (DT-08 + ADR-0019 + ADR-0021)
# =============================================================================
class TestKan27FrontendWebConfig:
    def test_frontend_web_config_existe_y_define_spa_fallback_excluyendo_api(self):
        assert FRONTEND_WEB_CONFIG.is_file(), f"No existe {FRONTEND_WEB_CONFIG}"
        tree = ET.parse(FRONTEND_WEB_CONFIG)
        root = tree.getroot()
        assert root.tag == "configuration"

        sws = root.find("./system.webServer")
        assert sws is not None, "Falta <system.webServer> en frontend/web.config"

        rules = sws.findall("./rewrite/rules/rule")
        assert len(rules) >= 1, "Debe existir al menos una regla de rewrite SPA en frontend/web.config"

        spa_rule = None
        for rule in rules:
            action = rule.find("./action")
            match = rule.find("./match")
            if (
                action is not None
                and action.attrib.get("type") == "Rewrite"
                and action.attrib.get("url") == "/index.html"
                and match is not None
                and match.attrib.get("url") == ".*"
            ):
                spa_rule = rule
                break

        assert spa_rule is not None, (
            "Falta regla SPA con <match url='.*' /> y <action type='Rewrite' url='/index.html' />"
        )
        assert spa_rule.attrib.get("stopProcessing", "").lower() == "true"

        conditions = spa_rule.find("./conditions")
        assert conditions is not None
        assert conditions.attrib.get("logicalGrouping") == "MatchAll"

        adds = conditions.findall("add")
        has_not_file = any(
            c.attrib.get("input") == "{REQUEST_FILENAME}"
            and c.attrib.get("matchType") == "IsFile"
            and c.attrib.get("negate", "").lower() == "true"
            for c in adds
        )
        has_not_dir = any(
            c.attrib.get("input") == "{REQUEST_FILENAME}"
            and c.attrib.get("matchType") == "IsDirectory"
            and c.attrib.get("negate", "").lower() == "true"
            for c in adds
        )
        assert has_not_file, "Falta condición IsFile negate='true' en regla SPA"
        assert has_not_dir, "Falta condición IsDirectory negate='true' en regla SPA"

        api_conds = [
            c
            for c in adds
            if c.attrib.get("input") == "{REQUEST_URI}"
            and c.attrib.get("negate", "").lower() == "true"
            and c.attrib.get("pattern")
        ]
        assert len(api_conds) >= 1, "Falta condición {REQUEST_URI} negate='true' excluyendo /api/"

        api_regex = re.compile(api_conds[0].attrib["pattern"], re.IGNORECASE)
        # Rutas de API deben coincidir con el patrón (para ser excluidas por negate="true")
        assert api_regex.search("/api/v1/health") is not None
        assert api_regex.search("/api/v1/carrito/items/1") is not None
        assert api_regex.search("/api/") is not None
        # Rutas SPA NO deben coincidir con el patrón de exclusión /api/
        for spa_path in ("/catalogo", "/backoffice/despacho", "/salud", "/pedidos/BL-10045"):
            assert api_regex.search(spa_path) is None, (
                f"El patrón de exclusión /api/ bloqueó erróneamente la ruta SPA {spa_path}"
            )

    def test_frontend_web_config_declara_mime_woff2_con_remove_previo(self):
        assert FRONTEND_WEB_CONFIG.is_file(), f"No existe {FRONTEND_WEB_CONFIG}"
        tree = ET.parse(FRONTEND_WEB_CONFIG)
        static_content = tree.getroot().find("./system.webServer/staticContent")
        assert static_content is not None, "Falta <staticContent> en frontend/web.config"

        children = list(static_content)
        remove_idx = next(
            (
                idx
                for idx, el in enumerate(children)
                if el.tag == "remove" and el.attrib.get("fileExtension") == ".woff2"
            ),
            None,
        )
        mime_idx = next(
            (
                idx
                for idx, el in enumerate(children)
                if el.tag == "mimeMap"
                and el.attrib.get("fileExtension") == ".woff2"
                and el.attrib.get("mimeType") == "font/woff2"
            ),
            None,
        )

        assert remove_idx is not None, "Falta <remove fileExtension='.woff2' /> en <staticContent>"
        assert mime_idx is not None, (
            "Falta <mimeMap fileExtension='.woff2' mimeType='font/woff2' /> en <staticContent>"
        )
        assert remove_idx < mime_idx, "<remove fileExtension='.woff2' /> debe preceder a <mimeMap>"

    def test_frontend_web_config_define_cache_diferenciada_assets_e_index_html(self):
        assert FRONTEND_WEB_CONFIG.is_file(), f"No existe {FRONTEND_WEB_CONFIG}"
        tree = ET.parse(FRONTEND_WEB_CONFIG)
        root = tree.getroot()

        locations = {loc.attrib.get("path", ""): loc for loc in root.findall("./location")}

        # location path="assets" -> public, max-age=31536000, immutable
        assert "assets" in locations, "Falta <location path='assets'> en frontend/web.config"
        assets_sws = locations["assets"].find("./system.webServer")
        assert assets_sws is not None
        _, assets_headers = _custom_headers_map(assets_sws)
        assets_cc = assets_headers.get("Cache-Control", "").lower()
        assert "public" in assets_cc
        assert "max-age=31536000" in assets_cc
        assert "immutable" in assets_cc

        # location path="index.html" -> no-cache
        assert "index.html" in locations, "Falta <location path='index.html'> en frontend/web.config"
        index_sws = locations["index.html"].find("./system.webServer")
        assert index_sws is not None
        _, index_headers = _custom_headers_map(index_sws)
        index_cc = index_headers.get("Cache-Control", "").lower()
        assert "no-cache" in index_cc

    def test_frontend_web_config_declara_cabeceras_adr0019_y_csp_sin_cdn_ni_blob(self):
        assert FRONTEND_WEB_CONFIG.is_file(), f"No existe {FRONTEND_WEB_CONFIG}"
        raw_no_comments = _strip_xml_comments(FRONTEND_WEB_CONFIG.read_text(encoding="utf-8"))
        for forbidden in FORBIDDEN_CSP_TOKENS:
            assert forbidden not in raw_no_comments.lower(), (
                f"frontend/web.config no debe referenciar {forbidden!r}"
            )

        tree = ET.parse(FRONTEND_WEB_CONFIG)
        sws = tree.getroot().find("./system.webServer")
        assert sws is not None

        removed, added = _custom_headers_map(sws)
        assert "X-Powered-By" in removed

        for name, expected_val in ADR0019_HEADERS.items():
            assert added.get(name) == expected_val, (
                f"Cabecera {name} en frontend/web.config debe ser {expected_val!r}, "
                f"recibido {added.get(name)!r}"
            )

        csp = added.get("Content-Security-Policy", "")
        required_csp_directives = (
            "default-src 'self'",
            "script-src 'self' https://js.stripe.com",
            "frame-src 'self' https://js.stripe.com https://hooks.stripe.com",
            "connect-src 'self' https://api.stripe.com",
            "img-src 'self' data: https:",
            "style-src 'self' 'unsafe-inline'",
            "font-src 'self'",
        )
        for directive in required_csp_directives:
            assert directive in csp, (
                f"Falta directiva CSP {directive!r} en frontend/web.config; CSP actual: {csp!r}"
            )
