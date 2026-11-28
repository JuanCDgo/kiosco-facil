import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Edit2,
  Plus,
  ScanBarcode,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { formatArs, sanitizeDecimalInput } from '../domain/dinero';
import {
  buscarDuplicadoPorCodigo,
  buscarProductoPorCodigo,
  filtrarProductos,
  obtenerEstadoStock,
  type Producto,
  type ProductoInput,
} from '../domain/productos';
import {
  buscarSugerenciaOnline,
  normalizarCodigoBarras,
  type CatalogoCodigos,
} from '../domain/catalogoCodigos';
import { ScannerModal } from '../components/ScannerModal';

interface ProductosViewProps {
  productos: readonly Producto[];
  catalogoCodigos: CatalogoCodigos;
  prefillTexto: string;
  onLimpiarPrefill: () => void;
  onGuardarProducto: (
    input: ProductoInput,
    editarId?: string | null
  ) => { ok: true; producto: Producto } | { ok: false; error: string };
  onEliminarProducto: (productoId: string) => void;
}

interface FormProducto {
  nombre: string;
  codigo: string;
  precioVenta: string;
  precioCosto: string;
  stock: string;
}

const FORM_VACIO: FormProducto = {
  nombre: '',
  codigo: '',
  precioVenta: '',
  precioCosto: '',
  stock: '',
};

