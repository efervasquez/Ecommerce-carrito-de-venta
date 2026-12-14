import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  getSandboxCardValues,
  resetSandboxCardValues,
  setSandboxCardValues,
} from './stripe-js';
import styles from './SandboxCardElement.module.css';

const StripeContext = createContext<any>(null);

interface TestCardPreset {
  label: string;
  number: string;
  expiry: string;
  cvc: string;
}

const TEST_CARD_PRESETS: TestCardPreset[] = [
  {
    label: 'Aprobada (4242...4242)',
    number: '4242 4242 4242 4242',
    expiry: '12/28',
    cvc: '424',
  },
  {
    label: 'Saldo insuficiente (4000...9995)',
    number: '4000 0000 0000 9995',
    expiry: '12/28',
    cvc: '995',
  },
  {
    label: 'Rechazada (4000...0002)',
    number: '4000 0000 0000 0002',
    expiry: '12/28',
    cvc: '002',
  },
];

export const Elements: React.FC<any> = ({ stripe, children }) => {
  const [instance, setInstance] = useState<any>(() =>
    stripe && typeof stripe.then !== 'function' ? stripe : null,
  );
  useEffect(() => {
    let vigente = true;
    Promise.resolve(stripe).then((value) => {
      if (vigente) setInstance(value);
    });
    return () => {
      vigente = false;
    };
  }, [stripe]);
  return <StripeContext.Provider value={instance}>{children}</StripeContext.Provider>;
};

export const CardElement: React.FC = () => {
  const [number, setNumber] = useState('');
  const [expiry, setExpiry] = useState('');
  const [cvc, setCvc] = useState('');

  useEffect(() => {
    setSandboxCardValues({ number, expiry, cvc });
  }, [number, expiry, cvc]);

  useEffect(() => () => resetSandboxCardValues(), []);

  const updateFields = (nextNumber: string, nextExpiry: string, nextCvc: string) => {
    setNumber(nextNumber);
    setExpiry(nextExpiry);
    setCvc(nextCvc);
    setSandboxCardValues({ number: nextNumber, expiry: nextExpiry, cvc: nextCvc });
  };

  return (
    <div aria-label="Número de tarjeta" className={styles.container}>
      <div className={styles.header}>
        <p className={styles.title}>Tarjeta de prueba (Sandbox Demo)</p>
        <p className={styles.hint}>
          Los datos se validan solo en tu navegador y nunca se envían al servidor.
        </p>
      </div>

      <div className={styles.presets} role="group" aria-label="Tarjetas rápidas de prueba">
        {TEST_CARD_PRESETS.map((preset) => (
          <button
            key={preset.label}
            type="button"
            onClick={() => updateFields(preset.number, preset.expiry, preset.cvc)}
            className={styles.presetButton}
          >
            {preset.label}
          </button>
        ))}
      </div>

      <div className={styles.fieldsGrid}>
        <div className={`${styles.fieldGroup} ${styles.fieldFull}`}>
          <label htmlFor="sandbox-card-number" className={styles.label}>
            Número de tarjeta
          </label>
          <input
            id="sandbox-card-number"
            name="sandbox_card_number"
            type="text"
            autoComplete="off"
            inputMode="numeric"
            placeholder="4242 4242 4242 4242"
            value={number}
            onChange={(event) => updateFields(event.target.value, expiry, cvc)}
            className={`${styles.input} tabular-nums`}
          />
        </div>

        <div className={styles.fieldGroup}>
          <label htmlFor="sandbox-card-expiry" className={styles.label}>
            Vencimiento (MM/AA)
          </label>
          <input
            id="sandbox-card-expiry"
            name="sandbox_card_expiry"
            type="text"
            autoComplete="off"
            inputMode="numeric"
            placeholder="12/28"
            value={expiry}
            onChange={(event) => updateFields(number, event.target.value, cvc)}
            className={`${styles.input} tabular-nums`}
          />
        </div>

        <div className={styles.fieldGroup}>
          <label htmlFor="sandbox-card-cvc" className={styles.label}>
            CVC
          </label>
          <input
            id="sandbox-card-cvc"
            name="sandbox_card_cvc"
            type="text"
            autoComplete="off"
            inputMode="numeric"
            placeholder="424"
            value={cvc}
            onChange={(event) => updateFields(number, expiry, event.target.value)}
            className={`${styles.input} tabular-nums`}
          />
        </div>
      </div>
    </div>
  );
};

export const PaymentElement: React.FC = () => <CardElement />;

export function useStripe(): any {
  return useContext(StripeContext);
}

export function useElements(): any {
  return { getElement: () => getSandboxCardValues() };
}
