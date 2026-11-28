import { describe, expect, it } from 'vitest';
import {
  formatArs,
  formatearFechaCorta,
  parseMoneyAr,
  sanitizeDecimalInput,
} from './dinero';

describe('dinero (ARS $)', () => {
  it('parsea formatos argentinos con miles y decimales', () => {
    expect(parseMoneyAr('1500')).toBe(1500);
    expect(parseMoneyAr('1.500')).toBe(1500);
    expect(parseMoneyAr('12.500,50')).toBe(12500.5);
    expect(parseMoneyAr('$ 3.400,25')).toBe(3400.25);
    expect(parseMoneyAr('1500.50')).toBe(1500.5);
    expect(parseMoneyAr('0')).toBe(0);
  });

  it('rechaza valores negativos o texto inválido devolviendo 0', () => {
    expect(parseMoneyAr('-500')).toBe(0);
    expect(parseMoneyAr(-100)).toBe(0);
    expect(parseMoneyAr('abc')).toBe(0);
    expect(parseMoneyAr('')).toBe(0);
  });

  it('sanitiza entrada decimal de teclado móvil', () => {
    expect(sanitizeDecimalInput('12a34,567')).toBe('1234,56');
    expect(sanitizeDecimalInput('1.5.0')).toBe('1.50');
  });

  it('formatea montos en ARS sin decimales innecesarios', () => {
    expect(formatArs(3400)).toBe('$ 3.400');
    expect(formatArs(3400.5)).toBe('$ 3.400,50');
    expect(formatArs(-1200)).toBe('-$ 1.200');
  });

  it('formatea fecha ISO a DD/MM/YYYY', () => {
    expect(formatearFechaCorta('2026-11-27')).toBe('27/11/2026');
  });
});
