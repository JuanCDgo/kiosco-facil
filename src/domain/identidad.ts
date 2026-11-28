export type TemaApp = 'dia' | 'noche';

export interface IdentidadComercio {
  nombre: string;
  direccion: string;
  logoBase64: string;
  aliasOCbu: string;
  titularCuenta: string;
  tema: TemaApp;
}

export const IDENTIDAD_VACIA: IdentidadComercio = {
  nombre: 'Mi Kiosco',
  direccion: '',
  logoBase64: '',
  aliasOCbu: '',
  titularCuenta: '',
  tema: 'dia',
};

export function sanitizarIdentidad(raw: unknown): IdentidadComercio {
  if (typeof raw !== 'object' || raw === null) {
    return { ...IDENTIDAD_VACIA };
  }
  const obj = raw as Record<string, unknown>;
  const logoRaw = typeof obj.logoBase64 === 'string' ? obj.logoBase64.trim() : '';
  const logoValido = logoRaw.startsWith('data:image/') ? logoRaw : '';
  const nombreRaw = typeof obj.nombre === 'string' ? obj.nombre.trim().slice(0, 80) : '';
  const tema: TemaApp = obj.tema === 'noche' ? 'noche' : 'dia';

  return {
    nombre: nombreRaw || IDENTIDAD_VACIA.nombre,
    direccion: typeof obj.direccion === 'string' ? obj.direccion.trim().slice(0, 120) : '',
    logoBase64: logoValido,
    aliasOCbu: typeof obj.aliasOCbu === 'string' ? obj.aliasOCbu.trim().slice(0, 80) : '',
    titularCuenta: typeof obj.titularCuenta === 'string' ? obj.titularCuenta.trim().slice(0, 80) : '',
    tema,
  };
}

/**
 * Comprime un logo a data URL base64 liviano preservando transparencia (sin fondo blanco).
 */
export async function comprimirLogoABase64(file: File, maxLado = 200): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Elegí un archivo de imagen válido (PNG, JPG o WebP).');
  }

  const dataUrlOriginal = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('No se pudo leer la imagen.'));
    };
    reader.onerror = () => reject(new Error('Error leyendo el archivo de imagen.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('No se pudo procesar la imagen seleccionada.'));
    image.src = dataUrlOriginal;
  });

  const escala = Math.min(1, maxLado / Math.max(img.width || 1, img.height || 1));
  const ancho = Math.max(1, Math.round(img.width * escala));
  const alto = Math.max(1, Math.round(img.height * escala));

  const canvas = document.createElement('canvas');
  canvas.width = ancho;
  canvas.height = alto;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Tu navegador no soporta compresión de imágenes en canvas.');
  }

  ctx.clearRect(0, 0, ancho, alto);
  ctx.drawImage(img, 0, 0, ancho, alto);

  const webp = canvas.toDataURL('image/webp', 0.82);
  if (webp.startsWith('data:image/webp')) {
    return webp;
  }
  return canvas.toDataURL('image/png');
}
