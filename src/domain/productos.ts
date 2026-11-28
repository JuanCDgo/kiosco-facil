import { MONTO_MAXIMO_REALISTA, parseMoneyAr } from './dinero';
import { normalizarCodigoBarras } from './catalogoCodigos';

export interface Producto {
  id: string;
  nombre: string;
  codigo: string;
  precioVenta: number;
  precioCosto: number | null;
  stock: number | null;
  activo: boolean;
}

export interface ProductoInput {
  nombre: string;
  codigo?: string;
  precioVenta: string | number;
  precioCosto?: string | number | null;
  stock?: string | number | null;
}

export type EstadoStock = 'sin_control' | 'ok' | 'bajo' | 'sin_stock';

export const UMBRAL_STOCK_BAJO = 3;
export const STOCK_MAXIMO_REALISTA = 100_000;

export type ResultadoValidacionProducto =
  | { ok: true; data: Omit<Producto, 'id' | 'activo'> }
  | { ok: false; error: string };

export function obtenerEstadoStock(stock: number | null): EstadoStock {
  if (stock === null) return 'sin_control';
  if (stock <= 0) return 'sin_stock';
  if (stock <= UMBRAL_STOCK_BAJO) return 'bajo';
  return 'ok';
}

export function buscarProductoPorCodigo(
  productos: readonly Producto[],
  codigoRaw: string
): Producto | null {
  const normalizado = normalizarCodigoBarras(codigoRaw);
  const crudo = codigoRaw.trim().toUpperCase();
  if (!normalizado && !crudo) return null;

  return (
    productos.find((p) => {
      if (!p.activo) return false;
      const pNorm = normalizarCodigoBarras(p.codigo);
      if (normalizado && pNorm && pNorm === normalizado) return true;
      return p.codigo.trim().toUpperCase() === crudo;
    }) ?? null
  );
}

export function buscarDuplicadoPorCodigo(
  productos: readonly Producto[],
  codigoRaw: string,
  excluirId?: string | null
): Producto | null {
  const normalizado = normalizarCodigoBarras(codigoRaw);
  const crudo = codigoRaw.trim().toUpperCase();
  if (!normalizado && !crudo) return null;

  return (
    productos.find((p) => {
      if (excluirId && p.id === excluirId) return false;
      const pNorm = normalizarCodigoBarras(p.codigo);
      if (normalizado && pNorm && pNorm === normalizado) return true;
      return p.codigo.trim() !== '' && p.codigo.trim().toUpperCase() === crudo;
    }) ?? null
  );
}

export function validarProductoInput(
  input: ProductoInput,
  opciones: { esEdicion?: boolean; productosExistentes?: readonly Producto[]; excluirId?: string | null } = {}
): ResultadoValidacionProducto {
  const nombre = input.nombre.trim().slice(0, 80);
  if (nombre.length < 2) {
    return { ok: false, error: 'Ingresá un nombre de producto válido (al menos 2 caracteres).' };
  }

  const precioVenta = parseMoneyAr(input.precioVenta);
  if (!Number.isFinite(precioVenta) || precioVenta <= 0) {
    return { ok: false, error: 'Ingresá un precio de venta válido mayor a $ 0.' };
  }
  if (precioVenta > MONTO_MAXIMO_REALISTA) {
    return { ok: false, error: 'El precio de venta supera el máximo permitido.' };
  }

  let precioCosto: number | null = null;
  if (input.precioCosto !== undefined && input.precioCosto !== null && String(input.precioCosto).trim() !== '') {
    const rawCosto = String(input.precioCosto).trim();
    if (rawCosto.startsWith('-')) {
      return { ok: false, error: 'El costo no puede ser negativo.' };
    }
    const parsedCosto = parseMoneyAr(input.precioCosto);
    if (!Number.isFinite(parsedCosto) || parsedCosto > MONTO_MAXIMO_REALISTA) {
      return { ok: false, error: 'Ingresá un costo válido o dejalo vacío.' };
    }
    precioCosto = parsedCosto;
  }

  let stock: number | null = null;
  if (input.stock !== undefined && input.stock !== null && String(input.stock).trim() !== '') {
    const rawStock = String(input.stock).trim();
    if (!/^-?\d+$/.test(rawStock)) {
      return { ok: false, error: 'Ingresá un stock entero válido o dejalo vacío.' };
    }
    const parsedStock = Number.parseInt(rawStock, 10);
    if (!opciones.esEdicion && parsedStock < 0) {
      return { ok: false, error: 'En un producto nuevo, el stock inicial no puede ser negativo.' };
    }
    if (Math.abs(parsedStock) > STOCK_MAXIMO_REALISTA) {
      return { ok: false, error: 'El stock ingresado supera el límite realista.' };
    }
    stock = parsedStock;
  }

  const codigoRaw = (input.codigo ?? '').trim();
  const codigo = codigoRaw ? (normalizarCodigoBarras(codigoRaw) || codigoRaw.slice(0, 32).toUpperCase()) : '';

  if (codigo && opciones.productosExistentes) {
    const dup = buscarDuplicadoPorCodigo(opciones.productosExistentes, codigo, opciones.excluirId);
    if (dup) {
      return {
        ok: false,
        error: `Ya existe "${dup.nombre}" con el código ${codigo}.`,
      };
    }
  }

  return {
    ok: true,
    data: {
      nombre,
      codigo,
      precioVenta,
      precioCosto,
      stock,
    },
  };
}

