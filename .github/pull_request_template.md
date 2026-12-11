## Descripción

<!-- Resume el cambio realizado y enlaza la HU o incidencia en Jira (KAN-XX). -->

- **Jira:** `KAN-`
- **Contrato / Spec:** `contratos/`
- **Informe de Veredicto:** `informes/`

## Tipo de cambio

- [ ] Feature (`feat/`)
- [ ] Fix (`fix/`)
- [ ] Seguridad (`security/`)
- [ ] Documentación (`docs/`)

## Checklist de calidad y seguridad (`AGENTS.md §7, §10`)

- [ ] Pruebas automatizadas ejecutadas y en verde (`pytest` / `vitest run` / `tsc && vite build`)
- [ ] Cobertura >= 85% en módulos de seguridad, usuarios y pagos (si aplica)
- [ ] SAST sin hallazgos bloqueantes (`bandit -r backend/src -ll`, `pip-audit`, `npm audit`)
- [ ] Propiedad de rutas respetada (`LEAD` / `TESTER` / `DEV`)
- [ ] Firma del Agente QA
- [ ] Firma del Agente Arquitecto (`Aq`)
- [ ] Aprobación humana / LEAD
