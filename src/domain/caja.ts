import {
  MONTO_MAXIMO_REALISTA,
  formatArs,
  formatearFechaCorta,
  formatearHoraArgentina,
  parseMoneyAr,
  redondearCentavos,
} from './dinero';
import type { Venta } from './ventas';

export interface GastoCaja {
  id: string;
  dayKey: string;
  descripcion: string;
  monto: number;
  createdAtMs: number;
}

export interface AperturaCaja {
  dayKey: string;
  monto: number;
  updatedAtMs: number;
}

export interface CierreCaja {
  dayKey: string;
  cajaInicial: number;
  totalVentas: number;
  cantidadVentas: number;
  totalEfectivo: number;
  totalTransferencia: number;
  totalGastos: number;
  efectivoNetoEsperado: number;
  closedAtMs: number;
}

export interface ResumenCajaDia {
  dayKey: string;
  cantidadVentas: number;
  cajaInicial: number;
  totalEfectivo: number;
  totalTransferencia: number;
  totalVentas: number;
  totalGastos: number;
  efectivoNetoEsperado: number;
  gananciaBrutaEstimada: number | null;
}

export function guardarAperturaCaja(
  aperturas: Readonly<Record<string, AperturaCaja>>,
  dayKey: string,
  montoRaw: string | number,
  ahoraMs: number = Date.now()
): { ok: true; aperturas: Record<string, AperturaCaja>; apertura: AperturaCaja } | { ok: false; error: string } {
  const rawStr = String(montoRaw).trim();
  if (rawStr.startsWith('-')) {
    return { ok: false, error: 'La caja inicial no puede ser negativa.' };
  }
  const monto = rawStr === '' ? 0 : parseMoneyAr(montoRaw);
  if (!Number.isFinite(monto) || monto < 0 || monto > MONTO_MAXIMO_REALISTA) {
    return { ok: false, error: 'Ingresá un monto de caja inicial válido ($ 0 o mayor).' };
  }

  const apertura: AperturaCaja = {
    dayKey,
    monto,
    updatedAtMs: ahoraMs,
  };

  return {
    ok: true,
    apertura,
    aperturas: {
      ...aperturas,
      [dayKey]: apertura,
    },
  };
}

export function registrarGastoCaja(
  gastos: readonly GastoCaja[],
  params: {
    dayKey: string;
    descripcion: string;
    montoRaw: string | number;
    ahoraMs?: number;
    gastoId?: string;
  }
): { ok: true; gastos: GastoCaja[]; gasto: GastoCaja } | { ok: false; error: string } {
  const descripcion = params.descripcion.trim().slice(0, 100);
  if (descripcion.length < 2) {
    return { ok: false, error: 'Ingresá una descripción para el gasto (mín. 2 caracteres).' };
  }
  const monto = parseMoneyAr(params.montoRaw);
  if (!Number.isFinite(monto) || monto <= 0 || monto > MONTO_MAXIMO_REALISTA) {
    return { ok: false, error: 'Ingresá un monto de gasto válido mayor a $ 0.' };
  }

  const nowMs = params.ahoraMs ?? Date.now();
  const gasto: GastoCaja = {
    id: params.gastoId ?? `g-${nowMs}-${Math.random().toString(36).slice(2, 6)}`,
    dayKey: params.dayKey,
    descripcion,
    monto,
    createdAtMs: nowMs,
  };

  return {
    ok: true,
    gasto,
    gastos: [gasto, ...gastos],
  };
}

export function eliminarGastoCaja(gastos: readonly GastoCaja[], gastoId: string): GastoCaja[] {
  return gastos.filter((g) => g.id !== gastoId);
}

