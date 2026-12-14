import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { loadStripe } from '@stripe/stripe-js';
import { CardElement, Elements, useElements, useStripe } from '@stripe/react-stripe-js';
import { ArrowLeft, CheckCircle2, CreditCard, Lock } from 'lucide-react';
import { Link } from 'react-router-dom';
import { AlertBanner, Badge, Button, Card } from '../components/ui';
import { PageMain } from '../layouts/ShellContext';
import { CartItem, getCart } from '../services/cart';
import {
  createDireccion,
  getDirecciones,
  getPagoEstado,
  getZonas,
  iniciarCheckout,
  PagosApiError,
  PedidoResumen,
} from '../services/pagos';
import styles from './Checkout.module.css';

const MSG_INSUFFICIENT =
  'Su pago fue rechazado por saldo insuficiente. Por favor intente con otra tarjeta';
const MSG_OTHER = 'El pago no pudo procesarse. Por favor intente con otra tarjeta';

const stripePromise = loadStripe(
  import.meta.env.VITE_STRIPE_PUBLISHABLE_KEY || 'pk_test_placeholder',
);

const esperar = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function isStripeSandboxMode(): boolean {
  const mode = import.meta.env.VITE_STRIPE_MODE;
  const key = import.meta.env.VITE_STRIPE_PUBLISHABLE_KEY || 'pk_test_placeholder';
  if (mode === 'live') return false;
  if (key.startsWith('pk_live_')) return false;
  return true;
}

interface FormProps {
  total: number;
  items: CartItem[];
  recargarCarrito: () => void;
  onConfirmado: (pedido: PedidoResumen) => void;
}

