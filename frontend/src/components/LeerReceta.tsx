import React, { useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { FileText, ShieldCheck, Upload } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertBanner, Badge, Button, Card, ModalDialog } from './ui';
import { OcrProductCombobox } from './OcrProductCombobox';
import {
  confirmarJob,
  Faltante,
  getJob,
  ItemSugerido,
  JobEstado,
  OcrApiError,
  subirReceta,
} from '../services/ocr';
import { useAuthStore } from '../store/useAuthStore';
import styles from './LeerReceta.module.css';

const MSG_ERROR = 'No se pudo procesar la receta. Intenta nuevamente';
const MSG_LOGIN = 'Inicia sesión para leer tu receta médica.';
const POLL_MS = 1500;
const MAX_INTENTOS = 15;

interface SelectedFilePreview {
  name: string;
  size: number;
  isPdf: boolean;
  previewDataUrl: string | null;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const LeerReceta: React.FC = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const usuario = useAuthStore((state) => state.usuario);
  const inputRef = useRef<HTMLInputElement>(null);
  const [jobId, setJobId] = useState<number | null>(null);
  const [procesando, setProcesando] = useState(false);
  const [mensaje, setMensaje] = useState<string | null>(null);
  const [faltantes, setFaltantes] = useState<Faltante[]>([]);
  const [sugeridos, setSugeridos] = useState<ItemSugerido[]>([]);
  const [modal, setModal] = useState(false);
  const [selectedFile, setSelectedFile] = useState<SelectedFilePreview | null>(null);

  useEffect(() => {
    if (jobId === null) return;
    let cancelado = false;
    const aplicar = (estado: JobEstado) => {
      if (estado.estado === 'completado') {
        queryClient.invalidateQueries({ queryKey: ['carrito'] });
        setMensaje(null);
        navigate('/carrito');
      } else if (estado.estado === 'requiere_validacion') {
        setSugeridos(estado.items_sugeridos ?? []);
        setMensaje(estado.mensaje ?? MSG_ERROR);
        setModal(true);
      } else if (estado.estado === 'sin_stock') {
        setFaltantes(estado.faltantes ?? []);
        setMensaje(estado.mensaje ?? MSG_ERROR);
      } else {
        setMensaje(estado.mensaje ?? MSG_ERROR);
      }
      setProcesando(false);
    };
    (async () => {
      for (let intento = 0; intento < MAX_INTENTOS && !cancelado; intento += 1) {
        await new Promise((resolve) => setTimeout(resolve, POLL_MS));
        if (cancelado) return;
        try {
          const estado = await getJob(jobId);
          if (estado.estado !== 'procesando') {
            aplicar(estado);
            return;
          }
        } catch (error) {
          if (!cancelado) {
            setMensaje(error instanceof Error ? error.message : MSG_ERROR);
            setProcesando(false);
          }
          return;
        }
      }
      if (!cancelado) {
        setMensaje(MSG_ERROR);
        setProcesando(false);
      }
    })();
    return () => {
      cancelado = true;
    };
  }, [jobId, navigate, queryClient]);

