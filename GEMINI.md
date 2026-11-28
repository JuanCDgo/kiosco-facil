# Reglas de Proyecto: KioscoFácil v2 (Offline / GitHub Pages / Costo $0)

- **Stack:** TypeScript (`strict: true`) + Vite + `localStorage` + PWA manifest/SW instalable.
- **Arquitectura:** Dominio puro separado en `src/domain/` con tests unitarios en Vitest.
- **Formato:** 100% mobile-first para mostrador (4 pestañas: Cobrar, Productos, Caja, Negocio).
- **Diseño Anti-Genérico:** Sin íconos decorativos en tarjetas de producto, sin degradés ni brillos neón, sin emojis en la interfaz ni en textos de WhatsApp. Paleta Opción B calibrada en Modo Día (header petróleo `#0F4C5C` + fondo piedra `#E6ECF0`) y Modo Noche (grafito intermedio `#1A242E` + tarjetas `#243240`).
- **Cobro y Respaldo:** Solo Alias/CVU (QR 100% offline con `qrcode` + Copiar Alias), escáner de código de barras con memoria local, apertura/gastos/cierre de caja con resumen por WhatsApp sin emojis, identidad con logo transparente y respaldo JSON para Drive.
- **Despliegue:** Repositorio GitHub (`JuanCDgo/kiosco-facil`) con GitHub Pages activo en HTTPS.