const CheckoutForm: React.FC<FormProps> = ({
  total,
  items,
  recargarCarrito,
  onConfirmado,
}) => {
  const stripe = useStripe();
  const elements = useElements();
  const zonasQuery = useQuery({ queryKey: ['zonas'], queryFn: getZonas });
  const direccionesQuery = useQuery({ queryKey: ['direcciones'], queryFn: getDirecciones });
  const [metodo, setMetodo] = useState<'retiro' | 'delivery'>('retiro');
  const [zonaId, setZonaId] = useState<number | null>(null);
  const [direccionId, setDireccionId] = useState<number | null>(null);
  const [nuevaDireccion, setNuevaDireccion] = useState(false);
  const [linea1, setLinea1] = useState('');
  const [telefono, setTelefono] = useState('');
  const [estado, setEstado] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const showSandboxBadge = isStripeSandboxMode();

  const pagar = async () => {
    setError(null);
    setEstado('Procesando pago...');
    try {
      let idDireccion = direccionId;
      if (metodo === 'delivery' && nuevaDireccion) {
        const zona = zonaId ?? zonasQuery.data?.[0]?.id;
        if (!zona || !linea1 || !telefono) {
          setError('Debe completar los datos requeridos.');
          setEstado(null);
          return;
        }
        const creada = await createDireccion({
          direccion_linea1: linea1,
          telefono_contacto: telefono,
          zona_id: zona,
        });
        idDireccion = creada.id;
      }

      const checkout = await iniciarCheckout({
        metodo_entrega: metodo,
        ...(metodo === 'delivery' && idDireccion ? { direccion_id: idDireccion } : {}),
      });

      const result = stripe?.confirmCardPayment
        ? await stripe.confirmCardPayment(checkout.client_secret, {
            payment_method: { card: elements?.getElement?.(CardElement) },
          })
        : await stripe?.confirmPayment?.({
            clientSecret: checkout.client_secret,
            elements,
          });

      if (result?.error) {
        const decline = result.error.decline_code ?? result.error.code;
        setError(decline === 'insufficient_funds' ? MSG_INSUFFICIENT : MSG_OTHER);
        setEstado(null);
        recargarCarrito();
        return;
      }

      for (let intento = 0; intento < 20; intento += 1) {
        await esperar(250);
        const estadoPago = await getPagoEstado(checkout.payment_intent_id);
        if (estadoPago.estado === 'confirmado' && estadoPago.pedido) {
          onConfirmado(estadoPago.pedido);
          setEstado(null);
          return;
        }
        if (estadoPago.estado === 'rechazado') {
          setError(MSG_OTHER);
          setEstado(null);
          recargarCarrito();
          return;
        }
      }
      setError(MSG_OTHER);
      setEstado(null);
    } catch (err) {
      if (err instanceof PagosApiError && (err.status === 429 || err.status === 409)) {
        setError(err.detail);
      } else {
        setError(MSG_OTHER);
      }
      setEstado(null);
      recargarCarrito();
    }
  };

  const zonas = zonasQuery.data ?? [];
  const direcciones = direccionesQuery.data ?? [];

  return (
    <section className={styles.page}>
      <div className={styles.headerRow}>
        <h1 className={styles.title}>Finalizar compra</h1>
        {showSandboxBadge && <Badge variant="warning">Modo Pruebas</Badge>}
      </div>

      <div className={styles.layout}>
        <div className={styles.mainColumn}>
          <Card className={styles.sectionCard}>
            <fieldset className={styles.fieldset}>
              <legend className={styles.legend}>Entrega</legend>
              <div className={styles.radioGroup}>
                <label
                  className={[
                    styles.radioOption,
                    metodo === 'retiro' ? styles.radioOptionSelected : undefined,
                  ]
                    .filter(Boolean)
                    .join(' ')}
                >
                  <input
                    type="radio"
                    name="metodo"
                    checked={metodo === 'retiro'}
                    onChange={() => setMetodo('retiro')}
                  />
                  En botica
                </label>
                <label
                  className={[
                    styles.radioOption,
                    metodo === 'delivery' ? styles.radioOptionSelected : undefined,
                  ]
                    .filter(Boolean)
                    .join(' ')}
                >
                  <input
                    type="radio"
                    name="metodo"
                    checked={metodo === 'delivery'}
                    onChange={() => setMetodo('delivery')}
                  />
                  A domicilio
                </label>
              </div>
            </fieldset>

            {metodo === 'delivery' && (
              <div className={styles.deliveryFields}>
                <div className={styles.fieldGroup}>
                  <label htmlFor="zona" className={styles.fieldLabel}>
                    Zona
                  </label>
                  <select
                    id="zona"
                    value={zonaId ?? ''}
                    onChange={(e) => setZonaId(Number(e.target.value))}
                    className={styles.select}
                  >
                    <option value="">Seleccione una zona</option>
                    {zonas.map((zona) => (
                      <option key={zona.id} value={zona.id}>
                        {zona.nombre} - {zona.distrito}
                      </option>
                    ))}
                  </select>
                </div>

                <div className={styles.fieldGroup}>
                  <label htmlFor="direccion" className={styles.fieldLabel}>
                    Dirección existente
                  </label>
                  <select
                    id="direccion"
                    value={direccionId ?? ''}
                    onChange={(e) => setDireccionId(Number(e.target.value))}
                    className={styles.select}
                  >
                    <option value="">Seleccione una dirección</option>
                    {direcciones.map((direccion) => (
                      <option key={direccion.id} value={direccion.id}>
                        {direccion.direccion_linea1}
                      </option>
                    ))}
                  </select>
                </div>

                <label className={styles.checkboxLabel}>
                  <input
                    type="checkbox"
                    checked={nuevaDireccion}
                    onChange={(e) => setNuevaDireccion(e.target.checked)}
                  />
                  Nueva dirección
                </label>

                {nuevaDireccion && (
                  <div className={styles.newAddressBox}>
                    <div className={styles.fieldGroup}>
                      <label htmlFor="linea1" className={styles.fieldLabel}>
                        Dirección
                      </label>
                      <input
                        id="linea1"
                        value={linea1}
                        onChange={(e) => setLinea1(e.target.value)}
                        className={styles.textInput}
                      />
                    </div>
                    <div className={styles.fieldGroup}>
                      <label htmlFor="telefono" className={styles.fieldLabel}>
                        Teléfono de contacto
                      </label>
                      <input
                        id="telefono"
                        value={telefono}
                        onChange={(e) => setTelefono(e.target.value)}
                        className={styles.textInput}
                      />
                    </div>
                  </div>
                )}
              </div>
            )}
          </Card>

          <Card className={styles.sectionCard}>
            <h2 className={styles.sectionHeading}>
              <CreditCard size={20} strokeWidth={1.75} aria-hidden={true} />
              Pago con tarjeta
            </h2>

            <div aria-label="Tarjeta" className={styles.cardElementBox}>
              <CardElement />
            </div>

            <p className={styles.stripeHint}>
              <Lock size={14} strokeWidth={1.75} aria-hidden={true} />
              Datos procesados de forma cifrada por Stripe.
            </p>

            {estado && <AlertBanner variant="info" role="status">{estado}</AlertBanner>}
            {error && <AlertBanner variant="error">{error}</AlertBanner>}

            <div className={styles.actions}>
              <Button
                type="button"
                onClick={pagar}
                disabled={Boolean(estado)}
                className={styles.payButton}
              >
                Pagar ahora
              </Button>
              <Link to="/carrito" className={styles.backLink}>
                <ArrowLeft size={16} strokeWidth={1.75} aria-hidden={true} />
                Volver al carrito
              </Link>
            </div>
          </Card>
        </div>

        <aside className={styles.summaryColumn} aria-label="Resumen del pedido">
          <Card className={styles.sectionCard}>
            <h2 className={styles.sectionHeading}>Resumen del pedido</h2>

            {items.length > 0 && (
              <ul className={styles.itemsList}>
                {items.map((item) => (
                  <li key={item.producto_id} className={styles.itemRow}>
                    <span aria-label="producto carrito" className={styles.itemName}>
                      {item.nombre}
                    </span>
                    <span className={`${styles.itemMeta} tabular-nums`}>
                      x {item.cantidad} · S/ {item.subtotal.toFixed(2)}
                    </span>
                  </li>
                ))}
              </ul>
            )}

            <p aria-label="total" className={`${styles.totalText} tabular-nums`}>
              Total: S/ {total.toFixed(2)}
            </p>

            <p className={styles.policyNote}>
              Tu reserva de stock se mantiene vigente por 24 horas. Las compras confirmadas no
              admiten reembolsos de dinero; solo reposición física por mal estado.
            </p>
          </Card>
        </aside>
      </div>
    </section>
  );
};

