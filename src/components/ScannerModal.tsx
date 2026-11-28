import React, { useEffect, useId, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { normalizarCodigoBarras } from '../domain/catalogoCodigos';

interface BarcodeDetectorLike {
  detect: (source: HTMLVideoElement) => Promise<Array<{ rawValue?: string }>>;
}

interface BarcodeDetectorConstructorLike {
  new (options?: { formats?: string[] }): BarcodeDetectorLike;
}

interface ScannerModalProps {
  abierto: boolean;
  titulo?: string;
  onCodigoDetectado: (codigo: string) => void;
  onClose: () => void;
}

export function ScannerModal({
  abierto,
  titulo = 'Escanear código de barras',
  onCodigoDetectado,
  onClose,
}: ScannerModalProps): React.JSX.Element {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const titleId = useId();

  const [estadoCamara, setEstadoCamara] = useState<'iniciando' | 'activa' | 'error'>('iniciando');
  const [errorCamara, setErrorCamara] = useState<string | null>(null);
  const [codigoManual, setCodigoManual] = useState('');
  const [errorManual, setErrorManual] = useState<string | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (abierto) {
      setCodigoManual('');
      setErrorManual(null);
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [abierto]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const handleClose = (): void => {
      dialog.returnValue = '';
      onClose();
    };
    dialog.addEventListener('close', handleClose);
    return () => dialog.removeEventListener('close', handleClose);
  }, [onClose]);

  useEffect(() => {
    if (!abierto) return;

    let cancelado = false;
    let streamActivo: MediaStream | null = null;
    let rafId: number | null = null;
    let stopZxing: (() => void) | null = null;

    const detenerTodo = (): void => {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      if (stopZxing) {
        try {
          stopZxing();
        } catch {
          // Ignorar error de parada
        }
        stopZxing = null;
      }
      if (streamActivo) {
        for (const track of streamActivo.getTracks()) {
          track.stop();
        }
        streamActivo = null;
      }
      if (videoRef.current) {
        videoRef.current.srcObject = null;
      }
    };

    const emitirCodigo = (raw: string): void => {
      const normalizado = normalizarCodigoBarras(raw);
      if (!normalizado || cancelado) return;
      cancelado = true;
      detenerTodo();
      onCodigoDetectado(normalizado);
      dialogRef.current?.close();
    };

    async function iniciarEscaneo(): Promise<void> {
      setEstadoCamara('iniciando');
      setErrorCamara(null);

      if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
        setEstadoCamara('error');
        setErrorCamara(
          'Este navegador no habilita cámara aquí (en celular requiere abrir la app por HTTPS). Podés escribir el código abajo.'
        );
        return;
      }

      const DetectorCtor = (
        window as unknown as { BarcodeDetector?: BarcodeDetectorConstructorLike }
      ).BarcodeDetector;

      if (typeof DetectorCtor === 'function') {
        try {
          const detector = new DetectorCtor({
            formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39'],
          });
          const stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: { ideal: 'environment' } },
            audio: false,
          });
          if (cancelado) {
            stream.getTracks().forEach((t) => t.stop());
            return;
          }
          streamActivo = stream;
          const video = videoRef.current;
          if (!video) return;
          video.srcObject = stream;
          await video.play();
          setEstadoCamara('activa');

          const escanearFrame = async (): Promise<void> => {
            if (cancelado || !videoRef.current) return;
            try {
              if (videoRef.current.readyState >= 2) {
                const encontrados = await detector.detect(videoRef.current);
                const primero = encontrados[0]?.rawValue;
                if (primero) {
                  emitirCodigo(primero);
                  return;
                }
              }
            } catch {
              // Seguir intentando en el siguiente frame
            }
            if (!cancelado) {
              rafId = requestAnimationFrame(() => {
                void escanearFrame();
              });
            }
          };

          rafId = requestAnimationFrame(() => {
            void escanearFrame();
          });
          return;
        } catch {
          detenerTodo();
        }
      }

      try {
        const { BrowserMultiFormatReader } = await import('@zxing/browser');
        if (cancelado || !videoRef.current) return;

        const reader = new BrowserMultiFormatReader();
        const controls = await reader.decodeFromConstraints(
          { video: { facingMode: { ideal: 'environment' } }, audio: false },
          videoRef.current,
          (result) => {
            if (result) emitirCodigo(result.getText());
          }
        );

        if (cancelado) {
          controls.stop();
          return;
        }

        stopZxing = () => controls.stop();
        setEstadoCamara('activa');
      } catch {
        if (!cancelado) {
          setEstadoCamara('error');
          setErrorCamara('No se pudo abrir la cámara. Revisá los permisos o escribí el código abajo.');
        }
      }
    }

    void iniciarEscaneo();

    return () => {
      cancelado = true;
      detenerTodo();
    };
  }, [abierto, onCodigoDetectado]);

  function handleSubmitManual(e: React.FormEvent<HTMLFormElement>): void {
    e.preventDefault();
    const limpio = normalizarCodigoBarras(codigoManual);
    if (!limpio) {
      setErrorManual('Ingresá un código válido (6 a 24 números o letras).');
      return;
    }
    onCodigoDetectado(limpio);
    dialogRef.current?.close();
  }

  return (
    <dialog
      ref={dialogRef}
      className="kf-dialog"
      aria-labelledby={titleId}
      {...({ closedby: 'any' } as Record<string, string>)}
    >
      <div className="kf-dialog-head">
        <h2 id={titleId}>{titulo}</h2>
        <button
          type="button"
          className="kf-icon-btn"
          onClick={() => dialogRef.current?.close()}
          aria-label="Cerrar escáner"
        >
          <X size={20} />
        </button>
      </div>

      <div className="kf-dialog-body kf-form">
        <div className="kf-scanner-viewport">
          <video ref={videoRef} className="kf-scanner-video" playsInline muted />
          {estadoCamara === 'activa' ? <div className="kf-scanner-guide" aria-hidden="true" /> : null}
          {estadoCamara === 'iniciando' ? (
            <div className="kf-scanner-msg">Iniciando cámara trasera...</div>
          ) : null}
          {estadoCamara === 'error' ? <div className="kf-scanner-msg">{errorCamara}</div> : null}
        </div>

        <form className="kf-form" onSubmit={handleSubmitManual}>
          <div className="kf-field">
            <label htmlFor="manual-barcode-input">O escribí el código manualmente</label>
            <div className="kf-code-row">
              <input
                id="manual-barcode-input"
                type="text"
                inputMode="numeric"
                className="mono"
                placeholder="Ej: 7790895000997"
                value={codigoManual}
                onChange={(e) => {
                  setCodigoManual(e.target.value);
                  setErrorManual(null);
                }}
              />
              <button type="submit" className="kf-btn kf-btn-primary">
                Usar
              </button>
            </div>
            {errorManual ? <p className="kf-alert-error">{errorManual}</p> : null}
          </div>
        </form>
      </div>
    </dialog>
  );
}
