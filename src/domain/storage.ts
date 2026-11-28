import { IDENTIDAD_VACIA } from './identidad';
import { sanitizarEstadoKiosco, type EstadoKiosco } from './respaldo';
import type { Producto } from './productos';

export const STORAGE_KEY = 'kiosco_facil_v2_state';

export const PRODUCTOS_EJEMPLO_INICIALES: Producto[] = [
  { id: 'p-1', nombre: 'Coca-Cola 2.25L', codigo: '7790895000997', precioVenta: 3400, precioCosto: 2450, stock: 18, activo: true },
  { id: 'p-2', nombre: 'Agua Mineral 500ml', codigo: '7790315000422', precioVenta: 1100, precioCosto: 650, stock: 24, activo: true },
  { id: 'p-3', nombre: 'Alfajor Triple', codigo: '7790580123456', precioVenta: 1500, precioCosto: 980, stock: 14, activo: true },
  { id: 'p-4', nombre: 'Yerba Mate 500g', codigo: '7790070412345', precioVenta: 2600, precioCosto: 1850, stock: 2, activo: true },
  { id: 'p-5', nombre: 'Galletitas Surtidas', codigo: '7790040987654', precioVenta: 1800, precioCosto: 1200, stock: 9, activo: true },
  { id: 'p-6', nombre: 'Chicles Menta', codigo: '', precioVenta: 900, precioCosto: 500, stock: 0, activo: true },
];

export function crearEstadoInicial(conEjemplos = true): EstadoKiosco {
  return {
    identidad: { ...IDENTIDAD_VACIA },
    productos: conEjemplos ? PRODUCTOS_EJEMPLO_INICIALES.map((p) => ({ ...p })) : [],
    ventas: [],
    gastos: [],
    aperturas: {},
    cierres: {},
    catalogoCodigos: {},
  };
}

export function leerEstadoLocal(): EstadoKiosco {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return crearEstadoInicial(true);
    return sanitizarEstadoKiosco(JSON.parse(raw) as unknown);
  } catch {
    return crearEstadoInicial(true);
  }
}

export function guardarEstadoLocal(estado: EstadoKiosco): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(estado));
    return true;
  } catch {
    return false;
  }
}