export function guardarProductoEnLista(
  productos: readonly Producto[],
  input: ProductoInput,
  opciones: { editarId?: string | null; generarId?: () => string } = {}
): { ok: true; productos: Producto[]; producto: Producto } | { ok: false; error: string } {
  const esEdicion = Boolean(opciones.editarId);
  const valid = validarProductoInput(input, {
    esEdicion,
    productosExistentes: productos,
    excluirId: opciones.editarId ?? null,
  });

  if (!valid.ok) return valid;

  if (opciones.editarId) {
    let actualizado: Producto | null = null;
    const siguiente = productos.map((p) => {
      if (p.id !== opciones.editarId) return p;
      actualizado = {
        ...p,
        ...valid.data,
      };
      return actualizado;
    });
    if (!actualizado) {
      return { ok: false, error: 'No se encontró el producto a editar.' };
    }
    return { ok: true, productos: siguiente, producto: actualizado };
  }

  const id = opciones.generarId ? opciones.generarId() : `prod-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const nuevo: Producto = {
    id,
    ...valid.data,
    activo: true,
  };
  return {
    ok: true,
    productos: [...productos, nuevo].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es-AR')),
    producto: nuevo,
  };
}

export function eliminarProductoDeLista(
  productos: readonly Producto[],
  productoId: string
): Producto[] {
  return productos.filter((p) => p.id !== productoId);
}

export function filtrarProductos(productos: readonly Producto[], consulta: string): Producto[] {
  const q = consulta.trim().toLowerCase();
  const activos = productos.filter((p) => p.activo);
  if (!q) return activos;
  return activos.filter(
    (p) =>
      p.nombre.toLowerCase().includes(q) ||
      (p.codigo !== '' && p.codigo.toLowerCase().includes(q))
  );
}

/**
 * Ordena productos para la pantalla de Cobrar:
 * disponibles primero (alfabético) y sin stock (<= 0) al fondo.
 */
export function ordenarProductosParaCobrar(productos: readonly Producto[]): Producto[] {
  return [...productos].sort((a, b) => {
    const aOut = a.stock !== null && a.stock <= 0 ? 1 : 0;
    const bOut = b.stock !== null && b.stock <= 0 ? 1 : 0;
    if (aOut !== bOut) return aOut - bOut;
    return a.nombre.localeCompare(b.nombre, 'es-AR');
  });
}

export function descontarStockPorItems(
  productos: readonly Producto[],
  items: readonly { productId: string | null; cantidad: number }[]
): Producto[] {
  const descuentos = new Map<string, number>();
  for (const it of items) {
    if (!it.productId || it.cantidad <= 0) continue;
    descuentos.set(it.productId, (descuentos.get(it.productId) ?? 0) + it.cantidad);
  }
  if (descuentos.size === 0) return [...productos];

  return productos.map((p) => {
    const qty = descuentos.get(p.id);
    if (!qty || p.stock === null) return p;
    return { ...p, stock: p.stock - qty };
  });
}

export function reintegrarStockPorItems(
  productos: readonly Producto[],
  items: readonly { productId: string | null; cantidad: number }[]
): Producto[] {
  const reintegros = new Map<string, number>();
  for (const it of items) {
    if (!it.productId || it.cantidad <= 0) continue;
    reintegros.set(it.productId, (reintegros.get(it.productId) ?? 0) + it.cantidad);
  }
  if (reintegros.size === 0) return [...productos];

  return productos.map((p) => {
    const qty = reintegros.get(p.id);
    if (!qty || p.stock === null) return p;
    return { ...p, stock: Math.min(STOCK_MAXIMO_REALISTA, p.stock + qty) };
  });
}
