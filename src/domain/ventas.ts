import {
  MONTO_MAXIMO_REALISTA,
  obtenerHoyArgentinaISO,
  parseMoneyAr,
  redondearCentavos,
} from './dinero';
import {
  descontarStockPorItems,
  reintegrarStockPorItems,
  type Producto,
} from './productos';

export type MetodoPago = 'efectivo' | 'transferencia' | 'mixto';

export interface ItemCarrito {
  key: string;
  productId: string | null;
  nombre: string;
  precioVenta: number;
  precioCosto: number | null;
  cantidad: number;
}

export interface ItemVenta {
  productId: string | null;
  nombre: string;
  precioUnitario: number;
  costoUnitario: number | null;
  cantidad: number;
  subtotal: number;
}

export interface Venta {
  id: string;
  dayKey: string;
  createdAtMs: number;
  items: ItemVenta[];
  total: number;
  metodoPago: MetodoPago;
  montoEfectivo: number;
  montoTransferencia: number;
  pagaCon: number | null;
  vuelto: number;
  anulada: boolean;
}

export interface AlertaStockNegativo {
  productId: string;
  nombre: string;
  stockActual: number;
  stockResultante: number;
}

export const CANTIDAD_MAXIMA_ITEM = 999;

export type ResultadoCarrito =
  | { ok: true; carrito: ItemCarrito[] }
  | { ok: false; error: string };

export function agregarProductoAlCarrito(
  carrito: readonly ItemCarrito[],
  producto: Producto
): ResultadoCarrito {
  if (producto.stock !== null && producto.stock <= 0) {
    return {
      ok: false,
      error: `"${producto.nombre}" está sin stock. Actualizalo en Productos para venderlo.`,
    };
  }

  const idx = carrito.findIndex((item) => item.key === producto.id);
  if (idx >= 0) {
    const actual = carrito[idx];
    if (producto.stock !== null && actual.cantidad >= producto.stock) {
      return {
        ok: false,
        error: `Stock máximo alcanzado para "${producto.nombre}" (${producto.stock}).`,
      };
    }
    if (actual.cantidad >= CANTIDAD_MAXIMA_ITEM) {
      return { ok: true, carrito: [...carrito] };
    }
    const actualizado: ItemCarrito = { ...actual, cantidad: actual.cantidad + 1 };
    const resto = carrito.filter((_, i) => i !== idx);
    return { ok: true, carrito: [actualizado, ...resto] };
  }

  const nuevo: ItemCarrito = {
    key: producto.id,
    productId: producto.id,
    nombre: producto.nombre,
    precioVenta: producto.precioVenta,
    precioCosto: producto.precioCosto,
    cantidad: 1,
  };
  return { ok: true, carrito: [nuevo, ...carrito] };
}

export function actualizarCantidadCarrito(
  carrito: readonly ItemCarrito[],
  key: string,
  delta: number,
  productos?: readonly Producto[]
): ItemCarrito[] {
  const byId = productos ? new Map(productos.map((p) => [p.id, p])) : null;
  return carrito
    .map((item) => {
      if (item.key !== key) return item;
      let tope = CANTIDAD_MAXIMA_ITEM;
      if (delta > 0 && byId && item.productId) {
        const prod = byId.get(item.productId);
        if (prod && prod.stock !== null) {
          tope = Math.max(0, prod.stock);
        }
      }
      const next = Math.min(tope, item.cantidad + delta);
      return { ...item, cantidad: next };
    })
    .filter((item) => item.cantidad > 0);
}

export function quitarItemCarrito(
  carrito: readonly ItemCarrito[],
  key: string
): ItemCarrito[] {
  return carrito.filter((item) => item.key !== key);
}

