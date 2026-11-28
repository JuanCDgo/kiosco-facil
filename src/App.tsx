import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Moon, Store, Sun } from 'lucide-react';
import { guardarEstadoLocal, leerEstadoLocal } from './domain/storage';
import type { EstadoKiosco, RespaldoKioscoFacil } from './domain/respaldo';
import type { IdentidadComercio, TemaApp } from './domain/identidad';
import {
  eliminarProductoDeLista,
  guardarProductoEnLista,
  type Producto,
  type ProductoInput,
} from './domain/productos';
import { registrarProductoEnCatalogo } from './domain/catalogoCodigos';
import {
  anularVentaEnEstado,
  calcularUnidadesCarrito,
  confirmarVenta,
  type ItemCarrito,
  type MetodoPago,
} from './domain/ventas';
import {
  calcularResumenCajaDia,
  cerrarCajaDia,
  eliminarGastoCaja,
  guardarAperturaCaja,
  registrarGastoCaja,
} from './domain/caja';
import { activarLicenciaConCodigo, evaluarAccesoLicencia } from './domain/licencia';
import { BottomNav, type TabActiva } from './components/BottomNav';
import { LicenciaVencidaView } from './components/LicenciaVencidaView';
import { CobrarView } from './views/CobrarView';
import { ProductosView } from './views/ProductosView';
import { CajaView } from './views/CajaView';
import { NegocioView } from './views/NegocioView';

const SUBTITULO_TAB: Record<TabActiva, string> = {
  cobrar: 'Terminal de cobro',
  productos: 'Productos y stock',
  caja: 'Caja y arqueo',
  negocio: 'Negocio y respaldo',
};

