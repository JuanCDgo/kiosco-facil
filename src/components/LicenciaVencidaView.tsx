import React, { useState } from 'react';
import { Check, Download, KeyRound, Share2 } from 'lucide-react';
import {
  construirUrlWhatsappActivacion,
  WHATSAPP_SOPORTE_DISPLAY,
} from '../domain/licencia';
import { nombreArchivoRespaldo, serializarRespaldo, type EstadoKiosco } from '../domain/respaldo';

interface LicenciaVencidaViewProps {
  estado: EstadoKiosco;
  onActivar: (
    nombreNegocio: string,
    codigo: string
  ) => { ok: true } | { ok: false; error: string };
}

export function LicenciaVencidaView({
  estado,
  onActivar,
}: LicenciaVencidaViewProps): React.JSX.Element {
  const [nombre, setNombre] = useState(estado.identidad.nombre);
  const [codigo, setCodigo] = useState('');
  const [error, setError] = useState('');

  function handleSubmit(e: React.FormEvent<HTMLFormElement>): void {
    e.preventDefault();
    const res = onActivar(nombre, codigo);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setError('');
  }

  function handlePedirWhatsapp(): void {
    window.open(construirUrlWhatsappActivacion(nombre), '_blank', 'noopener,noreferrer');
  }

  function handleExportarRespaldo(): void {
    try {
      const json = serializarRespaldo(estado);
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = nombreArchivoRespaldo();
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);
    } catch {
      setError('No se pudo exportar el respaldo.');
    }
  }

  return (
    <section className="kf-view" aria-label="Activación de licencia">
      <div className="kf-card">
        <h2 className="kf-section-title">
          <KeyRound size={18} /> Período de prueba finalizado
        </h2>
        <p className="kf-muted" style={{ margin: 0 }}>
          El período de prueba gratuita finalizó. Tus productos, ventas y caja siguen guardados en
          este dispositivo. Para activar KioscoFácil, escribinos por WhatsApp ({WHATSAPP_SOPORTE_DISPLAY}) o ingresá tu código de activación.
        </p>

        <form className="kf-form" onSubmit={handleSubmit}>
          <div className="kf-field">
            <label htmlFor="lic-lock-nombre">Nombre de tu negocio *</label>
            <input
              id="lic-lock-nombre"
              type="text"
              required
              maxLength={80}
              value={nombre}
              onChange={(e) => {
                setError('');
                setNombre(e.target.value);
              }}
            />
          </div>

          <div className="kf-field">
            <label htmlFor="lic-lock-codigo">Código de activación *</label>
            <input
              id="lic-lock-codigo"
              type="text"
              className="mono"
              required
              autoCorrect="off"
              autoCapitalize="characters"
              placeholder="Ej: KF2-XXXX-XXXX-XXXX"
              value={codigo}
              onChange={(e) => {
                setError('');
                setCodigo(e.target.value.toUpperCase());
              }}
            />
          </div>

          {error ? <p className="kf-alert-error">{error}</p> : null}

          <button type="submit" className="kf-btn kf-btn-pay kf-btn-full">
            <Check size={18} />
            <span>Activar KioscoFácil</span>
          </button>
        </form>

        <button
          type="button"
          className="kf-btn kf-btn-outline kf-btn-full"
          onClick={handlePedirWhatsapp}
        >
          <Share2 size={17} />
          <span>Contactar por WhatsApp ({WHATSAPP_SOPORTE_DISPLAY})</span>
        </button>

        <button
          type="button"
          className="kf-btn kf-btn-secondary kf-btn-full"
          onClick={handleExportarRespaldo}
        >
          <Download size={17} />
          <span>Descargar respaldo JSON</span>
        </button>
      </div>
    </section>
  );
}
