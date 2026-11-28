import React, { useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  ArrowRight,
  Banknote,
  Check,
  Copy,
  Minus,
  Plus,
  QrCode,
  ScanBarcode,
  Search,
  Split,
  Trash2,
  X,
} from 'lucide-react';
import { formatArs, sanitizeDecimalInput } from '../domain/dinero';
import {
  buscarProductoPorCodigo,
  filtrarProductos,
  obtenerEstadoStock,
  ordenarProductosParaCobrar,
  type Producto,
} from '../domain/productos';
import {
  actualizarCantidadCarrito,
  agregarMontoLibreAlCarrito,
  agregarProductoAlCarrito,
  calcularDesgloseMixto,
  calcularTotalCarrito,
  calcularUnidadesCarrito,
  calcularVuelto,
  quitarItemCarrito,
  type ItemCarrito,
  type MetodoPago,
} from '../domain/ventas';
import type { IdentidadComercio } from '../domain/identidad';
import { ScannerModal } from '../components/ScannerModal';

interface CobrarViewProps {
  productos: readonly Producto[];
  identidad: IdentidadComercio;
  carrito: ItemCarrito[];
  setCarrito: React.Dispatch<React.SetStateAction<ItemCarrito[]>>;
  onConfirmarVenta: (params: {
    metodoPago: MetodoPago;
    pagaConRaw: string;
    mixEfectivoRaw: string;
  }) => { ok: true; total: number } | { ok: false; error: string };
  onIrACrearProducto: (codigoOTexto: string) => void;
}

interface AvisoLocal {
  tipo: 'ok' | 'warn';
  texto: string;
  codigoAccion?: string;
  deshacerCarrito?: ItemCarrito[];
}

