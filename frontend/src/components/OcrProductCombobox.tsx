import React, { useEffect, useId, useState } from 'react';
import { buscarCatalogo, ProductoCatalogo } from '../services/catalog';
import styles from './LeerReceta.module.css';

export interface OcrProductComboboxProps {
  indice: number;
  initialText: string;
  selectedProductId: number | null;
  onSelect: (productId: number | null) => void;
}

const DEBOUNCE_MS = 250;

export const OcrProductCombobox: React.FC<OcrProductComboboxProps> = ({
  indice,
  initialText,
  selectedProductId,
  onSelect,
}) => {
  const listboxId = useId();
  const [query, setQuery] = useState<string>(
    selectedProductId && selectedProductId > 0 ? initialText : '',
  );
  const [hasUserTyped, setHasUserTyped] = useState(false);
  const [options, setOptions] = useState<ProductoCatalogo[]>([]);
  const [open, setOpen] = useState(false);
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    if (!hasUserTyped) return;

    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setOptions([]);
      setOpen(false);
      setSearching(false);
      return;
    }

    let cancelled = false;
    setSearching(true);
    const timer = window.setTimeout(async () => {
      try {
        const response = await buscarCatalogo(trimmed, null, 8);
        if (cancelled) return;
        const items = Array.isArray(response?.items) ? response.items : [];
        setOptions(items);
        setOpen(true);
      } catch {
        if (!cancelled) {
          setOptions([]);
          setOpen(false);
        }
      } finally {
        if (!cancelled) {
          setSearching(false);
        }
      }
    }, DEBOUNCE_MS);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [query, hasUserTyped]);

  const handleChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const nextValue = event.target.value;
    setQuery(nextValue);
    setHasUserTyped(true);
    // Invalida selección previa hasta que el usuario elija una opción del catálogo
    if (selectedProductId !== null) {
      onSelect(null);
    }
  };

  const handleChoose = (product: ProductoCatalogo) => {
    setQuery(product.nombre);
    setHasUserTyped(false);
    setOpen(false);
    setOptions([]);
    onSelect(product.id);
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Escape' && open) {
      event.stopPropagation();
      setOpen(false);
    }
  };

  const isExpanded = open && options.length > 0;

  return (
    <div className={styles.comboboxWrapper}>
      <input
        type="text"
        role="combobox"
        aria-label={`Producto ${indice}`}
        aria-expanded={isExpanded}
        aria-controls={listboxId}
        aria-autocomplete="list"
        value={query}
        onChange={handleChange}
        onKeyDown={handleKeyDown}
        placeholder="Buscar medicamento por nombre..."
        className={styles.comboboxInput}
      />

      {searching && (
        <span className={styles.searchingHint} aria-live="polite">
          Buscando...
        </span>
      )}

      {isExpanded && (
        <ul
          id={listboxId}
          role="listbox"
          aria-label={`Opciones para Producto ${indice}`}
          className={styles.listbox}
        >
          {options.map((product) => (
            <li
              key={product.id}
              role="option"
              aria-selected={selectedProductId === product.id}
              className={styles.option}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => handleChoose(product)}
            >
              <span className={styles.optionName}>{product.nombre}</span>
              {product.componentes && (
                <span className={styles.optionMeta}>{product.componentes}</span>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};
