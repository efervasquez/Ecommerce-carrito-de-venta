import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { useAuthStore } from '../src/store/useAuthStore';

/**
 * Pruebas observables de caja negra — KAN-24 [UX-T06] Fase 2B:
 * Rediseño Automatización OCR (HU-06) + selector buscable PA-UX-01 + FileReader data: DT-06 + PA-03.
 *
 * Fuente de verdad: contratos/CONTRATO-KAN-24.md (v1.0, Aprobado 2026-12-13)
 * Escritas estrictamente contra el contrato sin inspeccionar la implementación en curso del DEV.
 */

const SRC_ROOT = path.resolve(__dirname, '../src');

function LocationDisplay() {
  const location = useLocation();
  return (
    <div data-testid="current-location" style={{ display: 'none' }}>
      {`${location.pathname}${location.search}`}
    </div>
  );
}

async function importOcrReceta() {
  const mod = await import(/* @vite-ignore */ '../src/pages/' + 'OcrReceta');
  return (mod as any).default ?? (mod as any).OcrReceta ?? null;
}

function renderOcrReceta(OcrReceta: React.ComponentType<any>) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={['/receta']}>
        <Routes>
          <Route
            path="/receta"
            element={
              <>
                <OcrReceta />
                <LocationDisplay />
              </>
            }
          />
          <Route path="*" element={<LocationDisplay />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function buildOcrFetchMock(options?: {
  suggested?: Array<{
    texto: string;
    producto_id: number | null;
    cantidad: number;
    confianza: number;
  }>;
  confirmStatus?: number;
  confirmBody?: unknown;
  catalogItems?: unknown[];
}) {
  const suggested = options?.suggested ?? [
    { texto: 'Amox 500', producto_id: null, cantidad: 2, confianza: 52 },
  ];
  const confirmStatus = options?.confirmStatus ?? 200;
  const confirmBody = options?.confirmBody ?? {
    receta_id: 77,
    estado: 'completado',
    items: [{ producto_id: 42, nombre: 'Amoxicilina 500mg', cantidad: 2 }],
  };
  const catalogItems = options?.catalogItems ?? [
    {
      id: 42,
      nombre: 'Amoxicilina 500mg',
      componentes: 'Amoxicilina trihidrato',
      imagen_url: null,
      precio_regular: 15,
      moneda: 'PEN',
      descuento_porcentaje: 0,
      stock_disponible: 10,
      stock_bajo: false,
      precios_bajos: false,
      requiere_receta: true,
    },
  ];

  const fetchMock = vi.fn().mockImplementation(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = (init?.method ?? 'GET').toUpperCase();

    if (url.includes('/api/v1/ocr/recetas') && method === 'POST') {
      return {
        ok: true,
        status: 202,
        json: async () => ({
          job_id: 'job_kan24',
          estado: 'procesando',
          poll_interval_ms: 10,
        }),
      };
    }

    if (url.includes('/api/v1/ocr/jobs/') && url.includes('/confirmar') && method === 'POST') {
      return {
        ok: confirmStatus >= 200 && confirmStatus < 300,
        status: confirmStatus,
        json: async () => confirmBody,
      };
    }

    if (url.includes('/api/v1/ocr/jobs/')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          receta_id: 77,
          estado: 'requiere_validacion',
          items_sugeridos: suggested,
          confianza: 52,
          mensaje:
            'No pudimos leer la receta con suficiente confianza. Revisa y confirma los medicamentos',
        }),
      };
    }

    if (url.includes('/api/v1/catalogo')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({ items: catalogItems, next_cursor: null, has_next: false }),
      };
    }

    return { ok: true, status: 200, json: async () => ({}) };
  });

  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

