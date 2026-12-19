import { FIELD_LIMITS } from '../types';

/**
 * Hashes a PIN code using Web Crypto SHA-256 so plaintext PINs are never persisted.
 */
export async function hashPin(pin: string): Promise<string> {
  const clean = pin.trim();
  const salted = `dramex_mercerie_pin_v1:${clean}`;
  const encoder = new TextEncoder();
  const data = encoder.encode(salted);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Compresses and resizes a product image client-side into a compact JPEG data URL
 * strictly under the Firestore blueprint/rules limit (150,000 chars).
 */
export function resizeImageToDataUrl(
  file: File,
  maxDimension = 320,
  quality = 0.65
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Impossible de lire l'image."));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Format d’image non pris en charge.'));
      img.onload = () => {
        const scale = Math.min(1, maxDimension / Math.max(img.width, img.height));
        const targetW = Math.max(1, Math.round(img.width * scale));
        const targetH = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Erreur de traitement d’image.'));
          return;
        }
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, targetW, targetH);
        ctx.drawImage(img, 0, 0, targetW, targetH);

        let dataUrl = canvas.toDataURL('image/jpeg', quality);
        if (dataUrl.length > FIELD_LIMITS.photoDataUrlMax - 5000) {
          dataUrl = canvas.toDataURL('image/jpeg', 0.45);
        }
        if (dataUrl.length > FIELD_LIMITS.photoDataUrlMax - 1000) {
          reject(new Error('Image trop volumineuse après compression. Essayez une photo plus simple.'));
          return;
        }
        resolve(dataUrl);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}
