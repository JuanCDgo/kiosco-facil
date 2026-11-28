import { describe, expect, it } from 'vitest';
import {
  actualizarCantidadCarrito,
  agregarMontoLibreAlCarrito,
  agregarProductoAlCarrito,
  anularVentaEnEstado,
  calcularDesgloseMixto,
  calcularTotalCarrito,
  calcularVuelto,
  confirmarVenta,
  detectarAlertasStockNegativo,
} from './ventas';
import type { Producto } from './productos';

const PRODS: Producto[] = [
  {
    id: 'p1',
    nombre: 'Alfajor Triple',
    codigo: '7790580123456',
    precioVenta: 1500,
    precioCosto: 950,
    stock: 2,
    activo: true,
  },
];

describe('ventas, carrito y cobro', () => {
  it('gestiona carrito, monto libre y alertas de stock negativo sin bloquear', () => {
    let carrito = agregarProductoAlCarrito([], PRODS[0]);
    carrito = agregarProductoAlCarrito(carrito, PRODS[0]);
    carrito = actualizarCantidadCarrito(carrito, 'p1', 1); // 3 unidades (> stock 2)
    expect(calcularTotalCarrito(carrito)).toBe(4500);

    const alertas = detectarAlertasStockNegativo(carrito, PRODS);
    expect(alertas).toHaveLength(1);
    expect(alertas[0].stockResultante).toBe(-1);

    const conLibre = agregarMontoLibreAlCarrito(carrito, '800', 'Caramelos', 'free-1');
    expect(conLibre.ok).toBe(true);
    if (conLibre.ok) {
      expect(calcularTotalCarrito(conLibre.carrito)).toBe(5300);
    }
  });

  it('calcula vuelto y pago mixto correctamente', () => {
    expect(calcularVuelto(3000, '5000')).toBe(2000);
    expect(calcularVuelto(3000, '2000')).toBe(0);

    const mixOk = calcularDesgloseMixto(6400, '2000');
    expect(mixOk).toEqual({ montoEfectivo: 2000, montoTransferencia: 4400, esValido: true });

    const mixMal = calcularDesgloseMixto(6400, '6400');
    expect(mixMal.esValido).toBe(false);
  });

  it('confirma venta descontando stock y al anular lo devuelve', () => {
    const carrito = actualizarCantidadCarrito(agregarProductoAlCarrito([], PRODS[0]), 'p1', 1);
    const res = confirmarVenta({
      carrito,
      productos: PRODS,
      ventas: [],
      metodoPago: 'efectivo',
      pagaConRaw: '5000',
      ahoraMs: 1700000000000,
      dayKey: '2026-11-27',
      ventaId: 'v-1',
    });

    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(res.venta.total).toBe(3000);
    expect(res.venta.vuelto).toBe(2000);
    expect(res.productos[0].stock).toBe(0);

    const anulada = anularVentaEnEstado({
      ventaId: 'v-1',
      ventas: res.ventas,
      productos: res.productos,
    });
    expect(anulada.ok).toBe(true);
    if (!anulada.ok) return;

    expect(anulada.ventas[0].anulada).toBe(true);
    expect(anulada.productos[0].stock).toBe(2);
  });
});
