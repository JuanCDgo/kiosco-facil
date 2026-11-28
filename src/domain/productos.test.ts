import { describe, expect, it } from 'vitest';
import {
  buscarProductoPorCodigo,
  descontarStockPorItems,
  guardarProductoEnLista,
  obtenerEstadoStock,
  ordenarProductosParaCobrar,
  reintegrarStockPorItems,
  validarProductoInput,
  type Producto,
} from './productos';

const BASE: Producto[] = [
  {
    id: 'p1',
    nombre: 'Coca-Cola 2.25L',
    codigo: '7790895000997',
    precioVenta: 3400,
    precioCosto: 2450,
    stock: 10,
    activo: true,
  },
  {
    id: 'p2',
    nombre: 'Pan Francés',
    codigo: '',
    precioVenta: 2200,
    precioCosto: null,
    stock: null,
    activo: true,
  },
];

describe('productos y stock', () => {
  it('clasifica correctamente el estado de stock', () => {
    expect(obtenerEstadoStock(null)).toBe('sin_control');
    expect(obtenerEstadoStock(0)).toBe('sin_stock');
    expect(obtenerEstadoStock(-2)).toBe('sin_stock');
    expect(obtenerEstadoStock(2)).toBe('bajo');
    expect(obtenerEstadoStock(10)).toBe('ok');
  });

  it('rechaza precios inválidos, stock negativo al crear y códigos duplicados', () => {
    expect(validarProductoInput({ nombre: 'A', precioVenta: '100' }).ok).toBe(false);
    expect(validarProductoInput({ nombre: 'Alfajor', precioVenta: '0' }).ok).toBe(false);
    expect(validarProductoInput({ nombre: 'Alfajor', precioVenta: '1500', stock: '-1' }).ok).toBe(false);

    const dup = validarProductoInput(
      { nombre: 'Otra Coca', codigo: '7790895000997', precioVenta: '3500' },
      { productosExistentes: BASE }
    );
    expect(dup.ok).toBe(false);
  });

  it('permite guardar, editar y buscar por código normalizado', () => {
    const res = guardarProductoEnLista(
      BASE,
      { nombre: 'Agua 500ml', codigo: '779-0315-000422', precioVenta: '1.100', stock: '24' },
      { generarId: () => 'p3' }
    );
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    const encontrado = buscarProductoPorCodigo(res.productos, '7790315000422');
    expect(encontrado?.id).toBe('p3');
    expect(encontrado?.precioVenta).toBe(1100);
  });

  it('descuenta y reintegra stock solo en productos con control de stock', () => {
    const trasVenta = descontarStockPorItems(BASE, [
      { productId: 'p1', cantidad: 3 },
      { productId: 'p2', cantidad: 5 },
    ]);
    expect(trasVenta.find((p) => p.id === 'p1')?.stock).toBe(7);
    expect(trasVenta.find((p) => p.id === 'p2')?.stock).toBeNull();

    const trasAnular = reintegrarStockPorItems(trasVenta, [
      { productId: 'p1', cantidad: 3 },
      { productId: 'p2', cantidad: 5 },
    ]);
    expect(trasAnular.find((p) => p.id === 'p1')?.stock).toBe(10);
    expect(trasAnular.find((p) => p.id === 'p2')?.stock).toBeNull();
  });

  it('ordena los productos sin stock al fondo para la pantalla de Cobrar', () => {
    const lista: Producto[] = [
      { id: 'a', nombre: 'Agua', codigo: '', precioVenta: 1000, precioCosto: null, stock: 0, activo: true },
      { id: 'b', nombre: 'Yerba', codigo: '', precioVenta: 2000, precioCosto: null, stock: 5, activo: true },
      { id: 'c', nombre: 'Pan', codigo: '', precioVenta: 1500, precioCosto: null, stock: null, activo: true },
    ];
    const ordenados = ordenarProductosParaCobrar(lista);
    expect(ordenados.map((p) => p.id)).toEqual(['c', 'b', 'a']);
  });
});
