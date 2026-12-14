/* Puente local a Stripe.js cargado desde js.stripe.com (CSP ya autorizado) con
 * modo Sandbox Demo local PCI-safe (KAN-33). Nunca envía ni loguea PAN/vencimiento/CVC. */
export interface StripeLike {
  confirmPayment: (...args: any[]) => Promise<any>;
  confirmCardPayment: (...args: any[]) => Promise<any>;
  createPaymentMethod: (...args: any[]) => Promise<any>;
  elements: (...args: any[]) => any;
}

export type SandboxResultado = 'succeeded' | 'insufficient_funds' | 'card_declined';

export interface SandboxCardValues {
  number: string;
  expiry: string;
  cvc: string;
}

declare global {
  interface Window {
    Stripe?: (publishableKey: string) => StripeLike;
  }
}

const API_BASE_URL = import.meta.env.VITE_API_URL || '/api/v1';

const EMPTY_CARD: SandboxCardValues = {
  number: '',
  expiry: '',
  cvc: '',
};

let sandboxCardState: SandboxCardValues = { ...EMPTY_CARD };

export function setSandboxCardValues(values: SandboxCardValues): void {
  sandboxCardState = { ...values };
}

export function getSandboxCardValues(): SandboxCardValues {
  return { ...sandboxCardState };
}

export function resetSandboxCardValues(): void {
  sandboxCardState = { ...EMPTY_CARD };
}

export function isSandboxPublishableKey(publishableKey?: string | null): boolean {
  if (!publishableKey || !publishableKey.trim()) {
    return true;
  }
  const trimmed = publishableKey.trim();
  return trimmed === 'pk_test_placeholder' || trimmed.includes('REEMPLAZAR');
}

function validateCardInputs(card: SandboxCardValues): string | null {
  const digits = card.number.replace(/\D/g, '');
  if (!/^\d{13,19}$/.test(digits)) {
    return null;
  }
  if (!/^(0[1-9]|1[0-2])\s*\/\s*(\d{2})$/.test(card.expiry.trim())) {
    return null;
  }
  if (!/^\d{3,4}$/.test(card.cvc.trim())) {
    return null;
  }
  return digits;
}

function mapDigitsToSandboxResultado(digits: string): SandboxResultado {
  if (digits === '4242424242424242') {
    return 'succeeded';
  }
  if (digits === '4000000000009995') {
    return 'insufficient_funds';
  }
  return 'card_declined';
}

function createSandboxStripeClient(): StripeLike {
  const confirmCardPayment = async (
    clientSecret: string,
    data?: { payment_method?: { card?: Partial<SandboxCardValues> } },
  ) => {
    const paymentIntentId = String(clientSecret || '').split('_secret_')[0].trim();
    const passedCard = data?.payment_method?.card;
    const fallbackCard = getSandboxCardValues();

    const candidate: SandboxCardValues = {
      number: typeof passedCard?.number === 'string' ? passedCard.number : fallbackCard.number,
      expiry: typeof passedCard?.expiry === 'string' ? passedCard.expiry : fallbackCard.expiry,
      cvc: typeof passedCard?.cvc === 'string' ? passedCard.cvc : fallbackCard.cvc,
    };

    const digits = validateCardInputs(candidate);
    if (!paymentIntentId || !digits) {
      return {
        error: {
          code: 'incomplete_card',
          message: 'Complete los datos de la tarjeta de prueba.',
        },
      };
    }

    const resultado = mapDigitsToSandboxResultado(digits);
    const token =
      typeof localStorage !== 'undefined' ? localStorage.getItem('access_token') : null;
    const headers: HeadersInit = {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    };

    const response = await fetch(
      `${API_BASE_URL}/pagos/${encodeURIComponent(paymentIntentId)}/sandbox-confirmar`,
      {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify({ resultado }),
      },
    );

    if (!response.ok) {
      let detail = '';
      try {
        const errBody = (await response.json()) as { detail?: string };
        if (errBody && typeof errBody.detail === 'string') {
          detail = errBody.detail;
        }
      } catch {
        // Ignorar cuerpos no JSON
      }
      return {
        error: {
          code: 'api_error',
          decline_code: 'generic_decline',
          message: detail || 'No se pudo confirmar el pago sandbox.',
        },
      };
    }

    if (resultado === 'succeeded') {
      return {
        paymentIntent: {
          id: paymentIntentId,
          status: 'succeeded',
        },
      };
    }

    if (resultado === 'insufficient_funds') {
      return {
        error: {
          code: 'card_declined',
          decline_code: 'insufficient_funds',
          message: 'Saldo insuficiente',
        },
      };
    }

    return {
      error: {
        code: 'card_declined',
        decline_code: 'generic_decline',
        message: 'Tarjeta rechazada',
      },
    };
  };

  return {
    confirmCardPayment,
    confirmPayment: async (params: { clientSecret: string; elements?: any }) =>
      confirmCardPayment(params?.clientSecret, {
        payment_method: { card: params?.elements?.getElement?.() },
      }),
    createPaymentMethod: async () => ({
      paymentMethod: { id: 'pm_test_sandbox' },
    }),
    elements: () => ({
      getElement: () => getSandboxCardValues(),
    }),
  };
}

export function loadStripe(publishableKey: string): Promise<StripeLike | null> {
  const arnes = (globalThis as any).__hu07Stripe as StripeLike | undefined;
  if (arnes) {
    return Promise.resolve(arnes);
  }
  if (isSandboxPublishableKey(publishableKey)) {
    return Promise.resolve(createSandboxStripeClient());
  }
  if (typeof window === 'undefined' || !window.Stripe) {
    return Promise.resolve(null);
  }
  return Promise.resolve(window.Stripe(publishableKey));
}
