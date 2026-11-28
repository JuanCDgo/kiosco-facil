import { describe, expect, it } from 'vitest';
import { crearEstadoInicial } from './storage';
import { nombreArchivoRespaldo, parsearRespaldo, serializarRespaldo } from './respaldo';
import {
  formatearSugerenciaOpenFoodFacts,
  normalizarCodigoBarras,
  registrarProductoEnCatalogo,
} from './catalogoCodigos';

describe('respaldo JSON y catálogo de códigos', () => {
  it('exporta e importa el estado completo preservando datos válidos', () => {
    const estado = crearEstadoInicial(true);
    estado.identidad.nombre = 'Kiosco Don Luis';
    estado.identidad.aliasOCbu = 'donluis.kiosco.mp';
    estado.identidad.tema = 'noche';
    estado.catalogoCodigos = registrarProductoEnCatalogo(
      {},
      { codigo: '7790895000997', producto: 'Coca-Cola 2.25L', precioUnitario: 3400, hoyISO: '2026-11-27' }
    );

    const raw = serializarRespaldo(estado, '2026-11-27');
    const parsed = parsearRespaldo(raw);

    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    expect(parsed.data.estado.identidad.nombre).toBe('Kiosco Don Luis');
    expect(parsed.data.estado.identidad.tema).toBe('noche');
    expect(parsed.data.estado.productos).toHaveLength(estado.productos.length);
    expect(parsed.data.estado.catalogoCodigos['7790895000997']?.ultimoPrecio).toBe(3400);
    expect(nombreArchivoRespaldo('2026-11-27')).toBe('kiosco-facil-respaldo-2026-11-27.json');
  });

  it('rechaza JSON corrupto o de otra aplicación', () => {
    expect(parsearRespaldo('{mal json').ok).toBe(false);
    expect(parsearRespaldo(JSON.stringify({ app: 'otra-app', estado: {} })).ok).toBe(false);
  });

  it('normaliza códigos y formatea sugerencias de Open Food Facts', () => {
    expect(normalizarCodigoBarras('779-0895 000997')).toBe('7790895000997');
    expect(normalizarCodigoBarras('123')).toBe('');
    expect(
      formatearSugerenciaOpenFoodFacts({
        status: 1,
        product: { product_name_es: 'Alfajor Triple', brands: 'Jorgito', quantity: '85g' },
      })
    ).toBe('Jorgito Alfajor Triple 85g');
  });
});