export function calcularResumenCajaDia(params: {
  dayKey: string;
  ventas: readonly Venta[];
  gastos: readonly GastoCaja[];
  apertura: AperturaCaja | null;
}): ResumenCajaDia {
  const ventasDia = params.ventas.filter((v) => v.dayKey === params.dayKey && !v.anulada);
  const gastosDia = params.gastos.filter((g) => g.dayKey === params.dayKey);

  const totalEfectivo = redondearCentavos(
    ventasDia.reduce((acc, v) => acc + v.montoEfectivo, 0)
  );
  const totalTransferencia = redondearCentavos(
    ventasDia.reduce((acc, v) => acc + v.montoTransferencia, 0)
  );
  const totalVentas = redondearCentavos(totalEfectivo + totalTransferencia);
  const totalGastos = redondearCentavos(
    gastosDia.reduce((acc, g) => acc + g.monto, 0)
  );
  const cajaInicial = redondearCentavos(params.apertura?.monto ?? 0);
  const efectivoNetoEsperado = redondearCentavos(cajaInicial + totalEfectivo - totalGastos);

  let tieneCostos = false;
  let ventasConCosto = 0;
  let costoTotal = 0;
  for (const venta of ventasDia) {
    for (const item of venta.items) {
      if (item.costoUnitario !== null) {
        tieneCostos = true;
        ventasConCosto += item.subtotal;
        costoTotal += item.costoUnitario * item.cantidad;
      }
    }
  }

  const gananciaBrutaEstimada = tieneCostos
    ? redondearCentavos(ventasConCosto - costoTotal)
    : null;

  return {
    dayKey: params.dayKey,
    cantidadVentas: ventasDia.length,
    cajaInicial,
    totalEfectivo,
    totalTransferencia,
    totalVentas,
    totalGastos,
    efectivoNetoEsperado,
    gananciaBrutaEstimada,
  };
}

export function cerrarCajaDia(
  cierres: Readonly<Record<string, CierreCaja>>,
  resumen: ResumenCajaDia,
  ahoraMs: number = Date.now()
): { cierres: Record<string, CierreCaja>; cierre: CierreCaja } {
  const cierre: CierreCaja = {
    dayKey: resumen.dayKey,
    cajaInicial: resumen.cajaInicial,
    totalVentas: resumen.totalVentas,
    cantidadVentas: resumen.cantidadVentas,
    totalEfectivo: resumen.totalEfectivo,
    totalTransferencia: resumen.totalTransferencia,
    totalGastos: resumen.totalGastos,
    efectivoNetoEsperado: resumen.efectivoNetoEsperado,
    closedAtMs: ahoraMs,
  };

  return {
    cierre,
    cierres: {
      ...cierres,
      [resumen.dayKey]: cierre,
    },
  };
}

export function cierreDifiereDeResumen(
  cierre: CierreCaja | null,
  resumen: ResumenCajaDia
): boolean {
  if (!cierre) return false;
  return (
    Math.abs(cierre.totalVentas - resumen.totalVentas) > 0.01 ||
    Math.abs(cierre.efectivoNetoEsperado - resumen.efectivoNetoEsperado) > 0.01 ||
    cierre.cantidadVentas !== resumen.cantidadVentas
  );
}

/**
 * Genera el texto plano de cierre de caja para WhatsApp SIN EMOJIS.
 */
export function generarResumenWhatsappCaja(params: {
  nombreNegocio: string;
  resumen: ResumenCajaDia;
  cierre: CierreCaja | null;
}): string {
  const negocio = params.nombreNegocio.trim() || 'Mi Kiosco';
  const fecha = formatearFechaCorta(params.resumen.dayKey);
  const { resumen, cierre } = params;

  const lineas: string[] = [
    `CIERRE DE CAJA - ${negocio}`,
    `Fecha: ${fecha}`,
  ];

  if (cierre) {
    lineas.push(`Estado: Caja cerrada (${formatearHoraArgentina(cierre.closedAtMs)})`);
  } else {
    lineas.push('Estado: Arqueo parcial (caja abierta)');
  }

  lineas.push(
    '',
    `Ventas realizadas: ${resumen.cantidadVentas}`,
    `Total vendido: ${formatArs(resumen.totalVentas)}`,
    `- Efectivo: ${formatArs(resumen.totalEfectivo)}`,
    `- Transferencia / QR: ${formatArs(resumen.totalTransferencia)}`,
    '',
    `Caja inicial (cambio): ${formatArs(resumen.cajaInicial)}`,
    `Gastos / Retiros: ${formatArs(resumen.totalGastos)}`,
    `Efectivo neto esperado en caja: ${formatArs(resumen.efectivoNetoEsperado)}`
  );

  if (resumen.gananciaBrutaEstimada !== null) {
    lineas.push(`Ganancia bruta estimada: ${formatArs(resumen.gananciaBrutaEstimada)}`);
  }

  return lineas.join('\n');
}

export function construirUrlWhatsapp(texto: string): string {
  return `https://wa.me/?text=${encodeURIComponent(texto)}`;
}