async function triggerValidationModal(OcrReceta: React.ComponentType<any>) {
  const view = renderOcrReceta(OcrReceta);
  const fileInput = screen.getByLabelText('Archivo de receta') as HTMLInputElement;
  fireEvent.change(fileInput, {
    target: { files: [new File(['img-bytes'], 'receta.jpg', { type: 'image/jpeg' })] },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Leer receta' }));

  const dialog = await screen.findByRole('dialog', { name: 'Validación asistida' }, { timeout: 4000 });
  return { view, dialog };
}

beforeEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
  useAuthStore.getState().clearSession();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  localStorage.clear();
  useAuthStore.getState().clearSession();
});

describe('KAN-24 [UX-T06] Fase 2B — Automatización OCR HU-06 (CONTRATO-KAN-24.md v1.0)', () => {
  // =========================================================================
  // 1. PREVISUALIZACIÓN LOCAL (FileReader data:), PDF, TIPS Y LPDP
  // =========================================================================
  describe('1. Previsualización CSP-compliant (DT-06), tips de foto legible y LPDP', () => {
    it('muestra tips de foto legible, nota LPDP y vista previa de imagen vía FileReader data:image/... sin URL.createObjectURL', async () => {
      useAuthStore.getState().setSession('jwt-ocr-user', {
        id: 1,
        email: 'cliente@boticalaluz.pe',
        rol: 'cliente',
      });
      const createObjectURLSpy = vi.fn(() => 'blob:forbidden');
      Object.defineProperty(URL, 'createObjectURL', {
        value: createObjectURLSpy,
        configurable: true,
        writable: true,
      });

      buildOcrFetchMock();
      const OcrReceta = await importOcrReceta();
      const { container } = renderOcrReceta(OcrReceta);

      expect(screen.getByRole('region', { name: 'Leer receta' })).not.toBeNull();
      expect(
        screen.getAllByText(/iluminaci[óo]n|legible|sin recortes/i).length,
      ).toBeGreaterThan(0);
      expect(screen.getAllByText(/LPDP|privacidad/i).length).toBeGreaterThan(0);

      const fileInput = screen.getByLabelText('Archivo de receta') as HTMLInputElement;
      const imgFile = new File(['fake-image-content'], 'receta_clara.jpg', {
        type: 'image/jpeg',
      });
      fireEvent.change(fileInput, { target: { files: [imgFile] } });

      await waitFor(() => {
        const previewImg = container.querySelector('img[src^="data:image/"]') as HTMLImageElement | null;
        expect(previewImg, 'Debe mostrar <img> de vista previa con src data:image/...').not.toBeNull();
      });

      expect(screen.getByText(/receta_clara\.jpg/)).not.toBeNull();
      expect(createObjectURLSpy).not.toHaveBeenCalled();
      expect(container.querySelector('img[src^="blob:"]')).toBeNull();
    });

    it('para PDF muestra metadato (nombre y tamaño) sin <iframe> ni blob:', async () => {
      useAuthStore.getState().setSession('jwt-ocr-user', {
        id: 1,
        email: 'cliente@boticalaluz.pe',
        rol: 'cliente',
      });
      const createObjectURLSpy = vi.fn(() => 'blob:forbidden');
      Object.defineProperty(URL, 'createObjectURL', {
        value: createObjectURLSpy,
        configurable: true,
        writable: true,
      });

      buildOcrFetchMock();
      const OcrReceta = await importOcrReceta();
      const { container } = renderOcrReceta(OcrReceta);

      const fileInput = screen.getByLabelText('Archivo de receta') as HTMLInputElement;
      const pdfFile = new File([new Uint8Array(2048)], 'receta_medica.pdf', {
        type: 'application/pdf',
      });
      fireEvent.change(fileInput, { target: { files: [pdfFile] } });

      await waitFor(() => {
        expect(screen.getByText(/receta_medica\.pdf/)).not.toBeNull();
      });
      expect(screen.getByText(/2(\.0)?\s*KB|2048\s*B/i)).not.toBeNull();
      expect(container.querySelector('iframe')).toBeNull();
      expect(container.querySelector('img[src^="blob:"]')).toBeNull();
      expect(createObjectURLSpy).not.toHaveBeenCalled();
    });

    it('usuario guest ve mensaje "Inicia sesión para leer tu receta médica." y enlace a /login', async () => {
      const OcrReceta = await importOcrReceta();
      renderOcrReceta(OcrReceta);

      expect(screen.getByText('Inicia sesión para leer tu receta médica.')).not.toBeNull();
      expect(screen.getByRole('link', { name: 'Iniciar sesión' }).getAttribute('href')).toBe('/login');
    });
  });

  // =========================================================================
  // 2. MODAL VALIDACIÓN ASISTIDA — COMBOBOX BUSCABLE, CANCELAR Y PA-03
  // =========================================================================
  describe('2. Modal Validación asistida — Combobox buscable (PA-UX-01), Cancelar y blindaje PA-03', () => {
    it('combobox accesible busca por nombre con debounce, deshabilita Confirmar si producto_id es null y redirige a /carrito en completado', async () => {
      useAuthStore.getState().setSession('jwt-ocr-user', {
        id: 1,
        email: 'cliente@boticalaluz.pe',
        rol: 'cliente',
      });
      const fetchMock = buildOcrFetchMock({
        suggested: [{ texto: 'Amox 500', producto_id: null, cantidad: 2, confianza: 52 }],
      });

      const OcrReceta = await importOcrReceta();
      const { dialog } = await triggerValidationModal(OcrReceta);

      expect(dialog.getAttribute('aria-modal')).toBe('true');
      expect(within(dialog).getByText('Revisa los medicamentos de tu receta')).not.toBeNull();
      expect(within(dialog).getByText('Amox 500')).not.toBeNull();

      const combobox = within(dialog).getByRole('combobox', { name: 'Producto 0' }) as HTMLInputElement;
      expect(combobox.type).not.toBe('number');

      const confirmBtn = within(dialog).getByRole('button', {
        name: 'Confirmar receta',
      }) as HTMLButtonElement;
      expect(
        confirmBtn.disabled,
        'Confirmar receta debe estar deshabilitado cuando producto_id es null o <= 0',
      ).toBe(true);

      // Escribir término >= 2 chars para activar búsqueda con debounce
      fireEvent.change(combobox, { target: { value: 'Amox' } });

      const listbox = await within(dialog).findByRole('listbox', {}, { timeout: 2000 });
      const option = await within(listbox).findByRole('option', { name: /Amoxicilina 500mg/i });
      expect(
        fetchMock.mock.calls.some(([u]) => String(u).includes('/api/v1/catalogo')),
      ).toBe(true);

      fireEvent.click(option);

      await waitFor(() => {
        expect(confirmBtn.disabled).toBe(false);
      });
      expect(combobox.value).toContain('Amoxicilina 500mg');

      fireEvent.click(confirmBtn);

      await waitFor(() => {
        expect(screen.getByTestId('current-location').textContent).toBe('/carrito');
      });

      const confirmCall = fetchMock.mock.calls.find(
        ([u, init]) =>
          String(u).includes('/api/v1/ocr/jobs/job_kan24/confirmar') &&
          String((init as RequestInit)?.method).toUpperCase() === 'POST',
      );
      expect(confirmCall).toBeDefined();
      const sentBody = JSON.parse(String((confirmCall![1] as RequestInit).body));
      expect(sentBody.items[0]).toMatchObject({ producto_id: 42, cantidad: 2 });
    });

    it('botón "Cancelar" cierra el modal SIN llamar POST /confirmar ni redirigir', async () => {
      useAuthStore.getState().setSession('jwt-ocr-user', {
        id: 1,
        email: 'cliente@boticalaluz.pe',
        rol: 'cliente',
      });
      const fetchMock = buildOcrFetchMock({
        suggested: [{ texto: 'Ibuprofeno', producto_id: 1, cantidad: 1, confianza: 60 }],
      });

      const OcrReceta = await importOcrReceta();
      const { dialog } = await triggerValidationModal(OcrReceta);

      const cancelBtn = within(dialog).getByRole('button', { name: 'Cancelar' }) as HTMLButtonElement;
      expect(cancelBtn.type).toBe('button');
      fireEvent.click(cancelBtn);

      await waitFor(() => {
        expect(screen.queryByRole('dialog', { name: 'Validación asistida' })).toBeNull();
      });

      expect(
        fetchMock.mock.calls.some(([u]) => String(u).includes('/confirmar')),
      ).toBe(false);
      expect(screen.getByTestId('current-location').textContent).toBe('/receta');
    });

    it('blindaje PA-03: confirmación con 409 sin_stock muestra alerta y faltantes SIN redirigir a /carrito ni botones de inserción parcial', async () => {
      useAuthStore.getState().setSession('jwt-ocr-user', {
        id: 1,
        email: 'cliente@boticalaluz.pe',
        rol: 'cliente',
      });
      buildOcrFetchMock({
        suggested: [{ texto: 'Ibuprofeno 400mg', producto_id: 1, cantidad: 3, confianza: 60 }],
        confirmStatus: 409,
        confirmBody: {
          estado: 'sin_stock',
          mensaje:
            'Lo sentimos, no contamos con stock disponible de Ibuprofeno 400mg para completar su receta médica',
          detail:
            'Lo sentimos, no contamos con stock disponible de Ibuprofeno 400mg para completar su receta médica',
          faltantes: [{ nombre: 'Ibuprofeno 400mg', solicitado: 3, disponible: 1 }],
        },
      });

      const OcrReceta = await importOcrReceta();
      const { dialog } = await triggerValidationModal(OcrReceta);

      const confirmBtn = within(dialog).getByRole('button', { name: 'Confirmar receta' });
      fireEvent.click(confirmBtn);

      await waitFor(() => {
        expect(screen.queryByRole('dialog', { name: 'Validación asistida' })).toBeNull();
      });

      const alerts = await screen.findAllByRole('alert');
      expect(alerts.some((a) => /sin stock|no contamos con stock/i.test(a.textContent ?? ''))).toBe(
        true,
      );
      expect(screen.getByText(/Ibuprofeno 400mg.*solicitado\s*3.*disponible\s*1/i)).not.toBeNull();

      // Permanece en /receta y cero botones de inserción parcial (PA-03)
      expect(screen.getByTestId('current-location').textContent).toBe('/receta');
      expect(
        screen.queryByRole('button', { name: /parcial|agregar disponibles|solo disponibles/i }),
      ).toBeNull();
    });
  });

  // =========================================================================
  // 3. ARQUITECTURA UI ADR-0021 Y CSP DT-06
  // =========================================================================
  describe('3. Arquitectura UI ADR-0021 y CSP DT-06 en LeerReceta.tsx y OcrReceta.tsx', () => {
    const files = [
      path.join(SRC_ROOT, 'components/LeerReceta.tsx'),
      path.join(SRC_ROOT, 'pages/OcrReceta.tsx'),
    ];

    it('cero URL.createObjectURL / blob:, cero const styles inline, CSS Modules y cero import * lucide-react', () => {
      for (const file of files) {
        const raw = fs.readFileSync(file, 'utf-8');
        const src = raw
          .replace(/\/\*[\s\S]*?\*\//g, '')
          .replace(/(^|[^:])\/\/.*$/gm, '$1');
        expect(src, `${file} no debe usar URL.createObjectURL`).not.toMatch(/createObjectURL/);
        expect(src, `${file} no debe referenciar blob:`).not.toMatch(/blob:/i);
        expect(src, `${file} no debe conservar const styles inline`).not.toMatch(/\bconst\s+styles\b/);
        expect(src, `${file} debe importar su hoja *.module.css`).toMatch(/\.module\.css['"]/);
        expect(src, `${file} no debe usar import * desde lucide-react`).not.toMatch(
          /import\s+\*\s+as\s+\w+\s+from\s+['"]lucide-react['"]/,
        );
      }
    });
  });
});