export function App(): React.JSX.Element {
  const [estado, setEstado] = useState<EstadoKiosco>(() => leerEstadoLocal());
  const [tabActiva, setTabActiva] = useState<TabActiva>('cobrar');
  const [carrito, setCarrito] = useState<ItemCarrito[]>([]);
  const [prefillProducto, setPrefillProducto] = useState('');

  useEffect(() => {
    guardarEstadoLocal(estado);
  }, [estado]);

  useEffect(() => {
    const tema = estado.identidad.tema;
    document.documentElement.dataset.theme = tema;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', tema === 'noche' ? '#133B47' : '#0F4C5C');
    }
  }, [estado.identidad.tema]);

  const unidadesCarrito = useMemo(() => calcularUnidadesCarrito(carrito), [carrito]);
  const accesoLicencia = useMemo(
    () => evaluarAccesoLicencia(estado.licencia, estado.identidad.nombre),
    [estado.licencia, estado.identidad.nombre]
  );

  const limpiarPrefill = useCallback(() => setPrefillProducto(''), []);

  function handleActivarLicencia(
    nombreNegocio: string,
    codigo: string
  ): { ok: true } | { ok: false; error: string } {
    const res = activarLicenciaConCodigo(estado.licencia, nombreNegocio, codigo);
    if (!res.ok) return res;
    setEstado((prev) => ({
      ...prev,
      identidad: { ...prev.identidad, nombre: nombreNegocio.trim() || prev.identidad.nombre },
      licencia: res.licencia,
    }));
    return { ok: true };
  }

  function handleCambiarTema(tema: TemaApp): void {
    setEstado((prev) => ({
      ...prev,
      identidad: { ...prev.identidad, tema },
    }));
  }

  function handleGuardarIdentidad(identidad: IdentidadComercio): void {
    setEstado((prev) => ({ ...prev, identidad }));
  }

  function handleGuardarProducto(
    input: ProductoInput,
    editarId?: string | null
  ): { ok: true; producto: Producto } | { ok: false; error: string } {
    const res = guardarProductoEnLista(estado.productos, input, { editarId });
    if (!res.ok) return res;

    setEstado((prev) => ({
      ...prev,
      productos: res.productos,
      catalogoCodigos: res.producto.codigo
        ? registrarProductoEnCatalogo(prev.catalogoCodigos, {
            codigo: res.producto.codigo,
            producto: res.producto.nombre,
            precioUnitario: res.producto.precioVenta,
          })
        : prev.catalogoCodigos,
    }));

    return { ok: true, producto: res.producto };
  }

  function handleEliminarProducto(productoId: string): void {
    setEstado((prev) => ({
      ...prev,
      productos: eliminarProductoDeLista(prev.productos, productoId),
    }));
    setCarrito((prev) => prev.filter((it) => it.productId !== productoId));
  }

  function handleConfirmarVenta(params: {
    metodoPago: MetodoPago;
    pagaConRaw: string;
    mixEfectivoRaw: string;
  }): { ok: true; total: number } | { ok: false; error: string } {
    const res = confirmarVenta({
      carrito,
      productos: estado.productos,
      ventas: estado.ventas,
      metodoPago: params.metodoPago,
      pagaConRaw: params.pagaConRaw,
      mixEfectivoRaw: params.mixEfectivoRaw,
    });
    if (!res.ok) return res;

    setEstado((prev) => ({
      ...prev,
      ventas: res.ventas,
      productos: res.productos,
    }));
    setCarrito([]);
    return { ok: true, total: res.venta.total };
  }

  function handleAnularVenta(ventaId: string): { ok: true } | { ok: false; error: string } {
    const res = anularVentaEnEstado({
      ventaId,
      ventas: estado.ventas,
      productos: estado.productos,
    });
    if (!res.ok) return res;

    setEstado((prev) => ({
      ...prev,
      ventas: res.ventas,
      productos: res.productos,
    }));
    return { ok: true };
  }

  function handleGuardarApertura(
    dayKey: string,
    montoRaw: string
  ): { ok: true } | { ok: false; error: string } {
    const res = guardarAperturaCaja(estado.aperturas, dayKey, montoRaw);
    if (!res.ok) return res;
    setEstado((prev) => ({ ...prev, aperturas: res.aperturas }));
    return { ok: true };
  }

  function handleRegistrarGasto(
    dayKey: string,
    descripcion: string,
    montoRaw: string
  ): { ok: true } | { ok: false; error: string } {
    const res = registrarGastoCaja(estado.gastos, { dayKey, descripcion, montoRaw });
    if (!res.ok) return res;
    setEstado((prev) => ({ ...prev, gastos: res.gastos }));
    return { ok: true };
  }

  function handleEliminarGasto(gastoId: string): void {
    setEstado((prev) => ({
      ...prev,
      gastos: eliminarGastoCaja(prev.gastos, gastoId),
    }));
  }

  function handleCerrarDia(dayKey: string): void {
    const resumen = calcularResumenCajaDia({
      dayKey,
      ventas: estado.ventas,
      gastos: estado.gastos,
      apertura: estado.aperturas[dayKey] ?? null,
    });
    const { cierres } = cerrarCajaDia(estado.cierres, resumen);
    setEstado((prev) => ({ ...prev, cierres }));
  }

  function handleRestaurarRespaldo(respaldo: RespaldoKioscoFacil): void {
    setEstado(respaldo.estado);
    setCarrito([]);
  }

  const esNoche = estado.identidad.tema === 'noche';

  return (
    <div className={`kf-shell ${tabActiva === 'cobrar' && carrito.length > 0 ? 'has-cart' : ''}`}>
      <header className="kf-header">
        <div className="kf-header-brand">
          {estado.identidad.logoBase64 ? (
            <img
              src={estado.identidad.logoBase64}
              alt={`Logo ${estado.identidad.nombre}`}
              className="kf-header-logo"
            />
          ) : (
            <span className="kf-header-mark" aria-hidden="true">
              <Store size={19} />
            </span>
          )}
          <div className="kf-header-titles">
            <h1>{estado.identidad.nombre}</h1>
            <span className="kf-header-sub">{SUBTITULO_TAB[tabActiva]}</span>
          </div>
        </div>

        <div className="kf-header-actions">
          <button
            type="button"
            className="kf-theme-btn"
            onClick={() => handleCambiarTema(esNoche ? 'dia' : 'noche')}
            aria-label={esNoche ? 'Cambiar a modo Día' : 'Cambiar a modo Noche'}
          >
            {esNoche ? <Sun size={16} /> : <Moon size={16} />}
            <span>{esNoche ? 'Día' : 'Noche'}</span>
          </button>
        </div>
      </header>

      <main className="kf-main">
        {accesoLicencia.estado === 'vencida' ? (
          <LicenciaVencidaView estado={estado} onActivar={handleActivarLicencia} />
        ) : (
          <>
            {accesoLicencia.estado === 'prueba' && accesoLicencia.mostrarAviso ? (
              <div className="kf-toast warn" role="status">
                <span>
                  Prueba gratuita: te quedan {accesoLicencia.diasRestantes}{' '}
                  {accesoLicencia.diasRestantes === 1 ? 'día' : 'días'}.
                </span>
                <button
                  type="button"
                  className="kf-toast-btn"
                  onClick={() => setTabActiva('negocio')}
                >
                  Activar
                </button>
              </div>
            ) : null}

            {tabActiva === 'cobrar' ? (
              <CobrarView
                productos={estado.productos}
                identidad={estado.identidad}
                carrito={carrito}
                setCarrito={setCarrito}
                onConfirmarVenta={handleConfirmarVenta}
                onIrACrearProducto={(codigoOTexto) => {
                  setPrefillProducto(codigoOTexto);
                  setTabActiva('productos');
                }}
              />
            ) : null}

            {tabActiva === 'productos' ? (
              <ProductosView
                productos={estado.productos}
                catalogoCodigos={estado.catalogoCodigos}
                prefillTexto={prefillProducto}
                onLimpiarPrefill={limpiarPrefill}
                onGuardarProducto={handleGuardarProducto}
                onEliminarProducto={handleEliminarProducto}
              />
            ) : null}

            {tabActiva === 'caja' ? (
              <CajaView
                nombreNegocio={estado.identidad.nombre}
                ventas={estado.ventas}
                gastos={estado.gastos}
                aperturas={estado.aperturas}
                cierres={estado.cierres}
                onGuardarApertura={handleGuardarApertura}
                onRegistrarGasto={handleRegistrarGasto}
                onEliminarGasto={handleEliminarGasto}
                onAnularVenta={handleAnularVenta}
                onCerrarDia={handleCerrarDia}
              />
            ) : null}

            {tabActiva === 'negocio' ? (
              <NegocioView
                estado={estado}
                accesoLicencia={accesoLicencia}
                onGuardarIdentidad={handleGuardarIdentidad}
                onCambiarTema={handleCambiarTema}
                onActivarLicencia={handleActivarLicencia}
                onRestaurarRespaldo={handleRestaurarRespaldo}
              />
            ) : null}
          </>
        )}
      </main>

      {accesoLicencia.estado !== 'vencida' ? (
        <BottomNav
          tabActiva={tabActiva}
          onChange={setTabActiva}
          unidadesCarrito={unidadesCarrito}
        />
      ) : null}
    </div>
  );
}

export default App;
