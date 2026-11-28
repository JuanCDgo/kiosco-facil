import { obtenerHoyArgentinaISO, parseMoneyAr, redondearCentavos } from './dinero';
import { sanitizarCatalogoCodigos, type CatalogoCodigos } from './catalogoCodigos';
import { sanitizarIdentidad, type IdentidadComercio } from './identidad';
import { sanitizarLicencia, type LicenciaEstado } from './licencia';
import type { Producto } from './productos';
import type { ItemVenta, MetodoPago, Venta } from './ventas';
import type { AperturaCaja, CierreCaja, GastoCaja } from './caja';

export interface EstadoKiosco {
  identidad: IdentidadComercio;
  licencia: LicenciaEstado;
  productos: Producto[];
  ventas: Venta[];
  gastos: GastoCaja[];
  aperturas: Record<string, AperturaCaja>;
  cierres: Record<string, CierreCaja>;
  catalogoCodigos: CatalogoCodigos;
}

export interface RespaldoKioscoFacil {
  version: 2;
  app: 'kiosco-facil';
  exportadoEn: string;
  estado: EstadoKiosco;
}

export type ResultadoImportacion =
  | { ok: true; data: RespaldoKioscoFacil }
  | { ok: false; error: string };

const DAY_KEY_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export function serializarRespaldo(
  estado: EstadoKiosco,
  exportadoEn: string = obtenerHoyArgentinaISO()
): string {
  const payload: RespaldoKioscoFacil = {
    version: 2,
    app: 'kiosco-facil',
    exportadoEn,
    estado: {
      identidad: sanitizarIdentidad(estado.identidad),
      licencia: sanitizarLicencia(estado.licencia, exportadoEn),
      productos: [...estado.productos],
      ventas: [...estado.ventas],
      gastos: [...estado.gastos],
      aperturas: { ...estado.aperturas },
      cierres: { ...estado.cierres },
      catalogoCodigos: sanitizarCatalogoCodigos(estado.catalogoCodigos),
    },
  };
  return JSON.stringify(payload, null, 2);
}

export function nombreArchivoRespaldo(fechaISO: string = obtenerHoyArgentinaISO()): string {
  const limpia = DAY_KEY_REGEX.test(fechaISO) ? fechaISO : 'backup';
  return `kiosco-facil-respaldo-${limpia}.json`;
}

function sanitizarProductos(raw: unknown): Producto[] {
  if (!Array.isArray(raw)) return [];
  const res: Producto[] = [];
  for (let i = 0; i < raw.length; i += 1) {
    const it = raw[i];
    if (typeof it !== 'object' || it === null) continue;
    const p = it as Record<string, unknown>;
    const nombre = typeof p.nombre === 'string' ? p.nombre.trim().slice(0, 80) : '';
    const precioVenta =
      typeof p.precioVenta === 'number' || typeof p.precioVenta === 'string'
        ? parseMoneyAr(p.precioVenta)
        : 0;
    if (nombre.length < 2 || precioVenta <= 0) continue;

    const precioCosto =
      p.precioCosto === null || p.precioCosto === undefined || p.precioCosto === ''
        ? null
        : parseMoneyAr(typeof p.precioCosto === 'number' || typeof p.precioCosto === 'string' ? p.precioCosto : 0);

    const stock =
      typeof p.stock === 'number' && Number.isFinite(p.stock)
        ? Math.trunc(p.stock)
        : null;

    res.push({
      id: typeof p.id === 'string' && p.id.trim() ? p.id.trim() : `imp-p-${i}`,
      nombre,
      codigo: typeof p.codigo === 'string' ? p.codigo.trim().slice(0, 32).toUpperCase() : '',
      precioVenta,
      precioCosto,
      stock,
      activo: p.activo !== false,
    });
  }
  return res;
}

