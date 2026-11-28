import { describe, expect, it } from 'vitest';
import {
  calcularResumenCajaDia,
  cerrarCajaDia,
  cierreDifiereDeResumen,
  generarResumenWhatsappCaja,
  guardarAperturaCaja,
  registrarGastoCaja,
} from './caja';
import type { Venta } from './ventas';

const VENTAS: Venta[] = [
  {
    id: 'v1',
    dayKey: '2026-11-27',
    createdAtMs: 1764270000000,
    items: [
      {
        productId: 'p1',
        nombre: 'Alfajor Triple',
        precioUnitario: 1500,
        costoUnitario: 900,
        cantidad: 2,
        subtotal: 3000,
      },
    ],
    total: 3000,
    metodoPago: 'efectivo',
    montoEfectivo: 3000,
    montoTransferencia: 0,
    pagaCon: 5000,
    vuelto: 2000,
    anulada: false,
  },
  {
    id: 'v2',
    dayKey: '2026-11-27',
    createdAtMs: 1764271000000,
    items: [
      {
        productId: null,
        nombre: 'Varios',
        precioUnitario: 4000,
        costoUnitario: null,
        cantidad: 1,
        subtotal: 4000,
      },
    ],
    total: 4000,
    metodoPago: 'mixto',
    montoEfectivo: 1500,
    montoTransferencia: 2500,
    pagaCon: null,
    vuelto: 0,
    anulada: false,
  },
  {
    id: 'v3',
    dayKey: '2026-11-27',
    createdAtMs: 1764272000000,
    items: [],
    total: 9999,
    metodoPago: 'efectivo',
    montoEfectivo: 9999,
    montoTransferencia: 0,
    pagaCon: null,
    vuelto: 0,
    anulada: true,
  },
];

describe('caja, apertura, gastos, cierre y WhatsApp', () => {
  it('calcula apertura, ventas válidas, gastos, neto esperado y ganancia bruta', () => {
    const ap = guardarAperturaCaja({}, '2026-11-27', '10000', 1764260000000);
    expect(ap.ok).toBe(true);
    if (!ap.ok) return;

    const gasto = registrarGastoCaja([], {
      dayKey: '2026-11-27',
      descripcion: 'Proveedor pan',
      montoRaw: '2.000',
      ahoraMs: 1764273000000,
      gastoId: 'g1',
    });
    expect(gasto.ok).toBe(true);
    if (!gasto.ok) return;

    const resumen = calcularResumenCajaDia({
      dayKey: '2026-11-27',
      ventas: VENTAS,
      gastos: gasto.gastos,
      apertura: ap.apertura,
    });

    expect(resumen.cantidadVentas).toBe(2);
    expect(resumen.totalEfectivo).toBe(4500);
    expect(resumen.totalTransferencia).toBe(2500);
    expect(resumen.totalVentas).toBe(7000);
    expect(resumen.totalGastos).toBe(2000);
    expect(resumen.efectivoNetoEsperado).toBe(12500); // 10000 + 4500 - 2000
    expect(resumen.gananciaBrutaEstimada).toBe(1200); // (3000 - 1800)

    const { cierre } = cerrarCajaDia({}, resumen, 1764280000000);
    expect(cierreDifiereDeResumen(cierre, resumen)).toBe(false);
    expect(cierreDifiereDeResumen(cierre, { ...resumen, totalVentas: 8000 })).toBe(true);

    const textoWa = generarResumenWhatsappCaja({
      nombreNegocio: 'Kiosco San Martín',
      resumen,
      cierre,
    });
    expect(textoWa).toContain('CIERRE DE CAJA - Kiosco San Martín');
    expect(textoWa).toContain('Efectivo neto esperado en caja: $ 12.500');
    // Cero emojis en el mensaje de WhatsApp
    expect(/\p{Extended_Pictographic}/u.test(textoWa)).toBe(false);
  });
});
