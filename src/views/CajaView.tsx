import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Ban,
  Calendar,
  CheckCircle2,
  Lock,
  MinusCircle,
  Share2,
  Trash2,
  X,
} from 'lucide-react';
import {
  formatArs,
  formatearFechaCorta,
  formatearHoraArgentina,
  obtenerHoyArgentinaISO,
  sanitizeDecimalInput,
} from '../domain/dinero';
import {
  calcularResumenCajaDia,
  cierreDifiereDeResumen,
  construirUrlWhatsapp,
  generarResumenWhatsappCaja,
  type AperturaCaja,
  type CierreCaja,
  type GastoCaja,
} from '../domain/caja';
import type { Venta } from '../domain/ventas';

interface CajaViewProps {
  nombreNegocio: string;
  ventas: readonly Venta[];
  gastos: readonly GastoCaja[];
  aperturas: Readonly<Record<string, AperturaCaja>>;
  cierres: Readonly<Record<string, CierreCaja>>;
  onGuardarApertura: (dayKey: string, montoRaw: string) => { ok: true } | { ok: false; error: string };
  onRegistrarGasto: (
    dayKey: string,
    descripcion: string,
    montoRaw: string
  ) => { ok: true } | { ok: false; error: string };
  onEliminarGasto: (gastoId: string) => void;
  onAnularVenta: (ventaId: string) => { ok: true } | { ok: false; error: string };
  onCerrarDia: (dayKey: string) => void;
}