function sanitizarVentas(raw: unknown): Venta[] {
  if (!Array.isArray(raw)) return [];
  const res: Venta[] = [];
  for (let i = 0; i < raw.length; i += 1) {
    const it = raw[i];
    if (typeof it !== 'object' || it === null) continue;
    const v = it as Record<string, unknown>;
    const dayKey = typeof v.dayKey === 'string' && DAY_KEY_REGEX.test(v.dayKey) ? v.dayKey : '';
    const total =
      typeof v.total === 'number' || typeof v.total === 'string' ? parseMoneyAr(v.total) : 0;
    if (!dayKey || total <= 0) continue;

    const metodoPago: MetodoPago =
      v.metodoPago === 'transferencia' || v.metodoPago === 'mixto' ? v.metodoPago : 'efectivo';

    const itemsRaw = Array.isArray(v.items) ? v.items : [];
    const items: ItemVenta[] = [];
    for (const itemObj of itemsRaw) {
      if (typeof itemObj !== 'object' || itemObj === null) continue;
      const im = itemObj as Record<string, unknown>;
      const nombre = typeof im.nombre === 'string' ? im.nombre.trim().slice(0, 80) : '';
      const precioUnitario =
        typeof im.precioUnitario === 'number' || typeof im.precioUnitario === 'string'
          ? parseMoneyAr(im.precioUnitario)
          : 0;
      const cantidad = typeof im.cantidad === 'number' && im.cantidad > 0 ? Math.trunc(im.cantidad) : 1;
      if (!nombre || precioUnitario <= 0) continue;
      items.push({
        productId: typeof im.productId === 'string' ? im.productId : null,
        nombre,
        precioUnitario,
        costoUnitario: typeof im.costoUnitario === 'number' ? redondearCentavos(im.costoUnitario) : null,
        cantidad,
        subtotal: redondearCentavos(precioUnitario * cantidad),
      });
    }

    const montoEfectivo =
      typeof v.montoEfectivo === 'number' ? redondearCentavos(Math.max(0, v.montoEfectivo)) : metodoPago === 'efectivo' ? total : 0;
    const montoTransferencia =
      typeof v.montoTransferencia === 'number' ? redondearCentavos(Math.max(0, v.montoTransferencia)) : metodoPago === 'transferencia' ? total : 0;

    res.push({
      id: typeof v.id === 'string' && v.id.trim() ? v.id.trim() : `imp-v-${i}`,
      dayKey,
      createdAtMs: typeof v.createdAtMs === 'number' && Number.isFinite(v.createdAtMs) ? v.createdAtMs : Date.now(),
      items,
      total,
      metodoPago,
      montoEfectivo,
      montoTransferencia,
      pagaCon: typeof v.pagaCon === 'number' && v.pagaCon > 0 ? redondearCentavos(v.pagaCon) : null,
      vuelto: typeof v.vuelto === 'number' && v.vuelto > 0 ? redondearCentavos(v.vuelto) : 0,
      anulada: v.anulada === true,
    });
  }
  return res;
}

function sanitizarGastos(raw: unknown): GastoCaja[] {
  if (!Array.isArray(raw)) return [];
  const res: GastoCaja[] = [];
  for (let i = 0; i < raw.length; i += 1) {
    const it = raw[i];
    if (typeof it !== 'object' || it === null) continue;
    const g = it as Record<string, unknown>;
    const dayKey = typeof g.dayKey === 'string' && DAY_KEY_REGEX.test(g.dayKey) ? g.dayKey : '';
    const descripcion = typeof g.descripcion === 'string' ? g.descripcion.trim().slice(0, 100) : '';
    const monto = typeof g.monto === 'number' || typeof g.monto === 'string' ? parseMoneyAr(g.monto) : 0;
    if (!dayKey || !descripcion || monto <= 0) continue;
    res.push({
      id: typeof g.id === 'string' && g.id.trim() ? g.id.trim() : `imp-g-${i}`,
      dayKey,
      descripcion,
      monto,
      createdAtMs: typeof g.createdAtMs === 'number' && Number.isFinite(g.createdAtMs) ? g.createdAtMs : Date.now(),
    });
  }
  return res;
}