export function agregarMontoLibreAlCarrito(
  carrito: readonly ItemCarrito[],
  importeRaw: string | number,
  detalleRaw: string = '',
  keyOverride?: string
): { ok: true; carrito: ItemCarrito[] } | { ok: false; error: string } {
  const importe = parseMoneyAr(importeRaw);
  if (!Number.isFinite(importe) || importe <= 0) {
    return { ok: false, error: 'Ingresá un importe válido mayor a $ 0.' };
  }
  if (importe > MONTO_MAXIMO_REALISTA) {
    return { ok: false, error: 'El importe supera el límite permitido.' };
  }

  const nombre = detalleRaw.trim().slice(0, 80) || 'Varios / Monto libre';
  const key = keyOverride ?? `free-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

  return {
    ok: true,
    carrito: [
      {
        key,
        productId: null,
        nombre,
        precioVenta: importe,
        precioCosto: null,
        cantidad: 1,
      },
      ...carrito,
    ],
  };
}

export function calcularTotalCarrito(carrito: readonly ItemCarrito[]): number {
  return redondearCentavos(
    carrito.reduce((sum, item) => sum + item.precioVenta * item.cantidad, 0)
  );
}

export function calcularUnidadesCarrito(carrito: readonly ItemCarrito[]): number {
  return carrito.reduce((sum, item) => sum + item.cantidad, 0);
}

export function detectarAlertasStockNegativo(
  carrito: readonly ItemCarrito[],
  productos: readonly Producto[]
): AlertaStockNegativo[] {
  const byId = new Map(productos.map((p) => [p.id, p]));
  const alertas: AlertaStockNegativo[] = [];

  for (const item of carrito) {
    if (!item.productId) continue;
    const prod = byId.get(item.productId);
    if (!prod || prod.stock === null) continue;
    if (item.cantidad > prod.stock) {
      alertas.push({
        productId: prod.id,
        nombre: prod.nombre,
        stockActual: prod.stock,
        stockResultante: prod.stock - item.cantidad,
      });
    }
  }
  return alertas;
}

export function calcularVuelto(total: number, pagaConRaw: string | number): number {
  const pagaCon = parseMoneyAr(pagaConRaw);
  if (pagaCon <= total) return 0;
  return redondearCentavos(pagaCon - total);
}

export function calcularDesgloseMixto(
  total: number,
  efectivoRaw: string | number
): { montoEfectivo: number; montoTransferencia: number; esValido: boolean } {
  const rawEf = parseMoneyAr(efectivoRaw);
  const montoEfectivo = Math.min(total, Math.max(0, rawEf));
  const montoTransferencia = redondearCentavos(Math.max(0, total - montoEfectivo));
  const esValido = montoEfectivo > 0 && montoTransferencia > 0;
  return { montoEfectivo, montoTransferencia, esValido };
}

export function confirmarVenta(params: {
  carrito: readonly ItemCarrito[];
  productos: readonly Producto[];
  ventas: readonly Venta[];
  metodoPago: MetodoPago;
  pagaConRaw?: string | number;
  mixEfectivoRaw?: string | number;
  ahoraMs?: number;
  dayKey?: string;
  ventaId?: string;
}):
  | { ok: true; venta: Venta; ventas: Venta[]; productos: Producto[] }
  | { ok: false; error: string } {
  const { carrito, productos, ventas, metodoPago } = params;
  if (carrito.length === 0) {
    return { ok: false, error: 'El carrito está vacío.' };
  }

  const sinStock = detectarAlertasStockNegativo(carrito, productos);
  if (sinStock.length > 0) {
    return {
      ok: false,
      error: `Sin stock suficiente para: ${sinStock.map((s) => `${s.nombre} (disp. ${s.stockActual})`).join(', ')}.`,
    };
  }

  const total = calcularTotalCarrito(carrito);
  if (total <= 0) {
    return { ok: false, error: 'El total de la venta debe ser mayor a $ 0.' };
  }

  let montoEfectivo = 0;
  let montoTransferencia = 0;
  let pagaCon: number | null = null;
  let vuelto = 0;

  if (metodoPago === 'efectivo') {
    montoEfectivo = total;
    const pagaConNum = parseMoneyAr(params.pagaConRaw ?? '');
    if (pagaConNum > 0) {
      pagaCon = pagaConNum;
      vuelto = calcularVuelto(total, pagaConNum);
    }
  } else if (metodoPago === 'transferencia') {
    montoTransferencia = total;
  } else {
    const mix = calcularDesgloseMixto(total, params.mixEfectivoRaw ?? '');
    if (!mix.esValido) {
      return {
        ok: false,
        error: 'En pago mixto, ingresá cuánto paga en efectivo (mayor a $ 0 y menor al total).',
      };
    }
    montoEfectivo = mix.montoEfectivo;
    montoTransferencia = mix.montoTransferencia;
  }

  const nowMs = params.ahoraMs ?? Date.now();
  const dayKey = params.dayKey ?? obtenerHoyArgentinaISO(new Date(nowMs));
  const id = params.ventaId ?? `v-${nowMs}-${Math.random().toString(36).slice(2, 6)}`;

  const items: ItemVenta[] = carrito.map((c) => ({
    productId: c.productId,
    nombre: c.nombre,
    precioUnitario: c.precioVenta,
    costoUnitario: c.precioCosto,
    cantidad: c.cantidad,
    subtotal: redondearCentavos(c.precioVenta * c.cantidad),
  }));

  const venta: Venta = {
    id,
    dayKey,
    createdAtMs: nowMs,
    items,
    total,
    metodoPago,
    montoEfectivo,
    montoTransferencia,
    pagaCon,
    vuelto,
    anulada: false,
  };

  const productosActualizados = descontarStockPorItems(productos, items);

  return {
    ok: true,
    venta,
    ventas: [venta, ...ventas],
    productos: productosActualizados,
  };
}

export function anularVentaEnEstado(params: {
  ventaId: string;
  ventas: readonly Venta[];
  productos: readonly Producto[];
}): { ok: true; ventas: Venta[]; productos: Producto[] } | { ok: false; error: string } {
  const target = params.ventas.find((v) => v.id === params.ventaId);
  if (!target) {
    return { ok: false, error: 'No se encontró la venta.' };
  }
  if (target.anulada) {
    return { ok: false, error: 'La venta ya fue anulada.' };
  }

  const ventasActualizadas = params.ventas.map((v) =>
    v.id === params.ventaId ? { ...v, anulada: true } : v
  );
  const productosActualizados = reintegrarStockPorItems(params.productos, target.items);

  return {
    ok: true,
    ventas: ventasActualizadas,
    productos: productosActualizados,
  };
}
