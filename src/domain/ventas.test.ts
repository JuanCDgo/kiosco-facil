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
  quitarItemCarrito,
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
  {
    id: 'p2',
    nombre: 'Chicles Menta',
    codigo: '',
    precioVenta: 900,
    precioCosto: 500,
    stock: 0,
    activo: true,
  },
];

describe('ventas, carrito y cobro', () => {
  it('bloquea agregar productos sin stock o por encima del stock disponible', () => {
    const sinStock = agregarProductoAlCarrito([], PRODS[1]);
    expect(sinStock.ok).toBe(false);

    const r1 = agregarProductoAlCarrito([], PRODS[0]);
    expect(r1.ok).toBe(true);
    if (!r1.ok) return;

    const r2 = agregarProductoAlCarrito(r1.carrito, PRODS[0]);
    expect(r2.ok).toBe(true);
    if (!r2.ok) return;
    expect(calcularTotalCarrito(r2.carrito)).toBe(3000);

    // Tercer alfajor debe bloquearse (stock es 2)
    const r3 = agregarProductoAlCarrito(r2.carrito, PRODS[0]);
    expect(r3.ok).toBe(false);

    // Monto libre aparece primero en el carrito y se puede quitar individualmente
    const conLibre = agregarMontoLibreAlCarrito(r2.carrito, '800', 'Caramelos', 'free-1');
    expect(conLibre.ok).toBe(true);
    if (!conLibre.ok) return;
    expect(conLibre.carrito[0].key).toBe('free-1');
    expect(calcularTotalCarrito(conLibre.carrito)).toBe(3800);

    const sinLibre = quitarItemCarrito(conLibre.carrito, 'free-1');
    expect(sinLibre).toHaveLength(1);
    expect(calcularTotalCarrito(sinLibre)).toBe(3000);
  });

  it('calcula vuelto y pago mixto correctamente', () => {
    expect(calcularVuelto(3000, '5000')).toBe(2000);
    expect(calcularVuelto(3000, '2000')).toBe(0);

    const mixOk = calcularDesgloseMixto(6400, '2000');
    expect(mixOk).toEqual({ montoEfectivo: 2000, montoTransferencia: 4400, esValido: true });

    const mixMal = calcularDesgloseMixto(6400, '6400');
    expect(mixMal.esValido).toBe(false);
  });

  it('confirma venta descontando stock, rechaza confirmar sin stock y al anular devuelve stock', () => {
    const r1 = agregarProductoAlCarrito([], PRODS[0]);
    if (!r1.ok) return;
    const carrito = actualizarCantidadCarrito(r1.carrito, 'p1', 1, PRODS);
    expect(carrito[0].cantidad).toBe(2);

    // Si alguien intenta forzar más cantidad en carrito, confirmarVenta también bloquea
    const invalida = confirmarVenta({
      carrito: [{ ...carrito[0], cantidad: 3 }],
      productos: PRODS,
      ventas: [],
      metodoPago: 'efectivo',
    });
    expect(invalida.ok).toBe(false);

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