function sanitizarAperturas(raw: unknown): Record<string, AperturaCaja> {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return {};
  const res: Record<string, AperturaCaja> = {};
  for (const [k, val] of Object.entries(raw as Record<string, unknown>)) {
    if (!DAY_KEY_REGEX.test(k) || typeof val !== 'object' || val === null) continue;
    const a = val as Record<string, unknown>;
    const monto = typeof a.monto === 'number' || typeof a.monto === 'string' ? parseMoneyAr(a.monto) : 0;
    res[k] = {
      dayKey: k,
      monto,
      updatedAtMs: typeof a.updatedAtMs === 'number' && Number.isFinite(a.updatedAtMs) ? a.updatedAtMs : Date.now(),
    };
  }
  return res;
}

function sanitizarCierres(raw: unknown): Record<string, CierreCaja> {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return {};
  const res: Record<string, CierreCaja> = {};
  for (const [k, val] of Object.entries(raw as Record<string, unknown>)) {
    if (!DAY_KEY_REGEX.test(k) || typeof val !== 'object' || val === null) continue;
    const c = val as Record<string, unknown>;
    res[k] = {
      dayKey: k,
      cajaInicial: typeof c.cajaInicial === 'number' ? redondearCentavos(c.cajaInicial) : 0,
      totalVentas: typeof c.totalVentas === 'number' ? redondearCentavos(c.totalVentas) : 0,
      cantidadVentas: typeof c.cantidadVentas === 'number' ? Math.max(0, Math.trunc(c.cantidadVentas)) : 0,
      totalEfectivo: typeof c.totalEfectivo === 'number' ? redondearCentavos(c.totalEfectivo) : 0,
      totalTransferencia: typeof c.totalTransferencia === 'number' ? redondearCentavos(c.totalTransferencia) : 0,
      totalGastos: typeof c.totalGastos === 'number' ? redondearCentavos(c.totalGastos) : 0,
      efectivoNetoEsperado: typeof c.efectivoNetoEsperado === 'number' ? redondearCentavos(c.efectivoNetoEsperado) : 0,
      closedAtMs: typeof c.closedAtMs === 'number' && Number.isFinite(c.closedAtMs) ? c.closedAtMs : Date.now(),
    };
  }
  return res;
}

export function sanitizarEstadoKiosco(raw: unknown): EstadoKiosco {
  if (typeof raw !== 'object' || raw === null) {
    return {
      identidad: sanitizarIdentidad(null),
      licencia: sanitizarLicencia(null),
      productos: [],
      ventas: [],
      gastos: [],
      aperturas: {},
      cierres: {},
      catalogoCodigos: {},
    };
  }
  const obj = raw as Record<string, unknown>;
  return {
    identidad: sanitizarIdentidad(obj.identidad),
    licencia: sanitizarLicencia(obj.licencia),
    productos: sanitizarProductos(obj.productos),
    ventas: sanitizarVentas(obj.ventas),
    gastos: sanitizarGastos(obj.gastos),
    aperturas: sanitizarAperturas(obj.aperturas),
    cierres: sanitizarCierres(obj.cierres),
    catalogoCodigos: sanitizarCatalogoCodigos(obj.catalogoCodigos),
  };
}

export function parsearRespaldo(rawJson: string): ResultadoImportacion {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson) as unknown;
  } catch {
    return { ok: false, error: 'El archivo no es un JSON válido.' };
  }

  if (typeof parsed !== 'object' || parsed === null) {
    return { ok: false, error: 'El respaldo tiene un formato inválido.' };
  }

  const obj = parsed as Record<string, unknown>;
  if (obj.app !== 'kiosco-facil' || typeof obj.estado !== 'object' || obj.estado === null) {
    return { ok: false, error: 'El archivo no corresponde a un respaldo válido de KioscoFácil.' };
  }

  const hoy = obtenerHoyArgentinaISO();
  const exportadoEn =
    typeof obj.exportadoEn === 'string' && DAY_KEY_REGEX.test(obj.exportadoEn)
      ? obj.exportadoEn
      : hoy;

  return {
    ok: true,
    data: {
      version: 2,
      app: 'kiosco-facil',
      exportadoEn,
      estado: sanitizarEstadoKiosco(obj.estado),
    },
  };
}