  const prepararVistaPrevia = (archivo: File) => {
    const isPdf =
      archivo.type === 'application/pdf' || archivo.name.toLowerCase().endsWith('.pdf');
    const isImage =
      !isPdf &&
      (archivo.type.startsWith('image/') || /\.(jpe?g|png|webp|gif)$/i.test(archivo.name));

    setSelectedFile({
      name: archivo.name,
      size: archivo.size,
      isPdf,
      previewDataUrl: null,
    });

    // DT-06 / ADR-0021 §6: usar FileReader.readAsDataURL() (esquema data: permitido en CSP)
    if (isImage && typeof FileReader !== 'undefined') {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string' && reader.result.startsWith('data:image/')) {
          setSelectedFile((prev) =>
            prev && prev.name === archivo.name
              ? { ...prev, previewDataUrl: reader.result as string }
              : prev,
          );
        }
      };
      reader.readAsDataURL(archivo);
    }
  };

  const subir = async (archivo: File | undefined) => {
    if (!archivo) return;
    prepararVistaPrevia(archivo);
    setMensaje(null);
    setFaltantes([]);
    setProcesando(true);
    try {
      const job = await subirReceta(archivo);
      setJobId(job.job_id);
    } catch (error) {
      setProcesando(false);
      setMensaje(error instanceof Error ? error.message : MSG_ERROR);
    }
  };

  const cancelarModal = () => {
    setModal(false);
  };

  const confirmDisabled =
    sugeridos.length === 0 ||
    sugeridos.some((item) => !item.producto_id || item.producto_id <= 0);

  const confirmar = async () => {
    if (jobId === null || confirmDisabled) return;
    try {
      const estado = await confirmarJob(
        jobId,
        sugeridos.map((item) => ({
          producto_id: Number(item.producto_id),
          cantidad: Number(item.cantidad),
        })),
      );
      setModal(false);
      // Blindaje PA-03: solo navegar a /carrito si el servidor confirmó estado === 'completado'
      if (estado.estado === 'completado') {
        queryClient.invalidateQueries({ queryKey: ['carrito'] });
        setMensaje(null);
        setFaltantes([]);
        navigate('/carrito');
      } else if (estado.estado === 'sin_stock') {
        setFaltantes(estado.faltantes ?? []);
        setMensaje(estado.mensaje ?? MSG_ERROR);
      } else {
        setMensaje(estado.mensaje ?? MSG_ERROR);
      }
    } catch (error) {
      if (error instanceof OcrApiError && error.body?.estado === 'sin_stock') {
        setModal(false);
        setFaltantes(error.body.faltantes ?? []);
        setMensaje(error.body.mensaje ?? MSG_ERROR);
      } else {
        setMensaje(error instanceof Error ? error.message : MSG_ERROR);
      }
    }
  };

  return (
    <Card as="section" aria-label="Leer receta" className={styles.card}>
      <div className={styles.header}>
        <div className={styles.titleRow}>
          <Badge variant="receta">Rx</Badge>
          <h2 className={styles.title}>Leer receta</h2>
        </div>
        <p className={styles.description}>
          Adjunta una fotografía (JPG, PNG) o archivo PDF de tu receta médica para validar
          existencias y llevar tus medicamentos directo al carrito.
        </p>
      </div>

      {!usuario && (
        <AlertBanner variant="info" role="status">
          <div className={styles.loginNotice}>
            <span>{MSG_LOGIN}</span>
            <Link to="/login" className={styles.loginLink}>
              Iniciar sesión
            </Link>
          </div>
        </AlertBanner>
      )}

      <div className={styles.dropzone}>
        <Upload size={28} strokeWidth={1.75} aria-hidden={true} className={styles.dropzoneIcon} />
        <p className={styles.dropzoneText}>
          Formatos admitidos: JPG, PNG o PDF
        </p>
        <input
          ref={inputRef}
          type="file"
          accept=".jpg,.jpeg,.png,.pdf"
          aria-label="Archivo de receta"
          onChange={(event) => subir(event.target.files?.[0])}
          className={styles.fileInput}
        />
        <Button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={procesando}
          className={styles.uploadButton}
        >
          Leer receta
        </Button>
      </div>

      {selectedFile && (
        <div className={styles.previewBox}>
          {selectedFile.isPdf ? (
            <div className={styles.pdfIconWrap} aria-hidden="true">
              <FileText size={24} strokeWidth={1.75} aria-hidden={true} />
            </div>
          ) : selectedFile.previewDataUrl ? (
            <img
              src={selectedFile.previewDataUrl}
              alt={`Vista previa de ${selectedFile.name}`}
              className={styles.previewImage}
            />
          ) : (
            <div className={styles.pdfIconWrap} aria-hidden="true">
              <FileText size={24} strokeWidth={1.75} aria-hidden={true} />
            </div>
          )}
          <div className={styles.previewMeta}>
            <p className={styles.previewName}>{selectedFile.name}</p>
            <p className={`${styles.previewSize} tabular-nums`}>
              {formatFileSize(selectedFile.size)}
            </p>
          </div>
        </div>
      )}

      <div className={styles.tipsBox}>
        <p className={styles.tipsTitle}>Consejos para una foto legible:</p>
        <ul className={styles.tipsList}>
          <li>Toma la foto con buena iluminación y sin sombras sobre los medicamentos.</li>
          <li>Incluye la receta completa sin recortes y en foco (JPG, PNG o PDF).</li>
        </ul>
      </div>

      <p className={styles.privacyNote}>
        <ShieldCheck size={16} strokeWidth={1.75} aria-hidden={true} />
        Tus recetas médicas se procesan de forma cifrada conforme a la LPDP (Perú).
      </p>

      {procesando && (
        <AlertBanner variant="info" role="status">
          Procesando receta...
        </AlertBanner>
      )}

      {mensaje && <AlertBanner variant="error">{mensaje}</AlertBanner>}

      {faltantes.length > 0 && (
        <ul className={styles.missingList}>
          {faltantes.map((faltante) => (
            <li key={faltante.nombre}>
              {faltante.nombre}: solicitado {faltante.solicitado}, disponible {faltante.disponible}
            </li>
          ))}
        </ul>
      )}

      <ModalDialog open={modal} onClose={cancelarModal} ariaLabel="Validación asistida">
        <h3 className={styles.modalHeading}>Revisa los medicamentos de tu receta</h3>
        <p className={styles.modalSubtitle}>
          Busca cada medicamento por nombre en el catálogo y confirma las cantidades antes de
          verificar existencias.
        </p>

        <div className={styles.modalRows}>
          {sugeridos.map((item, indice) => (
            <div key={`${item.texto}-${indice}`} className={styles.modalRow}>
              <span className={styles.detectedText}>{item.texto}</span>
              <div className={styles.rowInputs}>
                <OcrProductCombobox
                  indice={indice}
                  initialText={item.texto}
                  selectedProductId={item.producto_id}
                  onSelect={(productId) => {
                    setSugeridos((prev) =>
                      prev.map((entry, idx) =>
                        idx === indice ? { ...entry, producto_id: productId } : entry,
                      ),
                    );
                  }}
                />
                <input
                  aria-label={`Cantidad ${indice}`}
                  type="number"
                  min="1"
                  value={item.cantidad}
                  onChange={(event) => {
                    const cantidad = Number(event.target.value);
                    setSugeridos((prev) =>
                      prev.map((entry, idx) =>
                        idx === indice ? { ...entry, cantidad } : entry,
                      ),
                    );
                  }}
                  className={`${styles.qtyInput} tabular-nums`}
                />
              </div>
            </div>
          ))}
        </div>

        <div className={styles.modalActions}>
          <Button type="button" variant="secondary" onClick={cancelarModal}>
            Cancelar
          </Button>
          <Button type="button" disabled={confirmDisabled} onClick={confirmar}>
            Confirmar receta
          </Button>
        </div>
      </ModalDialog>
    </Card>
  );
};

export default LeerReceta;
