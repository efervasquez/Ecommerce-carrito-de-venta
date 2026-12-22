import fs from 'node:fs';
import path from 'node:path';
import React, { useState } from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import * as stripeJs from '../src/stripe-stubs/stripe-js';
import {
  Elements,
  CardElement,
  useStripe,
  useElements,
} from '../src/stripe-stubs/react-stripe-js';

/**
 * Pruebas observables de caja negra — KAN-33 Modo Sandbox Demo local (PCI-safe).
 *
 * Fuente de verdad: contratos/CONTRATO-KAN-33.md (v1.0, Aprobado 2026-12-14).
 * Importa directamente frontend/src/stripe-stubs/stripe-js.ts y react-stripe-js.tsx
 * sin inspeccionar la implementación en curso del DEV.
 */

const REACT_STRIPE_STUB_PATH = path.resolve(__dirname, '../src/stripe-stubs/react-stripe-js.tsx');

function SandboxConfirmHarness({
  clientSecret,
  onResult,
}: {
  clientSecret: string;
  onResult: (res: unknown) => void;
}) {
  const stripe = useStripe();
  const elements = useElements();
  const [busy, setBusy] = useState(false);

  async function handleConfirm() {
    if (!stripe) return;
    setBusy(true);
    try {
      const card = elements ? elements.getElement(CardElement) : null;
      const result = await stripe.confirmCardPayment(clientSecret, {
        payment_method: { card },
      });
      onResult(result);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <span data-testid="stripe-ready">{stripe ? 'ready' : 'loading'}</span>
      <CardElement />
      <button type="button" onClick={handleConfirm} disabled={!stripe || busy}>
        Confirmar prueba
      </button>
    </div>
  );
}

beforeEach(() => {
  vi.restoreAllMocks();
  delete (globalThis as any).__hu07Stripe;
  delete (window as any).Stripe;
  localStorage.clear();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  delete (globalThis as any).__hu07Stripe;
  delete (window as any).Stripe;
  localStorage.clear();
});

describe('KAN-33 — Modo Sandbox Demo local PCI-safe (CONTRATO-KAN-33.md v1.0)', () => {
  // =========================================================================
  // 1. PRIORIDAD ABSOLUTA DE globalThis.__hu07Stripe EN loadStripe
  // =========================================================================
  it('1. loadStripe da prioridad absoluta a globalThis.__hu07Stripe sobre sandbox y window.Stripe', async () => {
    const injectedStripe = {
      confirmCardPayment: vi.fn(),
      confirmPayment: vi.fn(),
      createPaymentMethod: vi.fn(),
    };
    const windowStripeSpy = vi.fn(() => ({ fromWindow: true }));

    (globalThis as any).__hu07Stripe = injectedStripe;
    (window as any).Stripe = windowStripeSpy;

    const rPlaceholder = await stripeJs.loadStripe('pk_test_placeholder');
    const rReal = await stripeJs.loadStripe('pk_test_51RealKeyAbc123456');

    expect(rPlaceholder).toBe(injectedStripe);
    expect(rReal).toBe(injectedStripe);
    expect(windowStripeSpy).not.toHaveBeenCalled();
  });

  // =========================================================================
  // 2. DETECCIÓN DE MODO SANDBOX VS DELEGACIÓN A window.Stripe
  // =========================================================================
  it('2. activa modo sandbox para clave vacía, pk_test_placeholder o REEMPLAZAR y delega a window.Stripe para clave real', async () => {
    const isSandboxFn = (stripeJs as any).isSandboxPublishableKey;
    expect(typeof isSandboxFn).toBe('function');

    expect(isSandboxFn('')).toBe(true);
    expect(isSandboxFn('   ')).toBe(true);
    expect(isSandboxFn('pk_test_placeholder')).toBe(true);
    expect(isSandboxFn('pk_test_REEMPLAZAR')).toBe(true);
    expect(isSandboxFn('pk_test_abcREEMPLAZARxyz')).toBe(true);

    expect(isSandboxFn('pk_test_51RealPublishableKey12345')).toBe(false);
    expect(isSandboxFn('pk_live_51RealPublishableKey12345')).toBe(false);

    const realClient = { confirmCardPayment: vi.fn(), __real: true };
    const windowStripeSpy = vi.fn(() => realClient);
    (window as any).Stripe = windowStripeSpy;

    // Claves sandbox nunca llaman a window.Stripe y devuelven cliente sandbox operativo
    for (const key of ['', 'pk_test_placeholder', 'pk_test_REEMPLAZAR']) {
      const client = await stripeJs.loadStripe(key);
      expect(client).not.toBeNull();
      expect(typeof (client as any).confirmCardPayment).toBe('function');
      expect(client).not.toBe(realClient);
    }
    expect(windowStripeSpy).not.toHaveBeenCalled();

    // Clave real delega a window.Stripe(publishableKey)
    const delegated = await stripeJs.loadStripe('pk_test_51RealPublishableKey12345');
    expect(windowStripeSpy).toHaveBeenCalledTimes(1);
    expect(windowStripeSpy).toHaveBeenCalledWith('pk_test_51RealPublishableKey12345');
    expect(delegated).toBe(realClient);

    // Clave real sin window.Stripe retorna null
    delete (window as any).Stripe;
    const withoutGlobal = await stripeJs.loadStripe('pk_test_51RealPublishableKey12345');
    expect(withoutGlobal).toBeNull();
  });

  // =========================================================================
  // 3. CardElement: ARIA-LABEL, INPUTS, 3 BOTONES RÁPIDOS Y CERO STYLE INLINE
  // =========================================================================
  it('3. CardElement renderiza contenedor accesible, inputs #sandbox-card-*, 3 botones rápidos y cero style inline', () => {
    const stripePromise = stripeJs.loadStripe('pk_test_placeholder');
    const { container } = render(
      <Elements stripe={stripePromise}>
        <CardElement />
      </Elements>,
    );

    const cardRegion = container.querySelector('[aria-label="Número de tarjeta"]');
    expect(cardRegion).not.toBeNull();

    const numberInput = container.querySelector('#sandbox-card-number') as HTMLInputElement | null;
    const expiryInput = container.querySelector('#sandbox-card-expiry') as HTMLInputElement | null;
    const cvcInput = container.querySelector('#sandbox-card-cvc') as HTMLInputElement | null;

    expect(numberInput).not.toBeNull();
    expect(expiryInput).not.toBeNull();
    expect(cvcInput).not.toBeNull();

    expect(numberInput!.getAttribute('autocomplete')).toBe('off');
    expect(numberInput!.getAttribute('inputmode')).toBe('numeric');
    expect(expiryInput!.getAttribute('autocomplete')).toBe('off');
    expect(expiryInput!.getAttribute('inputmode')).toBe('numeric');
    expect(cvcInput!.getAttribute('autocomplete')).toBe('off');
    expect(cvcInput!.getAttribute('inputmode')).toBe('numeric');

    // Los 3 botones rápidos de prueba completan los campos exactos
    const btnAprobada = screen.getByRole('button', {
      name: 'Aprobada (4242...4242)',
    }) as HTMLButtonElement;
    const btnSaldo = screen.getByRole('button', {
      name: 'Saldo insuficiente (4000...9995)',
    }) as HTMLButtonElement;
    const btnRechazada = screen.getByRole('button', {
      name: 'Rechazada (4000...0002)',
    }) as HTMLButtonElement;

    expect(btnAprobada.type).toBe('button');
    expect(btnSaldo.type).toBe('button');
    expect(btnRechazada.type).toBe('button');

    fireEvent.click(btnAprobada);
    expect(numberInput!.value.replace(/\s+/g, '')).toBe('4242424242424242');
    expect(expiryInput!.value).toBe('12/28');
    expect(cvcInput!.value).toBe('424');

    fireEvent.click(btnSaldo);
    expect(numberInput!.value.replace(/\s+/g, '')).toBe('4000000000009995');
    expect(expiryInput!.value).toBe('12/28');
    expect(cvcInput!.value).toBe('995');

    fireEvent.click(btnRechazada);
    expect(numberInput!.value.replace(/\s+/g, '')).toBe('4000000000000002');
    expect(expiryInput!.value).toBe('12/28');
    expect(cvcInput!.value).toBe('002');

    // Cero atributos style inline en el DOM renderizado
    const elementsWithStyle = Array.from(container.querySelectorAll('[style]'));
    expect(elementsWithStyle).toEqual([]);

    // Verificación estática: sin style={{ inline en react-stripe-js.tsx
    const stubSource = fs.readFileSync(REACT_STRIPE_STUB_PATH, 'utf-8');
    expect(stubSource).not.toMatch(/style=\{\{/);
  });

  // =========================================================================
  // 4. VALIDACIÓN EN CLIENTE DE CAMPOS INCOMPLETOS SIN LLAMAR FETCH
  // =========================================================================
  it('4. valida en cliente campos incompletos/inválidos retornando incomplete_card sin invocar fetch', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    const results: unknown[] = [];
    const stripePromise = stripeJs.loadStripe('pk_test_placeholder');

    const { container } = render(
      <Elements stripe={stripePromise}>
        <SandboxConfirmHarness
          clientSecret="pi_test_incomplete_secret_abc"
          onResult={(r) => results.push(r)}
        />
      </Elements>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('stripe-ready').textContent).toBe('ready');
    });

    const numberInput = container.querySelector('#sandbox-card-number') as HTMLInputElement;
    const expiryInput = container.querySelector('#sandbox-card-expiry') as HTMLInputElement;
    const cvcInput = container.querySelector('#sandbox-card-cvc') as HTMLInputElement;
    const confirmBtn = screen.getByRole('button', { name: 'Confirmar prueba' });

    const invalidCases = [
      { num: '', exp: '', cvc: '' },
      { num: '4242 4242', exp: '12/28', cvc: '424' },
      { num: '4242 4242 4242 4242', exp: '13/28', cvc: '424' },
      { num: '4242 4242 4242 4242', exp: '00/28', cvc: '424' },
      { num: '4242 4242 4242 4242', exp: '12/28', cvc: '12' },
    ];

    for (let i = 0; i < invalidCases.length; i++) {
      const c = invalidCases[i];
      fireEvent.change(numberInput, { target: { value: c.num } });
      fireEvent.change(expiryInput, { target: { value: c.exp } });
      fireEvent.change(cvcInput, { target: { value: c.cvc } });
      fireEvent.click(confirmBtn);

      await waitFor(() => {
        expect(results.length).toBe(i + 1);
      });

      const res = results[i] as any;
      expect(res?.error?.code).toBe('incomplete_card');
      expect(res?.error?.message).toBe('Complete los datos de la tarjeta de prueba.');
    }

    expect(fetchMock).not.toHaveBeenCalled();
  });

  // =========================================================================
  // 5. MAPEO PCI-SAFE EN confirmCardPayment (COOKIE HTTPONLY, SOLO {resultado}, CERO PAN EN BODY/CONSOLE)
  // =========================================================================
  it('5. confirmCardPayment usa la cookie HttpOnly (credentials:include, sin Bearer) y SOLO {resultado} sin filtrar PAN/vencimiento/CVC en body ni console', async () => {

    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    const infoSpy = vi.spyOn(console, 'info').mockImplementation(() => {});
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    const fetchMock = vi.fn().mockImplementation(async (_url: string, init?: RequestInit) => {
      const parsed = JSON.parse(String(init?.body ?? '{}'));
      const estado = parsed.resultado === 'succeeded' ? 'confirmado' : 'rechazado';
      return {
        ok: true,
        status: 200,
        json: async () => ({ recibido: true, procesado: true, estado }),
      };
    });
    vi.stubGlobal('fetch', fetchMock);

    const results: any[] = [];
    const stripePromise = stripeJs.loadStripe('pk_test_REEMPLAZAR');

    const { container } = render(
      <Elements stripe={stripePromise}>
        <SandboxConfirmHarness
          clientSecret="pi_test_98765_secret_demo999"
          onResult={(r) => results.push(r)}
        />
      </Elements>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('stripe-ready').textContent).toBe('ready');
    });

    const confirmBtn = screen.getByRole('button', { name: 'Confirmar prueba' });

    const scenarios = [
      {
        buttonName: 'Aprobada (4242...4242)',
        expectedResultado: 'succeeded',
        sensitiveTokens: ['4242', '12/28', '424'],
        assertResult: (res: any) => {
          expect(res.error).toBeUndefined();
          expect(res.paymentIntent).toEqual({
            id: 'pi_test_98765',
            status: 'succeeded',
          });
        },
      },
      {
        buttonName: 'Saldo insuficiente (4000...9995)',
        expectedResultado: 'insufficient_funds',
        sensitiveTokens: ['4000', '9995', '12/28'],
        assertResult: (res: any) => {
          expect(res.paymentIntent).toBeUndefined();
          expect(res.error?.code).toBe('card_declined');
          expect(res.error?.decline_code).toBe('insufficient_funds');
        },
      },
      {
        buttonName: 'Rechazada (4000...0002)',
        expectedResultado: 'card_declined',
        sensitiveTokens: ['4000', '0002', '12/28'],
        assertResult: (res: any) => {
          expect(res.paymentIntent).toBeUndefined();
          expect(res.error?.code).toBe('card_declined');
          expect(res.error?.decline_code).toBe('generic_decline');
        },
      },
    ];

    for (let i = 0; i < scenarios.length; i++) {
      const sc = scenarios[i];
      fireEvent.click(screen.getByRole('button', { name: sc.buttonName }));
      fireEvent.click(confirmBtn);

      await waitFor(() => {
        expect(results.length).toBe(i + 1);
      });

      expect(fetchMock).toHaveBeenCalledTimes(i + 1);
      const [calledUrl, calledInit] = fetchMock.mock.calls[i] as [string, RequestInit];

      expect(String(calledUrl)).toMatch(/\/pagos\/pi_test_98765\/sandbox-confirmar$/);
      expect((calledInit?.method ?? '').toUpperCase()).toBe('POST');
      expect(calledInit?.credentials).toBe('include');

      const headersObj = new Headers(calledInit?.headers);
      // S-13: sin header Authorization; la sesión viaja en la cookie HttpOnly.
      expect(headersObj.get('Authorization')).toBeNull();

      const rawBody = String(calledInit?.body ?? '');
      const parsedBody = JSON.parse(rawBody);
      expect(Object.keys(parsedBody)).toEqual(['resultado']);
      expect(parsedBody).toEqual({ resultado: sc.expectedResultado });

      // Cero datos PCI en el body HTTP
      for (const token of [...sc.sensitiveTokens, 'card_number', 'pan', 'cvc', 'expiry']) {
        expect(rawBody.toLowerCase()).not.toContain(token.toLowerCase());
      }

      sc.assertResult(results[i]);
    }

    // Otra tarjeta válida distinta de 4242 y 9995 también mapea a card_declined -> generic_decline
    const numberInput = container.querySelector('#sandbox-card-number') as HTMLInputElement;
    const expiryInput = container.querySelector('#sandbox-card-expiry') as HTMLInputElement;
    const cvcInput = container.querySelector('#sandbox-card-cvc') as HTMLInputElement;
    fireEvent.change(numberInput, { target: { value: '4111 1111 1111 1111' } });
    fireEvent.change(expiryInput, { target: { value: '11/29' } });
    fireEvent.change(cvcInput, { target: { value: '321' } });
    fireEvent.click(confirmBtn);

    await waitFor(() => {
      expect(results.length).toBe(4);
    });
    const [, customInit] = fetchMock.mock.calls[3] as [string, RequestInit];
    expect(JSON.parse(String(customInit?.body))).toEqual({ resultado: 'card_declined' });
    expect(results[3]?.error?.decline_code).toBe('generic_decline');

    // Error HTTP del backend (!response.ok) -> error.code === 'api_error'
    fetchMock.mockResolvedValueOnce({
      ok: false,
      status: 403,
      json: async () => ({ detail: 'Sandbox deshabilitado en producción' }),
    });
    fireEvent.click(screen.getByRole('button', { name: 'Aprobada (4242...4242)' }));
    fireEvent.click(confirmBtn);

    await waitFor(() => {
      expect(results.length).toBe(5);
    });
    expect(results[4]?.error?.code).toBe('api_error');
    expect(results[4]?.error?.decline_code).toBe('generic_decline');
    expect(results[4]?.error?.message).toContain('Sandbox deshabilitado');

    // Cero filtración de datos sensibles de tarjeta en cualquier método de console
    const allConsoleOutput = [
      ...logSpy.mock.calls,
      ...infoSpy.mock.calls,
      ...warnSpy.mock.calls,
      ...errorSpy.mock.calls,
    ]
      .flat()
      .map(String)
      .join(' ');

    for (const sensitive of ['4242', '4000', '4111', '9995', '0002', '12/28', '11/29', '424', '321']) {
      expect(allConsoleOutput).not.toContain(sensitive);
    }
  });
});