export const Checkout: React.FC = () => {
  const cartQuery = useQuery({ queryKey: ['carrito'], queryFn: getCart });
  const [confirmado, setConfirmado] = useState<PedidoResumen | null>(null);

  if (cartQuery.isLoading) {
    return (
      <PageMain className={styles.page}>
        <p role="status" className={styles.status}>
          Cargando carrito...
        </p>
      </PageMain>
    );
  }

  const items = [
    ...(cartQuery.data?.items_oferta ?? []),
    ...(cartQuery.data?.items_regulares ?? []),
  ];
  const total = cartQuery.data?.total ?? 0;

  if (confirmado) {
    return (
      <PageMain className={styles.page}>
        <Card as="section" className={styles.confirmedCard}>
          <Badge
            variant="registrado"
            icon={<CheckCircle2 size={14} strokeWidth={1.75} aria-hidden={true} />}
          >
            {confirmado.estado || 'Registrado'}
          </Badge>
          <h1 className={styles.title}>¡Pago confirmado!</h1>
          <p className={styles.orderCode}>{`#${confirmado.numero}`}</p>
          <p className={`${styles.confirmedAmount} tabular-nums`}>
            {`S/ ${confirmado.monto.toFixed(2)}`}
          </p>
          <Link to={`/pedidos/${confirmado.numero}`} className={styles.detailLink}>
            Ver detalle del pedido
          </Link>
        </Card>
      </PageMain>
    );
  }

  return (
    <PageMain className={styles.page}>
      <Elements stripe={stripePromise}>
        <CheckoutForm
          total={total}
          items={items}
          recargarCarrito={() => cartQuery.refetch()}
          onConfirmado={setConfirmado}
        />
      </Elements>
    </PageMain>
  );
};

export default Checkout;
