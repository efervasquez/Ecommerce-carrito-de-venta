import React, { useEffect, useId } from 'react';
import { X } from 'lucide-react';
import styles from './ModalDialog.module.css';

export interface ModalDialogProps {
  open: boolean;
  onClose?: () => void;
  title?: string;
  ariaLabel?: string;
  ariaLabelledBy?: string;
  'aria-label'?: string;
  'aria-labelledby'?: string;
  className?: string;
  children: React.ReactNode;
}

export const ModalDialog: React.FC<ModalDialogProps> = ({
  open,
  onClose,
  title,
  ariaLabel,
  ariaLabelledBy,
  'aria-label': nativeAriaLabel,
  'aria-labelledby': nativeAriaLabelledBy,
  className,
  children,
}) => {
  const generatedTitleId = useId();

  useEffect(() => {
    if (!open || !onClose) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const resolvedLabelledBy =
    ariaLabelledBy ?? nativeAriaLabelledBy ?? (title ? generatedTitleId : undefined);
  const resolvedLabel =
    resolvedLabelledBy ? undefined : (ariaLabel ?? nativeAriaLabel ?? 'Diálogo');
  const dialogClasses = [styles.dialog, className].filter(Boolean).join(' ');

  return (
    <div className={styles.backdrop}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={resolvedLabel}
        aria-labelledby={resolvedLabelledBy}
        className={dialogClasses}
      >
        {(title || onClose) && (
          <div className={styles.header}>
            {title ? (
              <h2 id={generatedTitleId} className={styles.title}>
                {title}
              </h2>
            ) : (
              <span />
            )}
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                aria-label="Cerrar diálogo"
                className={styles.closeButton}
              >
                <X size={18} strokeWidth={1.75} aria-hidden={true} />
              </button>
            )}
          </div>
        )}
        <div className={styles.body}>{children}</div>
      </div>
    </div>
  );
};