export function ProductosView({
  productos,
  catalogoCodigos,
  prefillTexto,
  onLimpiarPrefill,
  onGuardarProducto,
  onEliminarProducto,
}: ProductosViewProps): React.JSX.Element {
  const [busqueda, setBusqueda] = useState('');
  const [escanerAbierto, setEscanerAbierto] = useState(false);
  const [modalAbierto, setModalAbierto] = useState(false);
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [form, setForm] = useState<FormProducto>(FORM_VACIO);
  const [errorModal, setErrorModal] = useState('');
  const [buscandoNombre, setBuscandoNombre] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);

  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const lookupSeqRef = useRef(0);
  const avisoTimerRef = useRef<number | null>(null);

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
    const dlg = dialogRef.current;
    if (!dlg) return;
    if (modalAbierto && !dlg.open) dlg.showModal();
    else if (!modalAbierto && dlg.open) dlg.close();
  }, [modalAbierto]);

  function buscarNombrePorCodigo(codigoRaw: string): void {
    const norm = normalizarCodigoBarras(codigoRaw);
    if (!norm) return;

    // 1. Memoria local instantánea (100% offline)
    const memorizado = catalogoCodigos[norm];
    if (memorizado) {
      setForm((prev) => ({
        ...prev,
        nombre: prev.nombre.trim() ? prev.nombre : memorizado.producto,
        precioVenta: prev.precioVenta.trim() ? prev.precioVenta : String(memorizado.ultimoPrecio),
      }));
      return;
    }

    // 2. Sugerencia opcional online (Open Food Facts)
    const seq = ++lookupSeqRef.current;
    setBuscandoNombre(true);
    void buscarSugerenciaOnline(norm).then((sugerencia) => {
      if (lookupSeqRef.current !== seq) return;
      setBuscandoNombre(false);
      if (!sugerencia) return;
      setForm((prev) => {
        if (prev.nombre.trim()) return prev;
        return { ...prev, nombre: sugerencia };
      });
    });
  }

  function abrirNuevo(inicial?: Partial<FormProducto>): void {
    lookupSeqRef.current += 1;
    setBuscandoNombre(false);
    setErrorModal('');
    setEditandoId(null);
    setForm({ ...FORM_VACIO, ...inicial });
    setModalAbierto(true);
  }

  function abrirEditar(prod: Producto): void {
    lookupSeqRef.current += 1;
    setBuscandoNombre(false);
    setErrorModal('');
    setEditandoId(prod.id);
    setForm({
      nombre: prod.nombre,
      codigo: prod.codigo,
      precioVenta: String(prod.precioVenta),
      precioCosto: prod.precioCosto !== null ? String(prod.precioCosto) : '',
      stock: prod.stock !== null ? String(prod.stock) : '',
    });
    setModalAbierto(true);
  }

  useEffect(() => {
    const limpio = prefillTexto.trim();
    if (!limpio) return;
    const existente = buscarProductoPorCodigo(productos, limpio);
    if (existente) {
      abrirEditar(existente);
    } else {
      const esCodigo = Boolean(normalizarCodigoBarras(limpio));
      abrirNuevo(esCodigo ? { codigo: normalizarCodigoBarras(limpio) } : { nombre: limpio });
      if (esCodigo) buscarNombrePorCodigo(limpio);
    }
    onLimpiarPrefill();
  }, [prefillTexto, productos, onLimpiarPrefill]);

  const filtrados = useMemo(() => filtrarProductos(productos, busqueda), [productos, busqueda]);

  const duplicado = useMemo(
    () => (form.codigo.trim() ? buscarDuplicadoPorCodigo(productos, form.codigo, editandoId) : null),
    [productos, form.codigo, editandoId]
  );

  function handleCodigoEscaneado(codigo: string): void {
    setEscanerAbierto(false);
    if (modalAbierto) {
      setErrorModal('');
      setForm((prev) => ({ ...prev, codigo }));
      if (!editandoId) buscarNombrePorCodigo(codigo);
      return;
    }
    const existente = buscarProductoPorCodigo(productos, codigo);
    if (existente) {
      abrirEditar(existente);
      mostrarAviso(`Producto encontrado: ${existente.nombre}`);
    } else {
      abrirNuevo({ codigo });
      buscarNombrePorCodigo(codigo);
    }
  }

  function handleGuardar(e: React.FormEvent<HTMLFormElement>): void {
    e.preventDefault();
    const res = onGuardarProducto(form, editandoId);
    if (!res.ok) {
      setErrorModal(res.error);
      return;
    }
    setModalAbierto(false);
    mostrarAviso(editandoId ? 'Producto actualizado.' : 'Producto guardado.');
  }

  function handleEliminar(prod: Producto): void {
    if (!window.confirm(`¿Eliminar "${prod.nombre}" del catálogo?`)) return;
    onEliminarProducto(prod.id);
    mostrarAviso(`"${prod.nombre}" eliminado.`);
  }

  return (
    <section className="kf-view" aria-label="Productos y stock">
      {aviso ? (
        <div className="kf-toast ok" role="status" aria-live="polite">
          <span>{aviso}</span>
        </div>
      ) : null}

      <div className="kf-toolbar-row">
        <div className="kf-search-box">
          <Search size={18} className="kf-search-icon" />
          <input
            type="search"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Buscar para editar precio o stock..."
            aria-label="Buscar producto"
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
            aria-label="Escanear código"
          >
            <ScanBarcode size={20} />
          </button>
        </div>

        <button type="button" className="kf-btn kf-btn-primary" onClick={() => abrirNuevo()}>
          <Plus size={18} />
          <span>Nuevo</span>
        </button>
      </div>

      <div className="kf-section-bar">
        <h2 className="kf-section-title">
          Catálogo <span className="kf-count-pill tabular">{filtrados.length}</span>
        </h2>
      </div>

      <div className="kf-list-stack">
        {filtrados.map((prod) => {
          const estado = obtenerEstadoStock(prod.stock);
          return (
            <div key={prod.id} className="kf-list-row">
              <div className="kf-list-main">
                <strong>{prod.nombre}</strong>
                <span className="kf-muted">
                  {prod.codigo ? `Cód. ${prod.codigo}` : 'Sin código'}
                  {prod.stock !== null ? ` · Stock: ${prod.stock}` : ''}
                  {prod.precioCosto !== null ? ` · Costo: ${formatArs(prod.precioCosto)}` : ''}
                </span>
              </div>
              <div className="kf-list-right">
                {estado === 'sin_stock' || estado === 'bajo' ? (
                  <span className={`kf-stock-badge ${estado === 'sin_stock' ? 'out' : 'low'}`}>
                    {estado === 'sin_stock' ? 'Sin stock' : 'Bajo'}
                  </span>
                ) : null}
                <span className="kf-price-tag tabular">{formatArs(prod.precioVenta)}</span>
                <button
                  type="button"
                  className="kf-icon-btn"
                  onClick={() => abrirEditar(prod)}
                  aria-label={`Editar ${prod.nombre}`}
                >
                  <Edit2 size={16} />
                </button>
                <button
                  type="button"
                  className="kf-icon-btn danger"
                  onClick={() => handleEliminar(prod)}
                  aria-label={`Eliminar ${prod.nombre}`}
                >
                  <Trash2 size={16} />
                </button>
              </div>
            </div>
          );
        })}

        {filtrados.length === 0 ? (
          <div className="kf-empty-card">
            <p>No hay productos que coincidan.</p>
            <button type="button" className="kf-btn kf-btn-primary" onClick={() => abrirNuevo()}>
              <Plus size={18} />
              <span>Cargar producto</span>
            </button>
          </div>
        ) : null}
      </div>

      <dialog
        ref={dialogRef}
        className="kf-dialog"
        aria-labelledby="prod-modal-title"
        onClose={() => setModalAbierto(false)}
        {...({ closedby: 'any' } as Record<string, string>)}
      >
        <div className="kf-dialog-head">
          <h2 id="prod-modal-title">{editandoId ? 'Editar producto' : 'Nuevo producto'}</h2>
          <button
            type="button"
            className="kf-icon-btn"
            onClick={() => setModalAbierto(false)}
            aria-label="Cerrar"
          >
            <X size={20} />
          </button>
        </div>

        <form onSubmit={handleGuardar} className="kf-dialog-body kf-form">
          <div className="kf-field">
            <label htmlFor="prod-nombre">Nombre del producto *</label>
            <input
              id="prod-nombre"
              type="text"
              required
              maxLength={80}
              placeholder={buscandoNombre ? 'Buscando nombre...' : 'Ej: Coca-Cola 2.25L'}
              value={form.nombre}
              onChange={(e) => setForm((p) => ({ ...p, nombre: e.target.value }))}
            />
          </div>

          <div className="kf-field">
            <label htmlFor="prod-precio">Precio de venta ($) *</label>
            <input
              id="prod-precio"
              type="text"
              inputMode="decimal"
              required
              placeholder="Ej: 3400"
              value={form.precioVenta}
              onChange={(e) =>
                setForm((p) => ({ ...p, precioVenta: sanitizeDecimalInput(e.target.value) }))
              }
            />
          </div>

          <div className="kf-field">
            <label htmlFor="prod-codigo">Código de barras (opcional)</label>
            <div className="kf-code-row">
              <input
                id="prod-codigo"
                type="text"
                className="mono"
                maxLength={32}
                placeholder="Ej: 7790895000997"
                value={form.codigo}
                onChange={(e) => setForm((p) => ({ ...p, codigo: e.target.value }))}
              />
              <button
                type="button"
                className="kf-btn kf-btn-secondary"
                onClick={() => setEscanerAbierto(true)}
                aria-label="Escanear código con cámara"
              >
                <ScanBarcode size={19} />
              </button>
            </div>
            {duplicado ? (
              <span className="kf-alert-error">
                Ya existe &ldquo;{duplicado.nombre}&rdquo; con este código.
              </span>
            ) : null}
          </div>

          <div className="kf-grid-2">
            <div className="kf-field">
              <label htmlFor="prod-costo">Costo (opcional)</label>
              <input
                id="prod-costo"
                type="text"
                inputMode="decimal"
                placeholder="Ej: 2400"
                value={form.precioCosto}
                onChange={(e) =>
                  setForm((p) => ({ ...p, precioCosto: sanitizeDecimalInput(e.target.value) }))
                }
              />
            </div>

            <div className="kf-field">
              <label htmlFor="prod-stock">Stock (opcional)</label>
              <input
                id="prod-stock"
                type="text"
                inputMode="numeric"
                placeholder="Ej: 12"
                value={form.stock}
                onChange={(e) => {
                  const limpio = editandoId
                    ? e.target.value.replace(/(?!^-)[^0-9]/g, '')
                    : e.target.value.replace(/[^0-9]/g, '');
                  setForm((p) => ({ ...p, stock: limpio }));
                }}
              />
            </div>
          </div>

          {errorModal ? <p className="kf-alert-error">{errorModal}</p> : null}

          <button type="submit" className="kf-btn kf-btn-primary kf-btn-full">
            <Check size={19} />
            <span>Guardar producto</span>
          </button>
        </form>
      </dialog>

      <ScannerModal
        abierto={escanerAbierto}
        titulo="Escanear producto"
        onCodigoDetectado={handleCodigoEscaneado}
        onClose={() => setEscanerAbierto(false)}
      />
    </section>
  );
}