export function CobrarView({
  productos,
  identidad,
  carrito,
  setCarrito,
  onConfirmarVenta,
  onIrACrearProducto,
}: CobrarViewProps): React.JSX.Element {
  const [busqueda, setBusqueda] = useState('');
  const [escanerAbierto, setEscanerAbierto] = useState(false);
  const [montoLibreAbierto, setMontoLibreAbierto] = useState(false);
  const [cobroAbierto, setCobroAbierto] = useState(false);

  const [importeLibre, setImporteLibre] = useState('');
  const [detalleLibre, setDetalleLibre] = useState('');
  const [errorLibre, setErrorLibre] = useState('');

  const [metodoPago, setMetodoPago] = useState<MetodoPago>('efectivo');
  const [pagaCon, setPagaCon] = useState('');
  const [mixEfectivo, setMixEfectivo] = useState('');
  const [errorCobro, setErrorCobro] = useState('');
  const [qrAliasUrl, setQrAliasUrl] = useState<string | null>(null);
  const [aliasCopiado, setAliasCopiado] = useState(false);

  const [aviso, setAviso] = useState<AvisoLocal | null>(null);
  const avisoTimerRef = useRef<number | null>(null);
  const libreDialogRef = useRef<HTMLDialogElement | null>(null);
  const cobroDialogRef = useRef<HTMLDialogElement | null>(null);

  const mostrarAviso = (nuevo: AvisoLocal): void => {
    if (avisoTimerRef.current) window.clearTimeout(avisoTimerRef.current);
    setAviso(nuevo);
    avisoTimerRef.current = window.setTimeout(() => setAviso(null), 4500);
  };

  useEffect(() => {
    return () => {
      if (avisoTimerRef.current) window.clearTimeout(avisoTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const dlg = libreDialogRef.current;
    if (!dlg) return;
    if (montoLibreAbierto && !dlg.open) dlg.showModal();
    else if (!montoLibreAbierto && dlg.open) dlg.close();
  }, [montoLibreAbierto]);

  useEffect(() => {
    const dlg = cobroDialogRef.current;
    if (!dlg) return;
    if (cobroAbierto && !dlg.open) dlg.showModal();
    else if (!cobroAbierto && dlg.open) dlg.close();
  }, [cobroAbierto]);

  useEffect(() => {
    let activo = true;
    const alias = identidad.aliasOCbu.trim();
    if (!alias) {
      setQrAliasUrl(null);
      return;
    }
    QRCode.toDataURL(alias, { width: 220, margin: 1 })
      .then((url) => {
        if (activo) setQrAliasUrl(url);
      })
      .catch(() => {
        if (activo) setQrAliasUrl(null);
      });
    return () => {
      activo = false;
    };
  }, [identidad.aliasOCbu]);

  const filtrados = useMemo(
    () => ordenarProductosParaCobrar(filtrarProductos(productos, busqueda)),
    [productos, busqueda]
  );
  const productosPorId = useMemo(() => new Map(productos.map((p) => [p.id, p])), [productos]);
  const totalCarrito = useMemo(() => calcularTotalCarrito(carrito), [carrito]);
  const unidadesCarrito = useMemo(() => calcularUnidadesCarrito(carrito), [carrito]);

  const vuelto = useMemo(
    () => (metodoPago === 'efectivo' ? calcularVuelto(totalCarrito, pagaCon) : 0),
    [metodoPago, totalCarrito, pagaCon]
  );

  const desgloseMixto = useMemo(
    () => calcularDesgloseMixto(totalCarrito, mixEfectivo),
    [totalCarrito, mixEfectivo]
  );

  function sumarProducto(prod: Producto, desdeEscaner = false): void {
    const res = agregarProductoAlCarrito(carrito, prod);
    if (!res.ok) {
      mostrarAviso({ tipo: 'warn', texto: res.error });
      return;
    }
    setCarrito(res.carrito);
    if (desdeEscaner) {
      mostrarAviso({ tipo: 'ok', texto: `+1 ${prod.nombre}` });
    }
  }

  function quitarDelCarrito(key: string): void {
    const siguiente = quitarItemCarrito(carrito, key);
    setCarrito(siguiente);
    if (siguiente.length === 0) {
      setCobroAbierto(false);
    }
  }

  function handleCodigoEscaneado(codigo: string): void {
    setEscanerAbierto(false);
    const encontrado = buscarProductoPorCodigo(productos, codigo);
    if (encontrado) {
      sumarProducto(encontrado, true);
    } else {
      mostrarAviso({
        tipo: 'warn',
        texto: `Código ${codigo} no registrado.`,
        codigoAccion: codigo,
      });
    }
  }

  function handleSearchEnter(e: React.KeyboardEvent<HTMLInputElement>): void {
    if (e.key !== 'Enter') return;
    const q = busqueda.trim();
    if (!q) return;
    e.preventDefault();

    const exacto = buscarProductoPorCodigo(productos, q);
    if (exacto) {
      sumarProducto(exacto, true);
      setBusqueda('');
      return;
    }
    if (filtrados.length === 1) {
      sumarProducto(filtrados[0], true);
      setBusqueda('');
    }
  }

  function handleGuardarMontoLibre(e: React.FormEvent<HTMLFormElement>): void {
    e.preventDefault();
    const res = agregarMontoLibreAlCarrito(carrito, importeLibre, detalleLibre);
    if (!res.ok) {
      setErrorLibre(res.error);
      return;
    }
    setCarrito(res.carrito);
    setImporteLibre('');
    setDetalleLibre('');
    setErrorLibre('');
    setMontoLibreAbierto(false);
  }

  function abrirCobro(): void {
    setMetodoPago('efectivo');
    setPagaCon('');
    setMixEfectivo('');
    setErrorCobro('');
    setAliasCopiado(false);
    setCobroAbierto(true);
  }

  async function copiarAlias(): Promise<void> {
    if (!identidad.aliasOCbu) return;
    try {
      await navigator.clipboard.writeText(identidad.aliasOCbu);
      setAliasCopiado(true);
      window.setTimeout(() => setAliasCopiado(false), 2000);
    } catch {
      mostrarAviso({ tipo: 'warn', texto: `Alias: ${identidad.aliasOCbu}` });
    }
  }

  function handleConfirmarCobro(e: React.FormEvent<HTMLFormElement>): void {
    e.preventDefault();
    const res = onConfirmarVenta({
      metodoPago,
      pagaConRaw: pagaCon,
      mixEfectivoRaw: mixEfectivo,
    });
    if (!res.ok) {
      setErrorCobro(res.error);
      return;
    }
    setCobroAbierto(false);
    mostrarAviso({ tipo: 'ok', texto: `Venta cobrada (${formatArs(res.total)})` });
  }

  function vaciarCarrito(): void {
    if (carrito.length === 0) return;
    const previo = [...carrito];
    setCarrito([]);
    mostrarAviso({ tipo: 'warn', texto: 'Carrito vaciado.', deshacerCarrito: previo });
  }

  return (
    <section className="kf-view" aria-label="Terminal de cobro">
      {aviso ? (
        <div className={`kf-toast ${aviso.tipo}`} role="status" aria-live="polite">
          <span>{aviso.texto}</span>
          {aviso.codigoAccion ? (
            <button
              type="button"
              className="kf-toast-btn"
              onClick={() => onIrACrearProducto(aviso.codigoAccion ?? '')}
            >
              Cargar producto
            </button>
          ) : null}
          {aviso.deshacerCarrito ? (
            <button
              type="button"
              className="kf-toast-btn"
              onClick={() => {
                setCarrito(aviso.deshacerCarrito ?? []);
                setAviso(null);
              }}
            >
              Deshacer
            </button>
          ) : null}
        </div>
      ) : null}

      <div className="kf-toolbar-row">
        <div className="kf-search-box">
          <Search size={18} className="kf-search-icon" />
          <input
            type="search"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            onKeyDown={handleSearchEnter}
            placeholder="Buscar producto o código..."
            aria-label="Buscar producto o código"
            autoCorrect="off"
            autoCapitalize="none"
          />
          {busqueda ? (
            <button
              type="button"
              className="kf-search-action muted"
              onClick={() => setBusqueda('')}
              aria-label="Limpiar búsqueda"
            >
              <X size={17} />
            </button>
          ) : null}
          <button
            type="button"
            className="kf-search-action"
            onClick={() => setEscanerAbierto(true)}
            aria-label="Escanear código de barras"
            title="Escanear código"
          >
            <ScanBarcode size={20} />
          </button>
        </div>

        <button
          type="button"
          className="kf-btn kf-btn-secondary"
          onClick={() => {
            setErrorLibre('');
            setMontoLibreAbierto(true);
          }}
        >
          <Plus size={18} />
          <span>Monto libre</span>
        </button>
      </div>

      <div className="kf-section-bar">
        <h2 className="kf-section-title">
          Productos <span className="kf-count-pill tabular">{filtrados.length}</span>
        </h2>
      </div>

      <div className="kf-product-grid">
        {filtrados.map((prod) => {
          const enCarrito = carrito.find((c) => c.key === prod.id);
          const estadoStock = obtenerEstadoStock(prod.stock);
          return (
            <button
              key={prod.id}
              type="button"
              className={`kf-product-tile ${enCarrito ? 'in-cart' : ''} ${
                estadoStock === 'sin_stock' ? 'no-stock' : ''
              }`}
              onClick={() => sumarProducto(prod)}
            >
              {enCarrito ? (
                <span className="kf-tile-qty tabular">x{enCarrito.cantidad}</span>
              ) : null}
              <span className="kf-tile-name">{prod.nombre}</span>
              <div className="kf-tile-bottom">
                <strong className="kf-tile-price tabular">{formatArs(prod.precioVenta)}</strong>
                {prod.stock !== null ? (
                  <span
                    className={`kf-stock-badge tabular ${
                      estadoStock === 'sin_stock' ? 'out' : estadoStock === 'bajo' ? 'low' : ''
                    }`}
                  >
                    {prod.stock <= 0 ? 'No disponible' : `Stock ${prod.stock}`}
                  </span>
                ) : null}
              </div>
            </button>
          );
        })}

        {filtrados.length === 0 ? (
          <div className="kf-empty-card">
            <p>
              {productos.length === 0
                ? 'Todavía no cargaste productos.'
                : `No encontramos productos para "${busqueda}".`}
            </p>
            <button
              type="button"
              className="kf-btn kf-btn-primary"
              onClick={() => onIrACrearProducto(busqueda.trim())}
            >
              <Plus size={18} />
              <span>Crear producto nuevo</span>
            </button>
          </div>
        ) : null}
      </div>

      {carrito.length > 0 ? (
        <div className="kf-cart-bar">
          <div className="kf-cart-list" aria-label="Productos en el carrito">
            {carrito.map((item) => {
              const prod = item.productId ? productosPorId.get(item.productId) : null;
              const enTope = prod !== null && prod !== undefined && prod.stock !== null && item.cantidad >= prod.stock;
              return (
                <div key={item.key} className="kf-cart-row">
                  <div className="kf-cart-row-info">
                    <span className="kf-cart-row-name">{item.nombre}</span>
                    <span className="kf-cart-row-sub tabular">
                      {formatArs(item.precioVenta * item.cantidad)}
                    </span>
                  </div>
                  <div className="kf-chip-stepper">
                    <button
                      type="button"
                      onClick={() =>
                        setCarrito((prev) => actualizarCantidadCarrito(prev, item.key, -1, productos))
                      }
                      aria-label={`Quitar uno de ${item.nombre}`}
                    >
                      <Minus size={14} />
                    </button>
                    <span className="tabular">{item.cantidad}</span>
                    <button
                      type="button"
                      disabled={enTope}
                      onClick={() =>
                        setCarrito((prev) => actualizarCantidadCarrito(prev, item.key, 1, productos))
                      }
                      aria-label={`Sumar uno de ${item.nombre}`}
                    >
                      <Plus size={14} />
                    </button>
                    <button
                      type="button"
                      className="kf-cart-remove"
                      onClick={() => quitarDelCarrito(item.key)}
                      aria-label={`Quitar ${item.nombre} del carrito`}
                      title="Quitar"
                    >
                      <X size={14} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="kf-cart-cta-row">
            <button
              type="button"
              className="kf-icon-btn"
              onClick={vaciarCarrito}
              aria-label="Vaciar carrito"
              title="Vaciar carrito"
            >
              <Trash2 size={19} />
            </button>
            <button
              type="button"
              className="kf-btn kf-btn-pay kf-btn-cobrar"
              onClick={abrirCobro}
            >
              <span>Cobrar ({unidadesCarrito})</span>
              <span className="tabular" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                {formatArs(totalCarrito)}
                <ArrowRight size={18} />
              </span>
            </button>
          </div>
        </div>
      ) : null}

      {/* Modal Monto Libre */}
      <dialog
        ref={libreDialogRef}
        className="kf-dialog"
        aria-labelledby="monto-libre-titulo"
        onClose={() => setMontoLibreAbierto(false)}
        {...({ closedby: 'any' } as Record<string, string>)}
      >
        <div className="kf-dialog-head">
          <h2 id="monto-libre-titulo">Agregar monto libre</h2>
          <button
            type="button"
            className="kf-icon-btn"
            onClick={() => setMontoLibreAbierto(false)}
            aria-label="Cerrar"
          >
            <X size={20} />
          </button>
        </div>
        <form onSubmit={handleGuardarMontoLibre} className="kf-dialog-body kf-form">
          <div className="kf-field">
            <label htmlFor="libre-importe">Importe ($) *</label>
            <input
              id="libre-importe"
              type="text"
              inputMode="decimal"
              required
              autoFocus
              placeholder="Ej: 1500"
              value={importeLibre}
              onChange={(e) => {
                setErrorLibre('');
                setImporteLibre(sanitizeDecimalInput(e.target.value));
              }}
            />
          </div>
          <div className="kf-field">
            <label htmlFor="libre-detalle">Detalle (opcional)</label>
            <input
              id="libre-detalle"
              type="text"
              maxLength={80}
              placeholder="Ej: Pan, carga SUBE, varios..."
              value={detalleLibre}
              onChange={(e) => setDetalleLibre(e.target.value)}
            />
          </div>
          {errorLibre ? <p className="kf-alert-error">{errorLibre}</p> : null}
          <button type="submit" className="kf-btn kf-btn-primary kf-btn-full">
            Sumar al cobro
          </button>
        </form>
      </dialog>

      {/* Modal Confirmar Cobro */}
      <dialog
        ref={cobroDialogRef}
        className="kf-dialog"
        aria-labelledby="cobro-titulo"
        onClose={() => setCobroAbierto(false)}
        {...({ closedby: 'any' } as Record<string, string>)}
      >
        <div className="kf-dialog-head">
          <h2 id="cobro-titulo">Confirmar cobro</h2>
          <button
            type="button"
            className="kf-icon-btn"
            onClick={() => setCobroAbierto(false)}
            aria-label="Cerrar"
          >
            <X size={20} />
          </button>
        </div>
        <form onSubmit={handleConfirmarCobro} className="kf-dialog-body kf-form">
          <div className="kf-checkout-total">
            <span>Total a cobrar ({unidadesCarrito})</span>
            <strong className="tabular">{formatArs(totalCarrito)}</strong>
          </div>

          <div className="kf-checkout-items">
            {carrito.map((item) => (
              <div key={item.key} className="kf-checkout-item">
                <span className="kf-checkout-item-name">
                  {item.cantidad}x {item.nombre}
                </span>
                <div className="kf-checkout-item-right">
                  <strong className="tabular">{formatArs(item.precioVenta * item.cantidad)}</strong>
                  <button
                    type="button"
                    className="kf-cart-remove"
                    onClick={() => quitarDelCarrito(item.key)}
                    aria-label={`Quitar ${item.nombre}`}
                    title="Quitar"
                  >
                    <X size={14} />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="kf-segmented" role="group" aria-label="Medio de pago">
            <button
              type="button"
              className={`kf-seg-btn ${metodoPago === 'efectivo' ? 'active' : ''}`}
              onClick={() => {
                setMetodoPago('efectivo');
                setErrorCobro('');
              }}
            >
              <Banknote size={17} />
              <span>Efectivo</span>
            </button>
            <button
              type="button"
              className={`kf-seg-btn ${metodoPago === 'transferencia' ? 'active' : ''}`}
              onClick={() => {
                setMetodoPago('transferencia');
                setErrorCobro('');
              }}
            >
              <QrCode size={17} />
              <span>Transf. / QR</span>
            </button>
            <button
              type="button"
              className={`kf-seg-btn ${metodoPago === 'mixto' ? 'active' : ''}`}
              onClick={() => {
                setMetodoPago('mixto');
                setErrorCobro('');
              }}
            >
              <Split size={17} />
              <span>Mixto</span>
            </button>
          </div>

          {metodoPago === 'efectivo' ? (
            <div className="kf-field">
              <label htmlFor="cobro-paga-con">Con cuánto paga (opcional, para calcular vuelto)</label>
              <input
                id="cobro-paga-con"
                type="text"
                inputMode="decimal"
                placeholder={`Ej: ${Math.ceil(totalCarrito / 1000) * 1000}`}
                value={pagaCon}
                onChange={(e) => setPagaCon(sanitizeDecimalInput(e.target.value))}
              />
              {vuelto > 0 ? (
                <div className="kf-vuelto-box">
                  <span>Vuelto a entregar</span>
                  <strong className="tabular">{formatArs(vuelto)}</strong>
                </div>
              ) : null}
            </div>
          ) : null}

          {metodoPago === 'mixto' ? (
            <div className="kf-field">
              <label htmlFor="cobro-mix-ef">Monto en efectivo *</label>
              <input
                id="cobro-mix-ef"
                type="text"
                inputMode="decimal"
                required
                placeholder="Ej: 2000"
                value={mixEfectivo}
                onChange={(e) => {
                  setErrorCobro('');
                  setMixEfectivo(sanitizeDecimalInput(e.target.value));
                }}
              />
              <span className="kf-muted">
                Resto en Transferencia / QR:{' '}
                <strong className="tabular">{formatArs(desgloseMixto.montoTransferencia)}</strong>
              </span>
            </div>
          ) : null}

          {metodoPago === 'transferencia' || metodoPago === 'mixto' ? (
            identidad.aliasOCbu ? (
              <div className="kf-qr-card">
                {qrAliasUrl ? (
                  <div className="kf-qr-frame">
                    <img src={qrAliasUrl} alt="QR generado desde tu Alias" />
                  </div>
                ) : null}
                <span className="kf-muted">
                  QR generado desde tu Alias
                  {identidad.titularCuenta ? ` · Titular: ${identidad.titularCuenta}` : ''}
                </span>
                <div className="kf-alias-row">
                  <code className="mono">{identidad.aliasOCbu}</code>
                  <button
                    type="button"
                    className="kf-btn kf-btn-secondary kf-btn-sm"
                    onClick={() => void copiarAlias()}
                  >
                    {aliasCopiado ? <Check size={15} /> : <Copy size={15} />}
                    <span>{aliasCopiado ? 'Copiado' : 'Copiar'}</span>
                  </button>
                </div>
              </div>
            ) : (
              <p className="kf-muted" style={{ margin: 0 }}>
                Cargá tu Alias o CVU en la pestaña Negocio para mostrar el QR offline al cobrar.
              </p>
            )
          ) : null}

          {errorCobro ? <p className="kf-alert-error">{errorCobro}</p> : null}

          <button type="submit" className="kf-btn kf-btn-pay kf-btn-full">
            <Check size={19} />
            <span className="tabular">Confirmar {formatArs(totalCarrito)}</span>
          </button>
        </form>
      </dialog>

      <ScannerModal
        abierto={escanerAbierto}
        titulo="Escanear para cobrar"
        onCodigoDetectado={handleCodigoEscaneado}
        onClose={() => setEscanerAbierto(false)}
      />
    </section>
  );
}
