import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Database,
  Download,
  Image as ImageIcon,
  KeyRound,
  Moon,
  Share2,
  ShieldCheck,
  Store,
  Sun,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { construirUrlWhatsapp } from '../domain/caja';
import { formatearFechaCorta } from '../domain/dinero';
import {
  comprimirLogoABase64,
  type IdentidadComercio,
  type TemaApp,
} from '../domain/identidad';
import {
  generarMensajePedidoActivacion,
  type EstadoAccesoLicencia,
} from '../domain/licencia';
import {
  nombreArchivoRespaldo,
  parsearRespaldo,
  serializarRespaldo,
  type EstadoKiosco,
  type RespaldoKioscoFacil,
} from '../domain/respaldo';

interface NegocioViewProps {
  estado: EstadoKiosco;
  accesoLicencia: EstadoAccesoLicencia;
  onGuardarIdentidad: (identidad: IdentidadComercio) => void;
  onCambiarTema: (tema: TemaApp) => void;
  onActivarLicencia: (
    nombreNegocio: string,
    codigo: string
  ) => { ok: true } | { ok: false; error: string };
  onRestaurarRespaldo: (respaldo: RespaldoKioscoFacil) => void;
}

export function NegocioView({
  estado,
  accesoLicencia,
  onGuardarIdentidad,
  onCambiarTema,
  onActivarLicencia,
  onRestaurarRespaldo,
}: NegocioViewProps): React.JSX.Element {
  const { identidad } = estado;
  const [nombre, setNombre] = useState(identidad.nombre);
  const [direccion, setDireccion] = useState(identidad.direccion);
  const [logoBase64, setLogoBase64] = useState(identidad.logoBase64);
  const [titularCuenta, setTitularCuenta] = useState(identidad.titularCuenta);
  const [aliasOCbu, setAliasOCbu] = useState(identidad.aliasOCbu);
  const [codigoActivacion, setCodigoActivacion] = useState('');
  const [errorLicencia, setErrorLicencia] = useState('');

  const [aviso, setAviso] = useState<{ tipo: 'ok' | 'warn'; texto: string } | null>(null);
  const [respaldoPendiente, setRespaldoPendiente] = useState<{
    archivo: string;
    data: RespaldoKioscoFacil;
  } | null>(null);

  const logoInputRef = useRef<HTMLInputElement | null>(null);
  const importInputRef = useRef<HTMLInputElement | null>(null);
  const importDialogRef = useRef<HTMLDialogElement | null>(null);
  const avisoTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setNombre(identidad.nombre);
    setDireccion(identidad.direccion);
    setLogoBase64(identidad.logoBase64);
    setTitularCuenta(identidad.titularCuenta);
    setAliasOCbu(identidad.aliasOCbu);
  }, [identidad]);

  useEffect(() => {
    return () => {
      if (avisoTimerRef.current) window.clearTimeout(avisoTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const dlg = importDialogRef.current;
    if (!dlg) return;
    if (respaldoPendiente && !dlg.open) dlg.showModal();
    else if (!respaldoPendiente && dlg.open) dlg.close();
  }, [respaldoPendiente]);

  const mostrarAviso = (tipo: 'ok' | 'warn', texto: string): void => {
    if (avisoTimerRef.current) window.clearTimeout(avisoTimerRef.current);
    setAviso({ tipo, texto });
    avisoTimerRef.current = window.setTimeout(() => setAviso(null), 4000);
  };

  async function handleSubirLogo(e: React.ChangeEvent<HTMLInputElement>): Promise<void> {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const comprimido = await comprimirLogoABase64(file);
      setLogoBase64(comprimido);
      mostrarAviso('ok', 'Logo listo. Tocá "Guardar cambios" para aplicarlo.');
    } catch (err) {
      mostrarAviso('warn', err instanceof Error ? err.message : 'No se pudo cargar el logo.');
    }
  }

  function handleGuardarIdentidad(e: React.FormEvent<HTMLFormElement>): void {
    e.preventDefault();
    const nombreLimpio = nombre.trim();
    if (!nombreLimpio) {
      mostrarAviso('warn', 'Ingresá el nombre de tu negocio.');
      return;
    }
    onGuardarIdentidad({
      nombre: nombreLimpio,
      direccion: direccion.trim(),
      logoBase64,
      titularCuenta: titularCuenta.trim(),
      aliasOCbu: aliasOCbu.trim(),
      tema: identidad.tema,
    });
    mostrarAviso('ok', 'Datos del negocio guardados.');
  }

  function handleExportarJson(): void {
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
      mostrarAviso('ok', 'Respaldo JSON descargado. Subilo a tu Google Drive para cuidarlo.');
    } catch {
      mostrarAviso('warn', 'No se pudo exportar el respaldo.');
    }
  }

  async function handleSeleccionarRespaldo(e: React.ChangeEvent<HTMLInputElement>): Promise<void> {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const texto = await file.text();
      const res = parsearRespaldo(texto);
      if (!res.ok) {
        mostrarAviso('warn', res.error);
        return;
      }
      setRespaldoPendiente({ archivo: file.name, data: res.data });
    } catch {
      mostrarAviso('warn', 'No se pudo leer el archivo seleccionado.');
    }
  }

  function confirmarRestauracion(): void {
    if (!respaldoPendiente) return;
    onRestaurarRespaldo(respaldoPendiente.data);
    setRespaldoPendiente(null);
    mostrarAviso('ok', 'Respaldo restaurado correctamente.');
  }

  function handleActivar(e: React.FormEvent<HTMLFormElement>): void {
    e.preventDefault();
    const res = onActivarLicencia(nombre, codigoActivacion);
    if (!res.ok) {
      setErrorLicencia(res.error);
      return;
    }
    setErrorLicencia('');
    setCodigoActivacion('');
    mostrarAviso('ok', 'Licencia activada. Gracias por usar KioscoFácil.');
  }

  function handlePedirCodigoWhatsapp(): void {
    const msg = generarMensajePedidoActivacion(nombre);
    window.open(construirUrlWhatsapp(msg), '_blank', 'noopener,noreferrer');
  }

  return (
    <section className="kf-view" aria-label="Configuración del negocio y respaldo">
      {aviso ? (
        <div className={`kf-toast ${aviso.tipo}`} role="status" aria-live="polite">
          <span>{aviso.texto}</span>
        </div>
      ) : null}

      <div className="kf-card">
        <h2 className="kf-section-title">
          {accesoLicencia.estado === 'activa' ? <ShieldCheck size={17} /> : <KeyRound size={17} />}
          <span>Licencia</span>
        </h2>

        {accesoLicencia.estado === 'activa' ? (
          <div className="kf-toast ok" style={{ margin: 0 }}>
            <span>
              Licencia completa activa para {accesoLicencia.nombreLicencia} (desde{' '}
              {formatearFechaCorta(accesoLicencia.activadaEnISO)}).
            </span>
          </div>
        ) : (
          <form className="kf-form" onSubmit={handleActivar}>
            <p className="kf-muted" style={{ margin: 0 }}>
              {accesoLicencia.estado === 'prueba'
                ? `Prueba gratuita completa: te quedan ${accesoLicencia.diasRestantes} ${
                    accesoLicencia.diasRestantes === 1 ? 'día' : 'días'
                  }.`
                : 'Período de prueba finalizado.'}
            </p>
            <div className="kf-code-row">
              <input
                type="text"
                className="mono"
                autoCorrect="off"
                autoCapitalize="characters"
                placeholder="KF2-XXXX-XXXX-XXXX"
                aria-label="Código de activación"
                value={codigoActivacion}
                onChange={(e) => {
                  setErrorLicencia('');
                  setCodigoActivacion(e.target.value.toUpperCase());
                }}
              />
              <button type="submit" className="kf-btn kf-btn-pay">
                Activar
              </button>
            </div>
            {errorLicencia ? <p className="kf-alert-error">{errorLicencia}</p> : null}
            <button
              type="button"
              className="kf-btn kf-btn-outline kf-btn-sm"
              onClick={handlePedirCodigoWhatsapp}
            >
              <Share2 size={15} />
              <span>Pedir código por WhatsApp</span>
            </button>
          </form>
        )}
      </div>

      <div className="kf-card">
        <div className="kf-field">
          <label>Modo de pantalla</label>
          <div className="kf-segmented cols-2" role="group" aria-label="Modo Día o Noche">
            <button
              type="button"
              className={`kf-seg-btn ${identidad.tema === 'dia' ? 'active' : ''}`}
              onClick={() => onCambiarTema('dia')}
            >
              <Sun size={16} />
              <span>Día</span>
            </button>
            <button
              type="button"
              className={`kf-seg-btn ${identidad.tema === 'noche' ? 'active' : ''}`}
              onClick={() => onCambiarTema('noche')}
            >
              <Moon size={16} />
              <span>Noche</span>
            </button>
          </div>
        </div>
      </div>

      <form className="kf-card kf-form" onSubmit={handleGuardarIdentidad}>
        <h2 className="kf-section-title">Identidad y cobro por Alias</h2>

        <div className="kf-field">
          <label htmlFor="neg-nombre">Nombre del negocio *</label>
          <input
            id="neg-nombre"
            type="text"
            required
            maxLength={80}
            placeholder="Ej: Kiosco San Martín"
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
          />
        </div>

        <div className="kf-field">
          <label htmlFor="neg-dir">Dirección (opcional)</label>
          <input
            id="neg-dir"
            type="text"
            maxLength={120}
            placeholder="Ej: Av. San Martín 450"
            value={direccion}
            onChange={(e) => setDireccion(e.target.value)}
          />
        </div>

        <div className="kf-field">
          <label>Logo del negocio (sin fondo blanco)</label>
          <div className="kf-upload-row">
            <div className="kf-logo-preview">
              {logoBase64 ? (
                <img src={logoBase64} alt="Logo del negocio" />
              ) : (
                <Store size={24} className="kf-search-icon" />
              )}
            </div>
            <div className="kf-upload-btns">
              <input
                ref={logoInputRef}
                type="file"
                accept="image/*"
                hidden
                onChange={(e) => void handleSubirLogo(e)}
              />
              <button
                type="button"
                className="kf-btn kf-btn-secondary kf-btn-sm"
                onClick={() => logoInputRef.current?.click()}
              >
                <ImageIcon size={15} />
                <span>{logoBase64 ? 'Cambiar logo' : 'Subir logo'}</span>
              </button>
              {logoBase64 ? (
                <button
                  type="button"
                  className="kf-btn kf-btn-danger-outline kf-btn-sm"
                  onClick={() => setLogoBase64('')}
                >
                  <Trash2 size={15} />
                  <span>Quitar</span>
                </button>
              ) : null}
            </div>
          </div>
        </div>

        <div className="kf-field">
          <label htmlFor="neg-alias">Alias / CBU / CVU (para QR offline al cobrar)</label>
          <input
            id="neg-alias"
            type="text"
            className="mono"
            maxLength={80}
            autoCorrect="off"
            autoCapitalize="none"
            placeholder="Ej: kiosco.sanmartin.mp"
            value={aliasOCbu}
            onChange={(e) => setAliasOCbu(e.target.value)}
          />
        </div>

        <div className="kf-field">
          <label htmlFor="neg-titular">Titular de la cuenta (opcional)</label>
          <input
            id="neg-titular"
            type="text"
            maxLength={80}
            placeholder="Ej: Juan Pérez"
            value={titularCuenta}
            onChange={(e) => setTitularCuenta(e.target.value)}
          />
        </div>

        <button type="submit" className="kf-btn kf-btn-primary kf-btn-full">
          <Check size={18} />
          <span>Guardar cambios</span>
        </button>
      </form>

      <div className="kf-card">
        <h2 className="kf-section-title">
          <Database size={17} /> Respaldo en JSON (Google Drive)
        </h2>
        <p className="kf-muted" style={{ margin: 0 }}>
          Tus datos se guardan solo en este celular. Exportá una copia JSON cada semana y guardala
          en tu Google Drive para no perder nada si cambiás de teléfono o borrás el navegador.
        </p>

        <input
          ref={importInputRef}
          type="file"
          accept=".json,application/json"
          hidden
          onChange={(e) => void handleSeleccionarRespaldo(e)}
        />

        <div className="kf-actions-2">
          <button type="button" className="kf-btn kf-btn-primary" onClick={handleExportarJson}>
            <Download size={17} />
            <span>Exportar JSON</span>
          </button>
          <button
            type="button"
            className="kf-btn kf-btn-secondary"
            onClick={() => importInputRef.current?.click()}
          >
            <Upload size={17} />
            <span>Importar JSON</span>
          </button>
        </div>
      </div>

      <dialog
        ref={importDialogRef}
        className="kf-dialog"
        aria-labelledby="import-titulo"
        onClose={() => setRespaldoPendiente(null)}
        {...({ closedby: 'any' } as Record<string, string>)}
      >
        <div className="kf-dialog-head">
          <h2 id="import-titulo">Confirmar restauración</h2>
          <button
            type="button"
            className="kf-icon-btn"
            onClick={() => setRespaldoPendiente(null)}
            aria-label="Cerrar"
          >
            <X size={20} />
          </button>
        </div>
        {respaldoPendiente ? (
          <div className="kf-dialog-body kf-form">
            <p style={{ margin: 0 }}>
              Archivo: <strong>{respaldoPendiente.archivo}</strong>
            </p>
            <p className="kf-muted" style={{ margin: 0 }}>
              Contiene {respaldoPendiente.data.estado.productos.length} productos,{' '}
              {respaldoPendiente.data.estado.ventas.length} ventas y{' '}
              {respaldoPendiente.data.estado.gastos.length} gastos. Esto reemplazará los datos
              actuales de este celular.
            </p>
            <div className="kf-actions-2">
              <button
                type="button"
                className="kf-btn kf-btn-secondary"
                onClick={() => setRespaldoPendiente(null)}
              >
                Cancelar
              </button>
              <button
                type="button"
                className="kf-btn kf-btn-pay"
                onClick={confirmarRestauracion}
              >
                Restaurar
              </button>
            </div>
          </div>
        ) : null}
      </dialog>
    </section>
  );
}
