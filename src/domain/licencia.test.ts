import { describe, expect, it } from 'vitest';
import {
  activarLicenciaConCodigo,
  construirUrlWhatsappActivacion,
  crearLicenciaInicial,
  estaVencidaPorFechaLimite,
  evaluarAccesoLicencia,
  FECHA_LIMITE_DEMO_ISO,
  generarCodigoActivacion,
  generarMensajePedidoActivacion,
  verificarCodigoActivacion,
  WHATSAPP_SOPORTE,
} from './licencia';

describe('licencia: prueba 15 días y activación offline', () => {
  it('genera y verifica códigos ligados al nombre del negocio ignorando tildes y mayúsculas', () => {
    const codigo = generarCodigoActivacion('Kiosco San Martín');
    expect(codigo).toMatch(/^KF2-[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
    expect(verificarCodigoActivacion('kiosco san martin', codigo)).toBe(true);
    expect(verificarCodigoActivacion('Kiosco San Martín', codigo.replace(/-/g, ''))).toBe(true);
    expect(verificarCodigoActivacion('Otro Kiosco', codigo)).toBe(false);
    expect(verificarCodigoActivacion('Kiosco San Martín', 'KF2-AAAA-BBBB-CCCC')).toBe(false);
  });

  it('controla el período de prueba de 15 días y el aviso en los últimos 3 días', () => {
    const lic = crearLicenciaInicial('2026-11-01');

    const dia1 = evaluarAccesoLicencia(lic, 'Mi Kiosco', '2026-11-01');
    expect(dia1).toEqual({
      estado: 'prueba',
      diasRestantes: 15,
      diasTranscurridos: 0,
      mostrarAviso: false,
    });

    const dia13 = evaluarAccesoLicencia(lic, 'Mi Kiosco', '2026-11-13');
    expect(dia13).toEqual({
      estado: 'prueba',
      diasRestantes: 3,
      diasTranscurridos: 12,
      mostrarAviso: true,
    });

    const dia16 = evaluarAccesoLicencia(lic, 'Mi Kiosco', '2026-11-16');
    expect(dia16).toEqual({
      estado: 'vencida',
      diasTranscurridos: 15,
    });
  });

  it('desbloquea permanentemente al activar con código válido y genera texto WhatsApp sin emojis', () => {
    const lic = crearLicenciaInicial('2026-11-01');
    const codigo = generarCodigoActivacion('Kiosco Don Luis');

    const mal = activarLicenciaConCodigo(lic, 'Kiosco Don Luis', 'KF2-0000-0000-0000', '2026-11-20');
    expect(mal.ok).toBe(false);

    const ok = activarLicenciaConCodigo(lic, 'Kiosco Don Luis', codigo, '2026-11-20');
    expect(ok.ok).toBe(true);
    if (!ok.ok) return;

    const acceso = evaluarAccesoLicencia(ok.licencia, 'Kiosco Don Luis', '2027-05-01');
    expect(acceso.estado).toBe('activa');

    const msg = generarMensajePedidoActivacion('Kiosco Don Luis');
    expect(msg).toContain('Kiosco Don Luis');
    expect(/\p{Extended_Pictographic}/u.test(msg)).toBe(false);
  });

  it('vence el período de prueba automáticamente después del 31/12/2026 incluso si se abre por primera vez', () => {
    expect(FECHA_LIMITE_DEMO_ISO).toBe('2026-12-31');

    const licUltimoDia = crearLicenciaInicial('2026-12-31');
    expect(estaVencidaPorFechaLimite('2026-12-31')).toBe(false);
    expect(evaluarAccesoLicencia(licUltimoDia, 'Mi Kiosco', '2026-12-31')).toEqual({
      estado: 'prueba',
      diasRestantes: 1,
      diasTranscurridos: 0,
      mostrarAviso: true,
    });

    const licPostVencimiento = crearLicenciaInicial('2027-01-01');
    expect(estaVencidaPorFechaLimite('2027-01-01')).toBe(true);
    expect(evaluarAccesoLicencia(licPostVencimiento, 'Mi Kiosco', '2027-01-01')).toEqual({
      estado: 'vencida',
      diasTranscurridos: 0,
    });

    expect(estaVencidaPorFechaLimite('fecha-invalida')).toBe(true);

    const waUrl = construirUrlWhatsappActivacion('Kiosco Don Luis');
    expect(waUrl).toContain(`https://wa.me/${WHATSAPP_SOPORTE}?text=`);
  });
});
