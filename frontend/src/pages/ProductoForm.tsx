import React, { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Save } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AlertBanner, Button, Card } from '../components/ui';
import { PageMain } from '../layouts/ShellContext';
import {
  actualizarProducto,
  crearProducto,
  getProducto,
  METODOS_ENTREGA,
  ProductoPayload,
} from './BackofficeInventario';
import styles from './ProductoForm.module.css';

function isSafePreviewUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('https://')) return true;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return true;
  if (/^data:image\//i.test(trimmed)) return true;
  return false;
}

export const ProductoForm: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const editando = Boolean(id);

  const [nombre, setNombre] = useState('');
  const [componentes, setComponentes] = useState('');
  const [precioRegular, setPrecioRegular] = useState('');
  const [moneda, setMoneda] = useState('PEN');
  const [descuento, setDescuento] = useState('0');
  const [presentacion, setPresentacion] = useState('');
  const [detalle, setDetalle] = useState('');
  const [imagenUrl, setImagenUrl] = useState('');
  const [contraindicaciones, setContraindicaciones] = useState('');
  const [precauciones, setPrecauciones] = useState('');
  const [reacciones, setReacciones] = useState('');
  const [stockInicial, setStockInicial] = useState('0');
  const [metodos, setMetodos] = useState<string[]>([...METODOS_ENTREGA]);
  const [preciosBajos, setPreciosBajos] = useState(false);
  const [requiereReceta, setRequiereReceta] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);

  const productoQuery = useQuery({
    queryKey: ['inventario-producto', id],
    queryFn: () => getProducto(Number(id)),
    enabled: editando,
  });

  useEffect(() => {
    const producto = productoQuery.data;
    if (!producto) return;
    setNombre(producto.nombre);
    setComponentes(producto.componentes);
    setPrecioRegular(String(producto.precio_regular));
    setMoneda(producto.moneda);
    setDescuento(String(producto.descuento_porcentaje));
    setPresentacion(producto.presentacion);
    setDetalle(producto.detalle);
    setImagenUrl(producto.imagen_url ?? '');
    setContraindicaciones(producto.contraindicaciones ?? '');
    setPrecauciones(producto.precauciones_advertencias ?? '');
    setReacciones(producto.reacciones_adversas ?? '');
    setMetodos(producto.metodos_entrega ?? []);
    setPreciosBajos(producto.precios_bajos);
    setRequiereReceta(producto.requiere_receta);
  }, [productoQuery.data]);

  const alternarMetodo = (metodo: string) => {
    setMetodos((actual) =>
      actual.includes(metodo)
        ? actual.filter((valor) => valor !== metodo)
        : [...actual, metodo],
    );
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    const payload: ProductoPayload = {
      nombre: nombre.trim(),
      componentes: componentes.trim(),
      precio_regular: Number(precioRegular),
      moneda: moneda.trim() || 'PEN',
      descuento_porcentaje: Number(descuento),
      precios_bajos: preciosBajos,
      requiere_receta: requiereReceta,
      presentacion: presentacion.trim(),
      detalle: detalle.trim(),
      imagen_url: imagenUrl.trim() || undefined,
      metodos_entrega: metodos,
      contraindicaciones: contraindicaciones.trim(),
      precauciones_advertencias: precauciones.trim(),
      reacciones_adversas: reacciones.trim(),
    };
    setGuardando(true);
    try {
      if (editando) {
        await actualizarProducto(Number(id), payload);
      } else {
        await crearProducto({ ...payload, stock_disponible: Number(stockInicial) });
      }
      navigate('/backoffice/inventario');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar el producto.');
    } finally {
      setGuardando(false);
    }
  };

  if (editando && productoQuery.isLoading) {
    return (
      <PageMain className={styles.page}>
        <p role="status" className={styles.status}>
          Cargando producto...
        </p>
      </PageMain>
    );
  }
  if (editando && productoQuery.isError) {
    return (
      <PageMain className={styles.page}>
        <AlertBanner variant="error">{(productoQuery.error as Error).message}</AlertBanner>
      </PageMain>
    );
  }

  const showPreview = isSafePreviewUrl(imagenUrl);

  return (
    <PageMain className={styles.page}>
      <Link to="/backoffice/inventario" className={styles.backLink}>
        <ArrowLeft size={16} strokeWidth={1.75} aria-hidden={true} />
        Volver al inventario
      </Link>

      <Card as="section" className={styles.card}>
        <div className={styles.header}>
          <h1 className={styles.title}>{editando ? 'Editar producto' : 'Nuevo producto'}</h1>
          <p className={styles.help}>
            Mantén la ficha comercial, clínica y sanitaria actualizada para la operación de
            contingencia.
          </p>
        </div>

        <form onSubmit={handleSubmit} className={styles.form} noValidate>
          <section className={styles.block} aria-labelledby="bloque-identificacion">
            <h2 id="bloque-identificacion" className={styles.blockTitle}>
              Identificación y precios
            </h2>

            <div className={styles.gridTwo}>
              <div className={styles.field}>
                <label htmlFor="nombre" className={styles.label}>
                  Nombre
                </label>
                <input
                  id="nombre"
                  name="nombre"
                  type="text"
                  value={nombre}
                  onChange={(event) => setNombre(event.target.value)}
                  className={styles.input}
                />
              </div>

              <div className={styles.field}>
                <label htmlFor="componentes" className={styles.label}>
                  Componentes
                </label>
                <input
                  id="componentes"
                  name="componentes"
                  type="text"
                  value={componentes}
                  onChange={(event) => setComponentes(event.target.value)}
                  className={styles.input}
                />
              </div>

              <div className={styles.field}>
                <label htmlFor="precio_regular" className={styles.label}>
                  Precio regular
                </label>
                <input
                  id="precio_regular"
                  name="precio_regular"
                  type="number"
                  step="0.01"
                  min="0"
                  value={precioRegular}
                  onChange={(event) => setPrecioRegular(event.target.value)}
                  className={`${styles.input} tabular-nums`}
                />
              </div>

              <div className={styles.field}>
                <label htmlFor="moneda" className={styles.label}>
                  Moneda
                </label>
                <input
                  id="moneda"
                  name="moneda"
                  type="text"
                  value={moneda}
                  onChange={(event) => setMoneda(event.target.value)}
                  className={styles.input}
                />
              </div>

              <div className={styles.field}>
                <label htmlFor="descuento_porcentaje" className={styles.label}>
                  Descuento (%)
                </label>
                <input
                  id="descuento_porcentaje"
                  name="descuento_porcentaje"
                  type="number"
                  step="0.01"
                  min="0"
                  max="100"
                  value={descuento}
                  onChange={(event) => setDescuento(event.target.value)}
                  className={`${styles.input} tabular-nums`}
                />
              </div>

              {!editando && (
                <div className={styles.field}>
                  <label htmlFor="stock_disponible" className={styles.label}>
                    Stock inicial
                  </label>
                  <input
                    id="stock_disponible"
                    name="stock_disponible"
                    type="number"
                    min="0"
                    step="1"
                    value={stockInicial}
                    onChange={(event) => setStockInicial(event.target.value)}
                    className={`${styles.input} tabular-nums`}
                  />
                </div>
              )}

              <div className={styles.field}>
                <label htmlFor="presentacion" className={styles.label}>
                  Presentación
                </label>
                <input
                  id="presentacion"
                  name="presentacion"
                  type="text"
                  value={presentacion}
                  onChange={(event) => setPresentacion(event.target.value)}
                  className={styles.input}
                />
              </div>

              <div className={styles.field}>
                <label htmlFor="imagen_url" className={styles.label}>
                  Imagen URL
                </label>
                <input
                  id="imagen_url"
                  name="imagen_url"
                  type="text"
                  value={imagenUrl}
                  onChange={(event) => setImagenUrl(event.target.value)}
                  className={styles.input}
                />
                {showPreview && (
                  <div className={styles.previewBox}>
                    <img
                      src={imagenUrl.trim()}
                      alt="Vista previa de imagen del producto"
                      referrerPolicy="no-referrer"
                      className={styles.previewImage}
                    />
                  </div>
                )}
              </div>
            </div>

            <div className={styles.field}>
              <label htmlFor="detalle" className={styles.label}>
                Detalle
              </label>
              <textarea
                id="detalle"
                name="detalle"
                value={detalle}
                onChange={(event) => setDetalle(event.target.value)}
                className={styles.textarea}
              />
            </div>
          </section>

          <section className={styles.block} aria-labelledby="bloque-reglas">
            <h2 id="bloque-reglas" className={styles.blockTitle}>
              Reglas comerciales, receta y entrega
            </h2>

            <div className={styles.gridTwo}>
              <fieldset className={styles.fieldset}>
                <legend className={styles.legend}>Métodos de entrega</legend>
                {METODOS_ENTREGA.map((metodo) => (
                  <label key={metodo} htmlFor={`metodo-${metodo}`} className={styles.check}>
                    <input
                      id={`metodo-${metodo}`}
                      name="metodos_entrega"
                      type="checkbox"
                      value={metodo}
                      checked={metodos.includes(metodo)}
                      onChange={() => alternarMetodo(metodo)}
                    />
                    {metodo === 'delivery' ? 'Delivery' : 'Retiro en botica'}
                  </label>
                ))}
              </fieldset>

              <div className={styles.checksColumn}>
                <label htmlFor="precios_bajos" className={styles.check}>
                  <input
                    id="precios_bajos"
                    name="precios_bajos"
                    type="checkbox"
                    checked={preciosBajos}
                    onChange={(event) => setPreciosBajos(event.target.checked)}
                  />
                  Precios bajos
                </label>

                <label htmlFor="requiere_receta" className={styles.check}>
                  <input
                    id="requiere_receta"
                    name="requiere_receta"
                    type="checkbox"
                    checked={requiereReceta}
                    onChange={(event) => setRequiereReceta(event.target.checked)}
                  />
                  Requiere receta
                </label>
              </div>
            </div>
          </section>

          <section className={styles.block} aria-labelledby="bloque-clinica">
            <h2 id="bloque-clinica" className={styles.blockTitle}>
              Información clínica
            </h2>

            <div className={styles.field}>
              <label htmlFor="contraindicaciones" className={styles.label}>
                Contraindicaciones
              </label>
              <textarea
                id="contraindicaciones"
                name="contraindicaciones"
                value={contraindicaciones}
                onChange={(event) => setContraindicaciones(event.target.value)}
                className={styles.textarea}
              />
            </div>

            <div className={styles.field}>
              <label htmlFor="precauciones_advertencias" className={styles.label}>
                Precauciones y advertencias
              </label>
              <textarea
                id="precauciones_advertencias"
                name="precauciones_advertencias"
                value={precauciones}
                onChange={(event) => setPrecauciones(event.target.value)}
                className={styles.textarea}
              />
            </div>

            <div className={styles.field}>
              <label htmlFor="reacciones_adversas" className={styles.label}>
                Reacciones adversas
              </label>
              <textarea
                id="reacciones_adversas"
                name="reacciones_adversas"
                value={reacciones}
                onChange={(event) => setReacciones(event.target.value)}
                className={styles.textarea}
              />
            </div>
          </section>

          {error && <AlertBanner variant="error">{error}</AlertBanner>}

          <Button type="submit" disabled={guardando} className={styles.submitButton}>
            <Save size={16} strokeWidth={1.75} aria-hidden={true} />
            {editando ? 'Guardar cambios' : 'Guardar producto'}
          </Button>
        </form>
      </Card>
    </PageMain>
  );
};

export default ProductoForm;