export function CajaView({
  nombreNegocio,
  ventas,
  gastos,
  aperturas,
  cierres,
  onGuardarApertura,
  onRegistrarGasto,
  onEliminarGasto,
  onAnularVenta,
  onCerrarDia,
}: CajaViewProps): React.JSX.Element {
  const hoyISO = obtenerHoyArgentinaISO();
  const [diaSeleccionado, setDiaSeleccionado] = useState(hoyISO);
  const [aperturaAbierta, setAperturaAbierta] = useState(false);
  const [montoApertura, setMontoApertura] = useState('');
  const [errorApertura, setErrorApertura] = useState('');

  const [gastoAbierto, setGastoAbierto] = useState(false);
  const [descGasto, setDescGasto] = useState('');
  const [montoGasto, setMontoGasto] = useState('');
  const [errorGasto, setErrorGasto] = useState('');

  const [aviso, setAviso] = useState<string | null>(null);
  const avisoTimerRef = useRef<number | null>(null);
  const aperturaDialogRef = useRef<HTMLDialogElement | null>(null);
  const gastoDialogRef = useRef<HTMLDialogElement | null>(null);

  const mostrarAviso = (texto: string): void => {
    if (avisoTimerRef.current) window.clearTimeout(avisoTimerRef.current);
    setAviso(texto);
    avisoTimerRef.current = window.setTimeout(() => setAviso(null), 3500);
  };

  useEffect(() => {
    return () => {
      if (avisoTimerRef.current) window.clearTimeout(avisoTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const dlg = aperturaDialogRef.current;
    if (!dlg) return;
    if (aperturaAbierta && !dlg.open) dlg.showModal();
    else if (!aperturaAbierta && dlg.open) dlg.close();
  }, [aperturaAbierta]);

  useEffect(() => {
    const dlg = gastoDialogRef.current;
    if (!dlg) return;
    if (gastoAbierto && !dlg.open) dlg.showModal();
    else if (!gastoAbierto && dlg.open) dlg.close();
  }, [gastoAbierto]);

  const aperturaDia = aperturas[diaSeleccionado] ?? null;
  const cierreDia = cierres[diaSeleccionado] ?? null;

  const ventasDia = useMemo(
    () =>
      ventas
        .filter((v) => v.dayKey === diaSeleccionado)
        .sort((a, b) => b.createdAtMs - a.createdAtMs),
    [ventas, diaSeleccionado]
  );

  const gastosDia = useMemo(
    () =>
      gastos
        .filter((g) => g.dayKey === diaSeleccionado)
        .sort((a, b) => b.createdAtMs - a.createdAtMs),
    [gastos, diaSeleccionado]
  );

  const resumen = useMemo(
    () =>
      calcularResumenCajaDia({
        dayKey: diaSeleccionado,
        ventas,
        gastos,
        apertura: aperturaDia,
      }),
    [diaSeleccionado, ventas, gastos, aperturaDia]
  );

  const cierreDesactualizado = useMemo(
    () => cierreDifiereDeResumen(cierreDia, resumen),
    [cierreDia, resumen]
  );

  function abrirModalApertura(): void {
    setMontoApertura(aperturaDia ? String(aperturaDia.monto) : '');
    setErrorApertura('');
    setAperturaAbierta(true);
  }

  function handleGuardarApertura(e: React.FormEvent<HTMLFormElement>): void {
    e.preventDefault();
    const res = onGuardarApertura(diaSeleccionado, montoApertura);
    if (!res.ok) {
      setErrorApertura(res.error);
      return;
    }
    setAperturaAbierta(false);
    mostrarAviso('Caja inicial actualizada.');
  }

  function handleGuardarGasto(e: React.FormEvent<HTMLFormElement>): void {
    e.preventDefault();
    const res = onRegistrarGasto(diaSeleccionado, descGasto, montoGasto);
    if (!res.ok) {
      setErrorGasto(res.error);
      return;
    }
    setDescGasto('');
    setMontoGasto('');
    setErrorGasto('');
    setGastoAbierto(false);
    mostrarAviso('Gasto registrado.');
  }

  function handleCerrarDia(): void {
    const labelFecha = formatearFechaCorta(diaSeleccionado);
    if (!window.confirm(`¿Guardar cierre de caja del ${labelFecha}?`)) return;
    onCerrarDia(diaSeleccionado);
    mostrarAviso('Cierre de caja guardado.');
  }

  function handleEnviarWhatsapp(): void {
    const texto = generarResumenWhatsappCaja({
      nombreNegocio,
      resumen,
      cierre: cierreDia,
    });
    const url = construirUrlWhatsapp(texto);
    window.open(url, '_blank', 'noopener,noreferrer');
  }

  function handleAnularVenta(venta: Venta): void {
    if (
      !window.confirm(
        '¿Anular esta venta? Se descontará de la caja y se devolverá el stock de los productos.'
      )
    ) {
      return;
    }
    const res = onAnularVenta(venta.id);
    if (!res.ok) {
      mostrarAviso(res.error);
      return;
    }
    mostrarAviso('Venta anulada y stock devuelto.');
  }

  function handleEliminarGasto(gasto: GastoCaja): void {
    if (!window.confirm(`¿Eliminar el gasto "${gasto.descripcion}"?`)) return;
    onEliminarGasto(gasto.id);
    mostrarAviso('Gasto eliminado.');
  }

  return (
    <section className="kf-view" aria-label="Caja y arqueo diario">
      {aviso ? (
        <div className="kf-toast ok" role="status" aria-live="polite">
          <span>{aviso}</span>
        </div>
      ) : null}

      <div className="kf-cash-head">
        <h2>{diaSeleccionado === hoyISO ? 'Caja de Hoy' : `Caja ${formatearFechaCorta(diaSeleccionado)}`}</h2>
        <label className="kf-date-pill">
          <Calendar size={15} />
          <input
            type="date"
            value={diaSeleccionado}
            max={hoyISO}
            onChange={(e) => setDiaSeleccionado(e.target.value || hoyISO)}
            aria-label="Seleccionar fecha de caja"
          />
        </label>
      </div>

      {cierreDia ? (
        <div className="kf-closed-banner">
          <Lock size={16} />
          <span>
            Caja cerrada ({formatearHoraArgentina(cierreDia.closedAtMs)})
            {cierreDesactualizado ? ' · Hubo movimientos posteriores (actualizá el cierre)' : ''}
          </span>
        </div>
      ) : null}

      <div className="kf-card">
        <div>
          <span className="kf-hero-label">Efectivo neto esperado en caja</span>
          <div className="kf-hero-amount tabular">{formatArs(resumen.efectivoNetoEsperado)}</div>
          <div className="kf-hero-sub">
            Total vendido ({resumen.cantidadVentas}{' '}
            {resumen.cantidadVentas === 1 ? 'venta' : 'ventas'}):{' '}
            <strong className="tabular">{formatArs(resumen.totalVentas)}</strong>
          </div>
          {resumen.gananciaBrutaEstimada !== null ? (
            <div className="kf-muted" style={{ marginTop: 4 }}>
              Ganancia bruta estimada:{' '}
              <strong className="tabular">{formatArs(resumen.gananciaBrutaEstimada)}</strong>
            </div>
          ) : null}
        </div>

        <div className="kf-kpi-3">
          <div className="kf-kpi-mini">
            <span>Efectivo</span>
            <strong className="tabular">{formatArs(resumen.totalEfectivo)}</strong>
          </div>
          <div className="kf-kpi-mini accent">
            <span>Transf. / QR</span>
            <strong className="tabular">{formatArs(resumen.totalTransferencia)}</strong>
          </div>
          <div className="kf-kpi-mini danger">
            <span>Gastos</span>
            <strong className="tabular">
              {resumen.totalGastos > 0 ? `-${formatArs(resumen.totalGastos)}` : formatArs(0)}
            </strong>
          </div>
        </div>
      </div>

      <div className="kf-card">
        <div className="kf-opening-row">
          <div>
            <span className="kf-muted">Caja inicial (cambio)</span>
            <div className="kf-price-tag tabular" style={{ fontSize: '1.15rem', marginTop: 2 }}>
              {formatArs(resumen.cajaInicial)}
            </div>
          </div>
          <button
            type="button"
            className="kf-btn kf-btn-secondary kf-btn-sm"
            onClick={abrirModalApertura}
          >
            {aperturaDia ? 'Editar' : 'Cargar'}
          </button>
        </div>
      </div>

      <div className="kf-actions-2">
        <button
          type="button"
          className="kf-btn kf-btn-secondary"
          onClick={() => {
            setErrorGasto('');
            setGastoAbierto(true);
          }}
        >
          <MinusCircle size={18} />
          <span>Anotar gasto</span>
        </button>

        <button type="button" className="kf-btn kf-btn-pay" onClick={handleCerrarDia}>
          <CheckCircle2 size={18} />
          <span>{cierreDia ? 'Actualizar cierre' : 'Cerrar día'}</span>
        </button>
      </div>

      <button
        type="button"
        className="kf-btn kf-btn-outline kf-btn-full"
        onClick={handleEnviarWhatsapp}
      >
        <Share2 size={18} />
        <span>Enviar resumen por WhatsApp</span>
      </button>

      {gastosDia.length > 0 ? (
        <div className="kf-view">
          <div className="kf-section-bar">
            <h3 className="kf-section-title">
              Gastos y retiros <span className="kf-count-pill tabular">{gastosDia.length}</span>
            </h3>
          </div>
          <div className="kf-list-stack">
            {gastosDia.map((g) => (
              <div key={g.id} className="kf-list-row">
                <div className="kf-list-main">
                  <strong>{g.descripcion}</strong>
                  <span className="kf-muted">{formatearHoraArgentina(g.createdAtMs)} · Gasto</span>
                </div>
                <div className="kf-list-right">
                  <span className="kf-price-tag out tabular">-{formatArs(g.monto)}</span>
                  <button
                    type="button"
                    className="kf-icon-btn danger"
                    onClick={() => handleEliminarGasto(g)}
                    aria-label={`Eliminar gasto ${g.descripcion}`}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      <div className="kf-view">
        <div className="kf-section-bar">
          <h3 className="kf-section-title">
            Ventas del día <span className="kf-count-pill tabular">{ventasDia.length}</span>
          </h3>
        </div>

        {ventasDia.length === 0 ? (
          <div className="kf-empty-card">
            <p>Todavía no hay ventas registradas en esta fecha.</p>
          </div>
        ) : (
          <div className="kf-list-stack">
            {ventasDia.map((venta) => (
              <div key={venta.id} className={`kf-list-row ${venta.anulada ? 'annulled' : ''}`}>
                <div className="kf-list-main">
                  <strong>
                    {venta.items.map((it) => `${it.cantidad}x ${it.nombre}`).join(', ')}
                  </strong>
                  <span className="kf-muted">
                    {formatearHoraArgentina(venta.createdAtMs)} ·{' '}
                    {venta.metodoPago === 'efectivo'
                      ? 'Efectivo'
                      : venta.metodoPago === 'transferencia'
                        ? 'Transf. / QR'
                        : 'Mixto'}
                    {venta.anulada ? ' · ANULADA' : ''}
                  </span>
                </div>
                <div className="kf-list-right">
                  <span className={`kf-price-tag tabular ${venta.anulada ? '' : 'in'}`}>
                    {venta.anulada ? formatArs(venta.total) : `+${formatArs(venta.total)}`}
                  </span>
                  {!venta.anulada ? (
                    <button
                      type="button"
                      className="kf-icon-btn danger"
                      onClick={() => handleAnularVenta(venta)}
                      aria-label="Anular venta"
                      title="Anular venta"
                    >
                      <Ban size={15} />
                    </button>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Modal Caja Inicial */}
      <dialog
        ref={aperturaDialogRef}
        className="kf-dialog"
        aria-labelledby="apertura-titulo"
        onClose={() => setAperturaAbierta(false)}
        {...({ closedby: 'any' } as Record<string, string>)}
      >
        <div className="kf-dialog-head">
          <h2 id="apertura-titulo">Caja inicial del día</h2>
          <button
            type="button"
            className="kf-icon-btn"
            onClick={() => setAperturaAbierta(false)}
            aria-label="Cerrar"
          >
            <X size={20} />
          </button>
        </div>
        <form onSubmit={handleGuardarApertura} className="kf-dialog-body kf-form">
          <div className="kf-field">
            <label htmlFor="apertura-monto">Efectivo inicial (cambio) ($)</label>
            <input
              id="apertura-monto"
              type="text"
              inputMode="decimal"
              autoFocus
              placeholder="Ej: 15000"
              value={montoApertura}
              onChange={(e) => {
                setErrorApertura('');
                setMontoApertura(sanitizeDecimalInput(e.target.value));
              }}
            />
          </div>
          <p className="kf-muted" style={{ margin: 0 }}>
            Se suma automáticamente al efectivo esperado en caja ({formatearFechaCorta(diaSeleccionado)}).
          </p>
          {errorApertura ? <p className="kf-alert-error">{errorApertura}</p> : null}
          <button type="submit" className="kf-btn kf-btn-primary kf-btn-full">
            Guardar caja inicial
          </button>
        </form>
      </dialog>

      {/* Modal Anotar Gasto */}
      <dialog
        ref={gastoDialogRef}
        className="kf-dialog"
        aria-labelledby="gasto-titulo"
        onClose={() => setGastoAbierto(false)}
        {...({ closedby: 'any' } as Record<string, string>)}
      >
        <div className="kf-dialog-head">
          <h2 id="gasto-titulo">Anotar gasto o retiro</h2>
          <button
            type="button"
            className="kf-icon-btn"
            onClick={() => setGastoAbierto(false)}
            aria-label="Cerrar"
          >
            <X size={20} />
          </button>
        </div>
        <form onSubmit={handleGuardarGasto} className="kf-dialog-body kf-form">
          <div className="kf-field">
            <label htmlFor="gasto-desc">Descripción *</label>
            <input
              id="gasto-desc"
              type="text"
              required
              maxLength={100}
              autoFocus
              placeholder="Ej: Proveedor pan, flete, retiro..."
              value={descGasto}
              onChange={(e) => setDescGasto(e.target.value)}
            />
          </div>
          <div className="kf-field">
            <label htmlFor="gasto-monto">Monto ($) *</label>
            <input
              id="gasto-monto"
              type="text"
              inputMode="decimal"
              required
              placeholder="Ej: 3000"
              value={montoGasto}
              onChange={(e) => {
                setErrorGasto('');
                setMontoGasto(sanitizeDecimalInput(e.target.value));
              }}
            />
          </div>
          {errorGasto ? <p className="kf-alert-error">{errorGasto}</p> : null}
          <button type="submit" className="kf-btn kf-btn-primary kf-btn-full">
            Guardar gasto
          </button>
        </form>
      </dialog>
    </section>
  );
}
